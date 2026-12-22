import { aiInput } from "../../ai/src/index.ts";
import {
  BALL_R,
  DT,
  GOAL_H,
  GOAL_HALF,
  HALF_X,
  HALF_Z,
  HZ,
  clamp,
  defaultConfig,
  direction,
  distance,
  idle,
  norm,
  opposite,
  unit,
  type Ball,
  type Input,
  type MatchConfig,
  type Player,
  type State,
  type Stats,
  type Team,
} from "../../shared/src/index.ts";
const formation = [
    [-24, 0],
    [-12, -8],
    [-12, 8],
    [-3, 0],
    [9, 0],
  ],
  roles = ["GK", "DF", "DF", "MF", "FW"] as const;
const stat = (): Stats => ({
  possession: 0,
  shots: 0,
  onTarget: 0,
  xg: 0,
  passes: 0,
  completed: 0,
  tackles: 0,
  saves: 0,
  fouls: 0,
});
const freshBall = (x = 0, z = 0): Ball => ({
  x,
  y: BALL_R,
  z,
  vx: 0,
  vy: 0,
  vz: 0,
  spin: 0,
  lastTouch: null,
  owner: null,
  passFrom: null,
  shotFrom: null,
});
export function makeState(config: Partial<MatchConfig> = {}): State {
  const c = { ...defaultConfig, ...config };
  const players: Player[] = Array.from({ length: 10 }, (_, id) => {
    const team = (id < 5 ? 0 : 1) as Team;
    return {
      id,
      team,
      role: roles[id % 5],
      x: formation[id % 5][0] * direction(team),
      z: formation[id % 5][1],
      vx: 0,
      vz: 0,
      angle: team === 0 ? Math.PI / 2 : -Math.PI / 2,
      stamina: 1,
      cooldown: 0,
      charge: 0,
      touch: 0,
      action: "idle",
      actionTime: 0,
    };
  });
  const s: State = {
    tick: 0,
    time: c.duration,
    phase: "kickoff",
    phaseTicks: HZ,
    score: [0, 0],
    players,
    ball: freshBall(),
    selected: [3, 8],
    stats: [stat(), stat()],
    event: "KICK OFF",
    eventId: 1,
    ack: [0, 0],
    extra: false,
    config: c,
  };
  reset(s, 0);
  if (c.training) resetDrill(s);
  return s;
}
function announce(s: State, event: string) {
  s.event = event;
  s.eventId++;
}
function reset(s: State, kick: Team) {
  for (const p of s.players) {
    p.x = formation[p.id % 5][0] * direction(p.team);
    p.z = formation[p.id % 5][1];
    p.vx = p.vz = p.charge = p.cooldown = 0;
    p.angle = (direction(p.team) * Math.PI) / 2;
    p.touch = 0;
  }
  const p = s.players[kick * 5 + 3];
  p.x = -direction(kick) * 0.85;
  p.z = 0;
  s.ball = freshBall();
  s.ball.owner = p.id;
  s.ball.lastTouch = p.id;
  s.selected = [3, 8];
}
function resetDrill(s: State) {
  const d = s.config.drill;
  reset(s, 0);
  s.phase = "playing";
  s.phaseTicks = 0;
  s.time = 0;
  if (d === "keeper") {
    const keeper = s.players[0];
    s.selected[0] = 0;
    s.ball = freshBall(-14, 0);
    const striker = s.players[9];
    striker.x = -13;
    striker.z = 0;
    s.ball.owner = 9;
    s.ball.lastTouch = 9;
    keeper.x = -24;
    announce(s, "GOALKEEPER PRACTICE");
    return;
  }
  const p = s.players[3];
  p.x = d === "penalties" ? 18 : d === "shooting" ? 13 : -5;
  p.z = 0;
  s.ball = freshBall(p.x + 0.75, 0);
  s.ball.owner = 3;
  s.ball.lastTouch = 3;
  if (d === "penalties" || d === "shooting") {
    for (const q of s.players)
      if (q.id !== p.id && q.id !== 5) {
        q.x = -18 + q.id * 2;
        q.z = q.id % 2 ? 13 : -13;
      }
  }
  announce(s, d === "free" ? "TRAINING ARENA" : d.toUpperCase() + " PRACTICE");
}
export function movePlayer(p: Player, i: Input, dt = DT) {
  const [x, z] = norm(i.x, i.z),
    mag = Math.hypot(x, z),
    speed = i.jockey ? 3.2 : i.sprint && p.stamina > 0.07 ? 8.3 : 5.8;
  const acc = mag > 0.05 ? 20 : 27,
    dx = x * speed - p.vx,
    dz = z * speed - p.vz,
    m = Math.hypot(dx, dz),
    step = Math.min(1, (acc * dt) / (m || 1));
  p.vx += dx * step;
  p.vz += dz * step;
  p.x = clamp(p.x + p.vx * dt, -HALF_X - 1, HALF_X + 1);
  p.z = clamp(p.z + p.vz * dt, -HALF_Z - 1, HALF_Z + 1);
  if (mag > 0.08) {
    let delta = Math.atan2(x, z) - p.angle;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    p.angle += clamp(delta, -9 * dt, 9 * dt);
  }
  p.stamina = clamp(
    p.stamina + (i.sprint && mag > 0.1 ? -0.15 : 0.09) * dt,
    0,
    1,
  );
}
export function passTarget(
  s: State,
  p: Player,
  x: number,
  z: number,
  lead = false,
): Player | undefined {
  const [dx, dz] = unit(
    x || (!z ? Math.sin(p.angle) : 0),
    z || (!x ? Math.cos(p.angle) : 0),
  );
  return s.players
    .filter((q) => q.team === p.team && q.id !== p.id)
    .map((q) => {
      const vx = q.x - p.x,
        vz = q.z - p.z,
        d = Math.hypot(vx, vz),
        alignment = (vx * dx + vz * dz) / (d || 1);
      const intercept = s.players
        .filter((a) => a.team !== p.team)
        .reduce((n, a) => {
          const t = clamp(
            ((a.x - p.x) * vx + (a.z - p.z) * vz) / (d * d || 1),
            0,
            1,
          );
          return (
            n +
            (Math.hypot(a.x - p.x - vx * t, a.z - p.z - vz * t) < 1.6 ? 1 : 0)
          );
        }, 0);
      return {
        q,
        score: alignment * 5 - d * (lead ? 0.025 : 0.07) - intercept * 0.45,
      };
    })
    .sort((a, b) => b.score - a.score)[0]?.q;
}
function kick(
  s: State,
  p: Player,
  i: Input,
  kind: "shot" | "pass" | "cross" | "through",
) {
  const b = s.ball,
    dir = direction(p.team);
  let [ax, az] = unit(
    i.x || (!i.z ? Math.sin(p.angle) : 0),
    i.z || (!i.x ? Math.cos(p.angle) : 0),
  );
  if (Math.hypot(ax, az) < 0.1) {
    ax = dir;
    az = 0;
  }
  let speed = 12,
    lift = 0.15;
  const st = s.stats[p.team];
  if (kind === "shot") {
    const power = clamp(p.charge, 0.15, 1),
      targetZ = clamp(
        p.z + az * (HALF_X - p.x * dir) * 0.9,
        -GOAL_HALF * 1.6,
        GOAL_HALF * 1.6,
      );
    if (Math.abs(ax) < 0.2 || Math.sign(ax) === dir) {
      [ax, az] = unit(HALF_X * dir - p.x, targetZ - p.z);
    }
    speed = 12 + power * 15;
    lift = 1.2 + power * 4.3;
    const d = Math.hypot(HALF_X - p.x * dir, p.z),
      ang = Math.atan2(
        GOAL_HALF * 2 * d,
        Math.max(0.1, d * d + p.z * p.z - GOAL_HALF * GOAL_HALF),
      );
    st.shots++;
    st.xg += clamp(
      0.72 * Math.exp(-d / 15) * Math.min(1, ang / 0.6),
      0.015,
      0.8,
    );
    const travel = (HALF_X * dir - b.x) / (ax * speed || 0.001),
      endZ = b.z + az * speed * travel,
      endY = b.y + lift * travel - 4.905 * travel * travel;
    if (travel > 0 && Math.abs(endZ) < GOAL_HALF && endY < GOAL_H)
      st.onTarget++;
    b.shotFrom = p.id;
    b.passFrom = null;
  } else {
    const q = passTarget(s, p, ax, az, kind === "through");
    if (q) {
      const lead = kind === "through" ? 0.65 : kind === "cross" ? 0.3 : 0.15;
      [ax, az] = unit(q.x + q.vx * lead - b.x, q.z + q.vz * lead - b.z);
      speed = clamp(distance(q, b) * 1.15 + 6, 9, kind === "cross" ? 23 : 19);
    }
    lift = kind === "cross" ? 6.5 : kind === "through" ? 0.4 : 0.1;
    st.passes++;
    b.passFrom = p.id;
    b.shotFrom = null;
  }
  b.owner = null;
  b.lastTouch = p.id;
  b.vx = ax * speed;
  b.vz = az * speed;
  b.vy = lift;
  b.spin = kind === "shot" ? az * 4 : 0;
  p.cooldown = 0.32;
  p.touch = 0.45;
  p.charge = 0;
  p.action = kind === "shot" ? "shoot" : "pass";
  p.actionTime = 0.32;
  announce(
    s,
    kind === "shot"
      ? "SHOT"
      : kind === "cross"
        ? "CROSS"
        : kind === "through"
          ? "THROUGH BALL"
          : "PASS",
  );
}
function acquire(s: State, p: Player) {
  const b = s.ball;
  if (b.owner === p.id) return;
  if (b.passFrom !== null) {
    const from = s.players[b.passFrom];
    if (from.team === p.team && from.id !== p.id) s.stats[p.team].completed++;
    b.passFrom = null;
  }
  if (
    b.shotFrom !== null &&
    p.role === "GK" &&
    s.players[b.shotFrom].team !== p.team
  ) {
    s.stats[p.team].saves++;
    p.action = "save";
    p.actionTime = 0.4;
    announce(s, "SAVE");
  }
  b.shotFrom = null;
  b.owner = p.id;
  b.lastTouch = p.id;
  b.vx *= 0.35;
  b.vz *= 0.35;
  b.vy = 0;
  b.y = BALL_R;
}
function restart(s: State, team: Team, x: number, z: number, event: string) {
  if (s.config.training) {
    resetDrill(s);
    return;
  }
  const p = s.players
    .filter((p) => p.team === team)
    .sort((a, b) => distance(a, { x, z }) - distance(b, { x, z }))[0];
  p.x = x - direction(team) * 0.85;
  p.z = z;
  p.vx = p.vz = 0;
  s.ball = freshBall(x, z);
  s.ball.owner = p.id;
  s.ball.lastTouch = p.id;
  s.selected[team] = p.id;
  s.phase = "restart";
  s.phaseTicks = HZ;
  announce(s, event);
}
export function integrateBall(s: State, dt = DT) {
  const b = s.ball;
  const steps = Math.max(
      1,
      Math.ceil((Math.hypot(b.vx, b.vy, b.vz) * dt) / 0.17),
    ),
    h = dt / steps;
  for (let j = 0; j < steps; j++) {
    const oldX = b.x;
    b.vy -= 9.81 * h;
    const drag =
      b.y <= BALL_R + 0.02 ? Math.exp(-1.55 * h) : Math.exp(-0.11 * h);
    b.vx = (b.vx - b.vz * b.spin * 0.015 * h) * drag;
    b.vz = (b.vz + b.vx * b.spin * 0.015 * h) * drag;
    b.spin *= Math.exp(-0.65 * h);
    b.x += b.vx * h;
    b.y += b.vy * h;
    b.z += b.vz * h;
    if (b.y < BALL_R) {
      b.y = BALL_R;
      b.vy = b.vy < -0.8 ? -b.vy * 0.44 : 0;
    }
    // Substeps smaller than combined radii prevent tunnelling through posts/players.
    for (const sx of [-1, 1]) {
      const gx = HALF_X * sx;
      for (const gz of [-GOAL_HALF, GOAL_HALF]) {
        const dx = b.x - gx,
          dz = b.z - gz,
          d = Math.hypot(dx, dz);
        if (d < 0.32 && b.y < GOAL_H + 0.2) {
          const [nx, nz] = unit(dx, dz),
            dot = b.vx * nx + b.vz * nz;
          if (dot < 0) {
            b.vx -= 1.7 * dot * nx;
            b.vz -= 1.7 * dot * nz;
            b.x = gx + nx * 0.33;
            b.z = gz + nz * 0.33;
            announce(s, "POST");
          }
        }
      }
      const d = Math.hypot(b.x - gx, b.y - GOAL_H);
      if (Math.abs(b.z) < GOAL_HALF && d < 0.32) {
        const [nx, ny] = unit(b.x - gx, b.y - GOAL_H),
          dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= 1.7 * dot * nx;
          b.vy -= 1.7 * dot * ny;
          b.x = gx + nx * 0.33;
          b.y = GOAL_H + ny * 0.33;
          announce(s, "CROSSBAR");
        }
      }
    }
    if (
      Math.abs(b.x) > HALF_X + BALL_R &&
      Math.abs(oldX) <= HALF_X + BALL_R &&
      Math.abs(b.z) < GOAL_HALF - BALL_R &&
      b.y < GOAL_H - BALL_R
    ) {
      const team: Team = b.x > 0 ? 0 : 1;
      s.score[team]++;
      s.phase = "goal";
      s.phaseTicks = HZ * 2;
      announce(s, "GOAL!");
      b.vx = b.vy = b.vz = 0;
      b.owner = null;
      return;
    }
    if (Math.abs(b.x) > HALF_X + BALL_R) {
      const defending: Team = b.x > 0 ? 1 : 0,
        last =
          b.lastTouch === null
            ? opposite(defending)
            : s.players[b.lastTouch].team;
      if (last === defending)
        restart(
          s,
          opposite(defending),
          Math.sign(b.x) * (HALF_X - 0.5),
          Math.sign(b.z || 1) * (HALF_Z - 0.5),
          "CORNER",
        );
      else
        restart(
          s,
          defending,
          Math.sign(b.x) * (HALF_X - 3),
          clamp(b.z, -4, 4),
          "GOAL KICK",
        );
      return;
    }
    if (Math.abs(b.z) > HALF_Z + BALL_R) {
      const t =
        b.lastTouch === null ? 0 : opposite(s.players[b.lastTouch].team);
      restart(
        s,
        t,
        clamp(b.x, -HALF_X + 1, HALF_X - 1),
        Math.sign(b.z) * (HALF_Z - 0.65),
        "KICK IN",
      );
      return;
    }
    if (b.owner === null) {
      for (const p of s.players) {
        if (
          p.touch > 0 ||
          distance(p, b) > (p.role === "GK" ? 1.12 : 0.72) ||
          b.y > (p.role === "GK" ? 2.05 : 1.05)
        )
          continue;
        const v = Math.hypot(b.vx, b.vz);
        if (v < 17 || (p.role === "GK" && Math.abs(p.x) > HALF_X - 7)) {
          acquire(s, p);
          return;
        }
        const [nx, nz] = unit(b.x - p.x, b.z - p.z),
          dot = b.vx * nx + b.vz * nz;
        if (dot < 0) {
          b.vx -= 1.3 * dot * nx;
          b.vz -= 1.3 * dot * nz;
          b.lastTouch = p.id;
        }
      }
    }
  }
}
export class Match {
  state: State;
  private previous: [Input, Input] = [idle(), idle()];
  private aiPrevious = new Map<number, Input>();
  constructor(config: Partial<MatchConfig> = {}) {
    this.state = makeState(config);
  }
  resetDrill() {
    resetDrill(this.state);
  }
  step(inputs: [Input | null, Input | null] = [null, null]) {
    const s = this.state;
    if (s.phase === "fulltime") return;
    s.tick++;
    for (const t of [0, 1] as const) if (inputs[t]) s.ack[t] = inputs[t]!.seq;
    if (s.phase !== "playing") {
      if (--s.phaseTicks <= 0) {
        if (s.phase === "goal") {
          if (s.config.training) resetDrill(s);
          else {
            const t: Team = s.ball.x > 0 ? 1 : 0;
            reset(s, t);
            s.phase = "kickoff";
            s.phaseTicks = HZ;
          }
        } else {
          s.phase = "playing";
          announce(s, "PLAY");
        }
      }
      this.previous = [inputs[0] || idle(), inputs[1] || idle()];
      return;
    }
    if (!s.config.training) {
      s.time = Math.max(0, s.time - DT);
      if (s.time === 0) {
        if (s.config.extraTime && !s.extra && s.score[0] === s.score[1]) {
          s.extra = true;
          s.time = 60;
          announce(s, "EXTRA TIME");
        } else {
          s.phase = "fulltime";
          announce(s, "FULL TIME");
          return;
        }
      }
    }
    const b = s.ball;
    for (const t of [0, 1] as const) {
      const i = inputs[t];
      if (!i) continue;
      const best = s.players
        .filter((p) => p.team === t && p.role !== "GK")
        .sort((a, c) => distance(a, b) - distance(c, b));
      if (i.switch && !this.previous[t].switch) {
        s.selected[t] =
          best.find((p) => p.id !== s.selected[t])?.id ?? s.selected[t];
      } else if (
        s.config.autoSwitch &&
        b.owner !== null &&
        s.players[b.owner].team === t &&
        s.players[b.owner].role !== "GK"
      )
        s.selected[t] = b.owner;
      else if (
        s.config.autoSwitch &&
        distance(s.players[s.selected[t]], b) > 10 &&
        distance(best[0], b) < 3
      )
        s.selected[t] = best[0].id;
    }
    for (const p of s.players) {
      const controlled = inputs[p.team] && s.selected[p.team] === p.id;
      let i = controlled ? inputs[p.team]! : aiInput(p, s);
      const prev = controlled
        ? this.previous[p.team]
        : this.aiPrevious.get(p.id) || idle();
      if (
        s.config.training &&
        s.config.drill !== "free" &&
        s.config.drill !== "keeper" &&
        p.id !== s.selected[0] &&
        p.role !== "GK" &&
        s.config.drill !== "passing"
      )
        i = idle();
      p.cooldown = Math.max(0, p.cooldown - DT);
      p.touch = Math.max(0, p.touch - DT);
      p.actionTime = Math.max(0, p.actionTime - DT);
      movePlayer(p, i);
      const near = distance(p, b) < 1.55 && b.y < 1.1,
        owns = b.owner === p.id;
      if (owns) {
        if (i.shoot) p.charge = clamp(p.charge + DT * 0.9, 0, 1);
        if (prev.shoot && !i.shoot && p.charge > 0) kick(s, p, i, "shot");
        else if (p.cooldown === 0) {
          if (i.cross && !prev.cross) kick(s, p, i, "cross");
          else if (i.through && !prev.through) kick(s, p, i, "through");
          else if (i.pass && !prev.pass) kick(s, p, i, "pass");
        }
      } else if (
        near &&
        p.cooldown === 0 &&
        ((i.pass && !prev.pass) || (i.shoot && !prev.shoot))
      ) {
        p.cooldown = 0.65;
        p.action = "tackle";
        p.actionTime = 0.35;
        if (b.owner !== null && s.players[b.owner].team !== p.team) {
          const q = s.players[b.owner];
          if (distance(p, q) < 1.5) {
            const behind =
              (p.x - q.x) * Math.sin(q.angle) +
                (p.z - q.z) * Math.cos(q.angle) <
              -0.8;
            if (behind && Math.hypot(p.vx, p.vz) > 6.3) {
              s.stats[p.team].fouls++;
              restart(s, q.team, b.x, b.z, "FREE KICK");
              return;
            }
            acquire(s, p);
            s.stats[p.team].tackles++;
            announce(s, "TACKLE");
          }
        } else if (b.owner === null) acquire(s, p);
      }
      if (!controlled) this.aiPrevious.set(p.id, { ...i });
    }
    for (let a = 0; a < s.players.length; a++)
      for (let c = a + 1; c < s.players.length; c++) {
        const p = s.players[a],
          q = s.players[c],
          dx = q.x - p.x,
          dz = q.z - p.z,
          d = Math.hypot(dx, dz);
        if (d < 0.83) {
          const [nx, nz] = d < 0.001 ? [1, 0] : unit(dx, dz),
            push = (0.83 - d) * 0.5;
          p.x -= nx * push;
          p.z -= nz * push;
          q.x += nx * push;
          q.z += nz * push;
        }
      }
    if (b.owner !== null) {
      const p = s.players[b.owner];
      s.stats[p.team].possession += DT;
      const speed = Math.hypot(p.vx, p.vz),
        lead = 0.65 + speed * 0.068,
        tx = p.x + Math.sin(p.angle) * lead,
        tz = p.z + Math.cos(p.angle) * lead;
      if (distance(p, b) > 2.1) {
        b.owner = null;
      } else if (p.touch === 0) {
        b.vx = clamp((tx - b.x) * 8 + p.vx * 0.7, -13, 13);
        b.vz = clamp((tz - b.z) * 8 + p.vz * 0.7, -13, 13);
        p.touch = speed > 6 ? 0.14 : 0.095;
      }
    }
    integrateBall(s);
    this.previous = [
      inputs[0] ? { ...inputs[0] } : idle(),
      inputs[1] ? { ...inputs[1] } : idle(),
    ];
  }
}
