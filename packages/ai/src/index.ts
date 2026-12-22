import {
  clamp,
  distance,
  direction,
  HALF_X,
  HALF_Z,
  idle,
  unit,
  type Input,
  type Player,
  type State,
} from "../../shared/src/index.ts";
const formation = [
  [-24, 0],
  [-13, -8],
  [-13, 8],
  [-1, 0],
  [10, 0],
];
export function aiInput(p: Player, s: State): Input {
  const b = s.ball,
    dir = direction(p.team),
    own = s.players.filter((v) => v.team === p.team),
    carrier = b.owner === null ? undefined : s.players[b.owner];
  const has = carrier?.team === p.team;
  const difficulty = s.config.difficulty,
    skill = difficulty === "hard" ? 1 : difficulty === "normal" ? 0.75 : 0.45;
  const out = idle();
  const closest = own
    .filter((v) => v.role !== "GK")
    .sort((a, bp) => distance(a, b) - distance(bp, b))[0];
  let tx = formation[p.id % 5][0] * dir,
    tz = formation[p.id % 5][1];
  if (p.role === "GK") {
    tx = (-HALF_X + 1.2 + clamp((b.x * dir + HALF_X) * 0.09, 0, 4)) * dir;
    const projected =
      b.vx * dir < -2
        ? b.z + b.vz * clamp((-HALF_X * dir - b.x) / b.vx, 0, 0.8)
        : b.z;
    tz = clamp(projected * 0.63, -3.2, 3.2);
    if (b.x * dir < -HALF_X + 5.5 && distance(p, b) < 4.3 && b.y < 1.9) {
      tx = b.x;
      tz = b.z;
    }
  } else if (p.id === b.owner) {
    tx = HALF_X * dir;
    tz = clamp(b.z * 0.5, -6, 6);
    const goalDist = Math.hypot(HALF_X - p.x * dir, p.z);
    const pressured = s.players.some(
      (q) => q.team !== p.team && distance(p, q) < 2.3,
    );
    if (goalDist < 10 + skill * 6 && Math.abs(p.z) < 10) {
      out.shoot = p.charge < 0.35 + skill * 0.3;
      tz = 0;
    } else if (pressured && s.tick % Math.round(20 - skill * 9) === 0)
      out.pass = true;
    out.sprint = !pressured && goalDist > 12;
  } else if (!has && p === closest) {
    tx = b.x + b.vx * 0.14;
    tz = b.z + b.vz * 0.14;
    out.sprint = distance(p, b) > 4;
    out.pass =
      distance(p, b) < 1.65 &&
      carrier?.team !== p.team &&
      s.tick % Math.round(14 - skill * 6) === 0;
  } else {
    const shift = clamp(b.x * 0.38, -9, 9);
    tx = clamp(tx + shift + (has ? dir * 3 : -dir * 2), -23, 23);
    tz = clamp(
      tz + b.z * 0.23 + (has && p.role === "FW" ? Math.sign(b.z || 1) * -4 : 0),
      -HALF_Z + 1,
      HALF_Z - 1,
    );
    if (has && p.role === "MF") tx = clamp(b.x - dir * 5, -19, 19);
    if (!has && carrier) {
      const threat = s.players
        .filter((q) => q.team !== p.team && q.role !== "GK")
        .sort(
          (a, c) =>
            distance(a, { x: tx, z: tz }) - distance(c, { x: tx, z: tz }),
        )[0];
      if (threat) {
        tx = tx * 0.65 + (threat.x - dir * 2) * 0.35;
        tz = tz * 0.65 + threat.z * 0.35;
      }
    }
  }
  if (p.role === "GK" && p.id === b.owner) {
    out.cross = true;
    tx = dir * 10;
    tz = 0;
  }
  const d = Math.hypot(tx - p.x, tz - p.z);
  [out.x, out.z] = unit(tx - p.x, tz - p.z);
  if (d < 0.6) {
    out.x = 0;
    out.z = 0;
  } else if (d < 2) {
    out.x *= 0.6;
    out.z *= 0.6;
  }
  return out;
}
