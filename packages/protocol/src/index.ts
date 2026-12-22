import {
  idle,
  norm,
  type Input,
  type MatchConfig,
  type State,
  type Team,
} from "../../shared/src/index.ts";
export type Command =
  | { type: "create" | "quick"; name: string }
  | { type: "join"; code: string; name: string }
  | { type: "resume"; code: string; token: string }
  | { type: "ready" | "start" | "leave" | "rematch" }
  | { type: "settings"; config: Partial<MatchConfig> }
  | { type: "kit"; kit: number }
  | { type: "input"; input: Input }
  | { type: "ping"; at: number };
export type Member = {
  name: string;
  team: Team;
  ready: boolean;
  connected: boolean;
  host: boolean;
};
export interface Lobby {
  code: string;
  members: Member[];
  config: MatchConfig;
  status: "waiting" | "ready" | "playing" | "fulltime";
  public: boolean;
}
export type Message =
  | { type: "welcome"; code: string; token: string; team: Team }
  | { type: "lobby"; lobby: Lobby }
  | { type: "snapshot"; state: State }
  | { type: "error"; message: string }
  | { type: "pong"; at: number };
export function parseInput(value: unknown): Input | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<Input>;
  if (
    typeof v.x !== "number" ||
    typeof v.z !== "number" ||
    !Number.isFinite(v.x) ||
    !Number.isFinite(v.z) ||
    Math.abs(v.x) > 1 ||
    Math.abs(v.z) > 1 ||
    !Number.isSafeInteger(v.seq) ||
    v.seq! < 0
  )
    return null;
  const b = idle(v.seq),
    [x, z] = norm(v.x, v.z);
  b.x = x;
  b.z = z;
  for (const k of [
    "shoot",
    "pass",
    "cross",
    "through",
    "switch",
    "sprint",
    "jockey",
  ] as const) {
    if (typeof v[k] !== "boolean") return null;
    b[k] = v[k]!;
  }
  return b;
}
