import type { Command, Message } from "../../../packages/protocol/src/index.ts";
export class Network {
  socket: WebSocket | null = null;
  code = "";
  token = "";
  team: 0 | 1 = 0;
  ping = 0;
  private retry = 0;
  private timeout = 0;
  private heartbeat = 0;
  private stopped = false;
  constructor(
    private onMessage: (m: Message) => void,
    private status: (s: string) => void,
  ) {}
  get connected() {
    return this.socket?.readyState === WebSocket.OPEN;
  }
  connect(command: Command) {
    this.stopped = false;
    if (command.type === "join") {
      try {
        const token = sessionStorage.getItem(
          "ft-room-" + command.code.toUpperCase(),
        );
        if (token) {
          this.code = command.code.toUpperCase();
          this.token = token;
          this.open({ type: "resume", code: this.code, token });
          return;
        }
      } catch {
        /* storage unavailable */
      }
    }
    this.open(command);
  }
  private open(command: Command) {
    clearTimeout(this.timeout);
    clearInterval(this.heartbeat);
    const url =
      import.meta.env.VITE_SERVER_URL ||
      (location.protocol === "https:" ? "wss:" : "ws:") +
        "//" +
        location.hostname +
        ":2567";
    this.status(command.type === "resume" ? "Reconnecting…" : "Connecting…");
    try {
      const ws = new WebSocket(url);
      this.socket = ws;
      this.timeout = window.setTimeout(() => {
        if (ws.readyState === WebSocket.CONNECTING) {
          ws.close();
          this.status("Server unavailable. Retry or play offline.");
        }
      }, 15000);
      ws.onopen = () => {
        clearTimeout(this.timeout);
        if (ws !== this.socket) return;
        this.status("Connected");
        this.send(command);
        this.heartbeat = window.setInterval(
          () => this.send({ type: "ping", at: performance.now() }),
          1500,
        );
      };
      ws.onmessage = (e) => {
        if (ws !== this.socket) return;
        let m: Message;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m.type === "welcome") {
          this.code = m.code;
          this.token = m.token;
          this.team = m.team;
          this.retry = 0;
          try {
            sessionStorage.setItem("ft-room-" + m.code, m.token);
          } catch {
            /* storage unavailable */
          }
        }
        if (
          m.type === "error" &&
          command.type === "resume" &&
          /expired|already connected/.test(m.message)
        ) {
          try {
            sessionStorage.removeItem("ft-room-" + command.code);
          } catch {
            /* storage unavailable */
          }
          this.code = this.token = "";
        }
        if (m.type === "pong")
          this.ping = Math.max(0, Math.round(performance.now() - m.at));
        else this.onMessage(m);
      };
      ws.onclose = () => {
        if (ws !== this.socket) return;
        clearInterval(this.heartbeat);
        clearTimeout(this.timeout);
        if (this.stopped) return;
        if (this.code && this.token && this.retry < 8) {
          this.status("Connection lost. Reconnecting…");
          this.retry++;
          this.timeout = window.setTimeout(
            () =>
              this.open({ type: "resume", code: this.code, token: this.token }),
            Math.min(5000, 1000 * this.retry),
          );
        } else this.status("Connection unavailable. Return to menu or retry.");
      };
      ws.onerror = () => {
        this.status("Connection failure. Offline mode is available.");
      };
    } catch {
      this.status("Invalid server address. Offline mode is available.");
    }
  }
  send(m: Command | { type: "lobby" }) {
    if (this.connected) this.socket!.send(JSON.stringify(m));
  }
  close() {
    this.stopped = true;
    try {
      sessionStorage.removeItem("ft-room-" + this.code);
    } catch {
      /* storage unavailable */
    }
    clearTimeout(this.timeout);
    clearInterval(this.heartbeat);
    this.send({ type: "leave" });
    this.socket?.close();
    this.socket = null;
    this.code = this.token = "";
  }
}
