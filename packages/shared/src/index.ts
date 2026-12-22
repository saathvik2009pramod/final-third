export const HZ = 30,
  DT = 1 / HZ,
  HALF_X = 26,
  HALF_Z = 17,
  GOAL_HALF = 3.7,
  GOAL_H = 2.45,
  BALL_R = 0.22;
export type Team = 0 | 1;
export type Difficulty = "easy" | "normal" | "hard";
export type Drill =
  "free" | "shooting" | "passing" | "dribbling" | "penalties" | "keeper";
export type Phase = "kickoff" | "playing" | "goal" | "restart" | "fulltime";
export type Action =
  "pass" | "cross" | "through" | "switch" | "shoot" | "sprint" | "jockey";
export interface Input {
  x: number;
  z: number;
  shoot: boolean;
  pass: boolean;
  cross: boolean;
  through: boolean;
  switch: boolean;
  sprint: boolean;
  jockey: boolean;
  seq: number;
}
export const idle = (seq = 0): Input => ({
  x: 0,
  z: 0,
  shoot: false,
  pass: false,
  cross: false,
  through: false,
  switch: false,
  sprint: false,
  jockey: false,
  seq,
});
export interface Player {
  id: number;
  team: Team;
  role: "GK" | "DF" | "MF" | "FW";
  x: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  stamina: number;
  cooldown: number;
  charge: number;
  touch: number;
  action: string;
  actionTime: number;
}
export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  owner: number | null;
  lastTouch: number | null;
  passFrom: number | null;
  shotFrom: number | null;
}
export interface Stats {
  possession: number;
  shots: number;
  onTarget: number;
  xg: number;
  passes: number;
  completed: number;
  tackles: number;
  saves: number;
  fouls: number;
}
export interface MatchConfig {
  duration: number;
  difficulty: Difficulty;
  training: boolean;
  drill: Drill;
  extraTime: boolean;
  autoSwitch: boolean;
  kits: [number, number];
}
export const defaultConfig: MatchConfig = {
  duration: 240,
  difficulty: "normal",
  training: false,
  drill: "free",
  extraTime: false,
  autoSwitch: true,
  kits: [0, 1],
};
export interface State {
  tick: number;
  time: number;
  phase: Phase;
  phaseTicks: number;
  score: [number, number];
  players: Player[];
  ball: Ball;
  selected: [number, number];
  stats: [Stats, Stats];
  event: string;
  eventId: number;
  ack: [number, number];
  extra: boolean;
  config: MatchConfig;
}
export const teams = [
  { name: "Forest Athletic", short: "FOR", color: "#9ef742", trim: "#173e30" },
  { name: "Harbour City", short: "HBR", color: "#f45b54", trim: "#202c46" },
  { name: "Northstar FC", short: "NST", color: "#53bfff", trim: "#182b45" },
  { name: "Amber United", short: "AMB", color: "#ffca5b", trim: "#513221" },
] as const;
export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(b, n));
export const norm = (x: number, z: number): [number, number] => {
  const m = Math.max(1, Math.hypot(x, z));
  return [x / m, z / m];
};
export const unit = (x: number, z: number): [number, number] => {
  const m = Math.hypot(x, z) || 1;
  return [x / m, z / m];
};
export const distance = (
  a: { x: number; z: number },
  b: { x: number; z: number },
) => Math.hypot(a.x - b.x, a.z - b.z);
export const opposite = (t: Team): Team => (t === 0 ? 1 : 0);
export const direction = (t: Team) => (t === 0 ? 1 : -1);
export function cleanConfig(
  v: unknown,
  base: MatchConfig = defaultConfig,
): MatchConfig {
  const a = (v && typeof v === "object" ? v : {}) as Partial<MatchConfig>;
  const kits =
    Array.isArray(a.kits) &&
    a.kits.length === 2 &&
    a.kits.every((k) => Number.isInteger(k) && k >= 0 && k < teams.length) &&
    a.kits[0] !== a.kits[1]
      ? ([a.kits[0], a.kits[1]] as [number, number])
      : base.kits;
  return {
    ...base,
    duration: [120, 240, 360].includes(Number(a.duration))
      ? Number(a.duration)
      : base.duration,
    difficulty: ["easy", "normal", "hard"].includes(String(a.difficulty))
      ? a.difficulty!
      : base.difficulty,
    extraTime: typeof a.extraTime === "boolean" ? a.extraTime : base.extraTime,
    autoSwitch:
      typeof a.autoSwitch === "boolean" ? a.autoSwitch : base.autoSwitch,
    kits,
  };
}
