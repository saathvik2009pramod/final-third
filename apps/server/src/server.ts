import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { Match } from "../../../packages/simulation/src/index.ts";
import {
  cleanConfig,
  defaultConfig,
  HZ,
  idle,
  teams,
  type Input,
  type MatchConfig,
  type Team,
} from "../../../packages/shared/src/index.ts";
import {
  parseInput,
  type Lobby,
  type Message,
} from "../../../packages/protocol/src/index.ts";
type Participant = {
  name: string;
  team: Team;
  token: string;
  socket: WebSocket | null;
  ready: boolean;
  host: boolean;
  input: Input;
  lastInput: number;
  goneAt: number;
};
type Room = {
  code: string;
  public: boolean;
  players: Participant[];
  config: MatchConfig;
  match: Match | null;
  updated: number;
  status: Lobby["status"];
};
const name = (v: unknown) =>
  typeof v === "string" && v.trim()
    ? v
        .trim()
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, 22)
    : "Guest " + randomBytes(2).toString("hex").toUpperCase();
const send = (s: WebSocket | null, m: Message) => {
  if (s?.readyState === WebSocket.OPEN && s.bufferedAmount < 200_000)
    s.send(JSON.stringify(m));
};
const roomCode = () => randomBytes(9).toString("base64url").toUpperCase();
export function createGameServer(
  options: {
    origins?: string[];
    maxRooms?: number;
    tickRate?: number;
    reconnectMs?: number;
    idleMs?: number;
  } = {},
) {
  const rooms = new Map<string, Room>();
  const originSet = new Set(
    options.origins ?? ["http://localhost:5173", "http://127.0.0.1:5173"],
  );
  const reconnectMs = options.reconnectMs ?? 45_000,
    idleMs = options.idleMs ?? 600_000,
    maxRooms = options.maxRooms ?? 100;
  const server = createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          rooms: rooms.size,
          players: [...rooms.values()].reduce(
            (n, r) => n + r.players.filter((p) => p.socket).length,
            0,
          ),
        }),
      );
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2048,
    perMessageDeflate: false,
  });
  server.on("upgrade", (req, socket, head) => {
    if (req.headers.origin && !originSet.has(req.headers.origin)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    if (wss.clients.size >= maxRooms * 3 + 30) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) =>
      wss.emit("connection", ws, req),
    );
  });
  function lobby(r: Room): Lobby {
    return {
      code: r.code,
      config: r.config,
      members: r.players.map((p) => ({
        name: p.name,
        team: p.team,
        ready: p.ready,
        connected: !!p.socket,
        host: p.host,
      })),
      public: r.public,
      status: r.status,
    };
  }
  function notify(r: Room) {
    if (!r.match)
      r.status =
        r.players.length === 2 && r.players.every((p) => p.ready && p.socket)
          ? "ready"
          : "waiting";
    for (const p of r.players)
      send(p.socket, { type: "lobby", lobby: lobby(r) });
  }
  function start(r: Room) {
    r.match = new Match({ ...r.config, training: false });
    r.status = "playing";
    r.updated = Date.now();
    for (const p of r.players) {
      p.input = idle();
      p.lastInput = 0;
      p.ready = false;
    }
    notify(r);
  }
  function remove(r: Room, p: Participant) {
    r.players = r.players.filter((x) => x !== p);
    if (p.host && r.players[0]) r.players[0].host = true;
    r.updated = Date.now();
    if (!r.players.length) rooms.delete(r.code);
    else notify(r);
  }
  wss.on("connection", (socket) => {
    let room: Room | null = null,
      member: Participant | null = null,
      windowStart = Date.now(),
      messages = 0;
    let alive = true;
    socket.on("pong", () => {
      alive = true;
    });
    const heartbeat = setInterval(() => {
      if (!alive) {
        socket.terminate();
        return;
      }
      alive = false;
      socket.ping();
    }, 15000);
    const error = (message: string) => send(socket, { type: "error", message });
    function leave() {
      if (room && member) {
        remove(room, member);
        room = null;
        member = null;
      }
    }
    function attach(r: Room, p: Participant) {
      room = r;
      member = p;
      p.socket = socket;
      p.goneAt = 0;
      p.input = idle();
      p.lastInput = 0;
      r.updated = Date.now();
      send(socket, {
        type: "welcome",
        code: r.code,
        token: p.token,
        team: p.team,
      });
      notify(r);
      if (r.match) send(socket, { type: "snapshot", state: r.match.state });
    }
    socket.on("message", (raw) => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        messages = 0;
      }
      if (++messages > 75) {
        socket.close(1008, "Rate limit");
        return;
      }
      let m: Record<string, unknown>;
      try {
        m = JSON.parse(raw.toString());
        if (!m || typeof m !== "object" || Array.isArray(m)) return;
      } catch {
        return;
      }
      if (m.type === "ping") {
        if (typeof m.at === "number" && Number.isFinite(m.at))
          send(socket, { type: "pong", at: m.at });
        return;
      }
      if (
        m.type === "create" ||
        m.type === "quick" ||
        m.type === "join" ||
        m.type === "resume"
      ) {
        if (room || member) {
          error("Leave your current room first.");
          return;
        }
        if (m.type === "resume") {
          const r = rooms.get(String(m.code).toUpperCase());
          const p = r?.players.find(
            (p) =>
              p.token === m.token && !p.socket && now - p.goneAt < reconnectMs,
          );
          if (!r || !p) {
            error("Session expired or already connected.");
            return;
          }
          attach(r, p);
          return;
        }
        let r: Room | undefined;
        if (m.type === "join") {
          r = rooms.get(String(m.code).toUpperCase().trim());
          if (!r) {
            error("Room not found or expired.");
            return;
          }
        }
        if (m.type === "quick")
          r = [...rooms.values()].find(
            (r) =>
              r.public &&
              !r.match &&
              r.players.length === 1 &&
              r.players[0].socket,
          );
        if (!r) {
          if (rooms.size >= maxRooms) {
            error("Server is at capacity. Try again or play offline.");
            return;
          }
          let code = roomCode();
          while (rooms.has(code)) code = roomCode();
          r = {
            code,
            public: m.type === "quick",
            players: [],
            config: { ...defaultConfig, kits: [0, 1] },
            match: null,
            updated: now,
            status: "waiting",
          };
          rooms.set(code, r);
        }
        if (r.players.length >= 2 || r.match) {
          error("Room is full or a match is underway.");
          return;
        }
        const team: Team = r.players.some((p) => p.team === 0) ? 1 : 0;
        const p: Participant = {
          name: name(m.name),
          team,
          token: randomBytes(32).toString("base64url"),
          socket,
          ready: r.public,
          host: r.players.length === 0,
          input: idle(),
          lastInput: 0,
          goneAt: 0,
        };
        r.players.push(p);
        attach(r, p);
        if (r.public && r.players.length === 2) start(r);
        return;
      }
      if (!room || !member) {
        error("Join a room first.");
        return;
      }
      const r = room,
        p = member;
      r.updated = now;
      switch (m.type) {
        case "leave":
          leave();
          return;
        case "input": {
          if (r.status !== "playing") return;
          const i = parseInput(m.input);
          if (i && i.seq > p.input.seq) {
            p.input = i;
            p.lastInput = now;
          }
          return;
        }
        case "ready":
          if (!r.match) {
            p.ready = !p.ready;
            notify(r);
          }
          return;
        case "settings":
          if (!p.host || r.match) {
            error("Only the lobby host can change settings.");
            return;
          }
          r.config = cleanConfig(m.config, r.config);
          r.players.forEach((p) => (p.ready = false));
          notify(r);
          return;
        case "kit":
          if (
            r.match ||
            typeof m.kit !== "number" ||
            !Number.isInteger(m.kit) ||
            m.kit < 0 ||
            m.kit >= teams.length ||
            r.config.kits[1 - p.team] === m.kit
          ) {
            error("Choose an unused kit.");
            return;
          }
          r.config.kits[p.team] = m.kit;
          p.ready = false;
          notify(r);
          return;
        case "start":
          if (!p.host || r.status !== "ready") {
            error("Both players must be ready, and only the host can start.");
            return;
          }
          start(r);
          return;
        case "rematch":
          if (r.status !== "fulltime") {
            error("Finish the match first.");
            return;
          }
          p.ready = !p.ready;
          if (
            r.players.length === 2 &&
            r.players.every((p) => p.ready && p.socket)
          )
            start(r);
          else notify(r);
          return;
        case "lobby":
          if (r.status === "fulltime") {
            r.match = null;
            r.players.forEach((p) => (p.ready = false));
            notify(r);
          }
          return;
        default:
          return;
      }
    });
    socket.on("close", () => {
      clearInterval(heartbeat);
      if (room && member && member.socket === socket) {
        member.socket = null;
        member.goneAt = Date.now();
        member.input = idle();
        member.ready = false;
        notify(room);
      }
    });
    socket.on("error", () => socket.terminate());
  });
  const interval = setInterval(() => {
    const startTime = Date.now();
    for (const r of rooms.values()) {
      for (const p of [...r.players])
        if (!p.socket && Date.now() - p.goneAt > reconnectMs) remove(r, p);
      if (!rooms.has(r.code)) continue;
      if (r.match && r.status === "playing") {
        const inputs = [0, 1].map((t) => {
          const p = r.players.find((p) => p.team === t);
          return p?.socket
            ? Date.now() - p.lastInput < 350
              ? p.input
              : idle(p.input.seq)
            : null;
        }) as [Input | null, Input | null];
        r.match.step(inputs);
        if (r.match.state.tick % 2 === 0 || r.match.state.phase === "fulltime")
          for (const p of r.players)
            send(p.socket, { type: "snapshot", state: r.match.state });
        if (r.match.state.phase === "fulltime") {
          r.status = "fulltime";
          r.updated = Date.now();
          notify(r);
        }
      }
      if (r.status !== "playing" && Date.now() - r.updated > idleMs) {
        for (const p of r.players) {
          send(p.socket, { type: "error", message: "Room expired." });
          p.socket?.close(1000, "Room expired");
        }
        rooms.delete(r.code);
      }
    }
    if (Date.now() - startTime > 30)
      console.warn(
        JSON.stringify({
          event: "slow_tick",
          ms: Date.now() - startTime,
          rooms: rooms.size,
        }),
      );
  }, 1000 / HZ);
  return {
    server,
    rooms,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(interval);
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        server.close(() => resolve());
      }),
  };
}
