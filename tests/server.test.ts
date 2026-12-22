import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { createGameServer } from "../apps/server/src/server.ts";
import type { Message } from "../packages/protocol/src/index.ts";
import { idle } from "../packages/shared/src/index.ts";
let game: ReturnType<typeof createGameServer>, url: string;
class Peer {
  ws: WebSocket;
  messages: Message[] = [];
  constructor() {
    this.ws = new WebSocket(url);
    this.ws.on("message", (d) => this.messages.push(JSON.parse(d.toString())));
  }
  async open() {
    if (this.ws.readyState === 1) return;
    await new Promise<void>((r) => this.ws.once("open", () => r()));
  }
  send(v: unknown) {
    this.ws.send(JSON.stringify(v));
  }
  async get<T extends Message["type"]>(
    type: T,
    predicate: (m: Extract<Message, { type: T }>) => boolean = () => true,
  ) {
    for (let i = 0; i < 150; i++) {
      const m = this.messages.findIndex(
        (v) => v.type === type && predicate(v as Extract<Message, { type: T }>),
      );
      if (m >= 0)
        return this.messages.splice(m, 1)[0] as Extract<Message, { type: T }>;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw Error("Missing " + type);
  }
  close() {
    this.ws.close();
  }
}
beforeAll(async () => {
  game = createGameServer({ reconnectMs: 800, idleMs: 3000 });
  await new Promise<void>((r) => game.server.listen(0, "127.0.0.1", r));
  const a = game.server.address();
  if (!a || typeof a === "string") throw Error("Missing port");
  url = "ws://127.0.0.1:" + a.port;
});
afterAll(async () => game?.close());
describe("real WebSocket server", () => {
  it("private invitations, full room, permissions, snapshots, scoring, rematch and reconnect", async () => {
    const a = new Peer(),
      b = new Peer(),
      c = new Peer();
    await Promise.all([a.open(), b.open(), c.open()]);
    c.send({ type: "join", code: "not-real", name: "C" });
    expect((await c.get("error")).message).toContain("not found");
    a.send({ type: "create", name: "A" });
    const welcome = await a.get("welcome");
    b.send({ type: "join", code: welcome.code, name: "B" });
    const w2 = await b.get("welcome");
    expect(w2.team).toBe(1);
    c.send({ type: "join", code: welcome.code, name: "C" });
    expect((await c.get("error")).message).toContain("full");
    b.send({ type: "settings", config: { duration: 120 } });
    expect((await b.get("error")).message).toContain("host");
    b.send({ type: "start" });
    expect((await b.get("error")).message).toContain("host");
    a.send({ type: "settings", config: { duration: 120 } });
    await a.get("lobby", (m) => m.lobby.config.duration === 120);
    a.send({ type: "ready" });
    b.send({ type: "ready" });
    await a.get("lobby", (m) => m.lobby.status === "ready");
    a.send({ type: "start" });
    const snap = await a.get("snapshot"),
      snap2 = await b.get("snapshot");
    expect(snap.state.score).toEqual(snap2.state.score);
    a.send({ type: "input", input: { ...idle(2), x: 100 } });
    await new Promise((r) => setTimeout(r, 100));
    expect(game.rooms.get(welcome.code)!.players[0].input.seq).toBe(0);
    a.send({ type: "input", input: { ...idle(3), x: 1 } });
    await a.get("snapshot", (m) => m.state.ack[0] === 3);
    const r = game.rooms.get(welcome.code)!;
    r.match!.state.phase = "playing";
    Object.assign(r.match!.state.ball, {
      x: 25.7,
      y: 0.4,
      z: 0,
      vx: 27,
      vy: 0,
      vz: 0,
      owner: null,
    });
    expect(
      (await a.get("snapshot", (m) => m.state.score[0] === 1)).state.score,
    ).toEqual([1, 0]);
    expect(
      (await b.get("snapshot", (m) => m.state.score[0] === 1)).state.score,
    ).toEqual([1, 0]);
    b.close();
    await a.get("lobby", (m) => m.lobby.members.some((p) => !p.connected));
    const b2 = new Peer();
    await b2.open();
    b2.send({ type: "resume", code: welcome.code, token: w2.token });
    expect((await b2.get("welcome")).team).toBe(1);
    r.match!.state.phase = "playing";
    r.match!.state.time = 0.01;
    await a.get("lobby", (m) => m.lobby.status === "fulltime");
    await b2.get("lobby", (m) => m.lobby.status === "fulltime");
    a.send({ type: "rematch" });
    b2.send({ type: "rematch" });
    expect(
      (
        await a.get(
          "snapshot",
          (m) => m.state.score[0] === 0 && m.state.phase === "kickoff",
        )
      ).state.score,
    ).toEqual([0, 0]);
    a.send({ type: "leave" });
    b2.send({ type: "leave" });
    await new Promise((r) => setTimeout(r, 100));
    expect(game.rooms.has(welcome.code)).toBe(false);
    a.close();
    b2.close();
    c.close();
  });
  it("public matchmaking pairs actual connected opponents", async () => {
    const a = new Peer(),
      b = new Peer();
    await Promise.all([a.open(), b.open()]);
    a.send({ type: "quick", name: "Alice" });
    const w = await a.get("welcome");
    b.send({ type: "quick", name: "Bob" });
    expect((await b.get("welcome")).code).toBe(w.code);
    expect((await a.get("snapshot")).state.players).toHaveLength(10);
    a.close();
    b.close();
  });
});
