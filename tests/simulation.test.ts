import { describe, it, expect } from "vitest";
import {
  Match,
  makeState,
  movePlayer,
  integrateBall,
  passTarget,
} from "../packages/simulation/src/index.ts";
import {
  BALL_R,
  DT,
  HALF_X,
  HALF_Z,
  HZ,
  idle,
  norm,
} from "../packages/shared/src/index.ts";
import { parseInput } from "../packages/protocol/src/index.ts";
import { aiInput } from "../packages/ai/src/index.ts";
describe("simulation", () => {
  it("normalises diagonal input and accelerates rather than teleporting", () => {
    expect(Math.hypot(...norm(1, 1))).toBeCloseTo(1);
    const p = makeState().players[3];
    const before = p.x;
    movePlayer(p, { ...idle(), x: 1, z: 1 });
    expect(p.x - before).toBeLessThan(0.03);
    expect(Math.hypot(p.vx, p.vz)).toBeCloseTo(20 * DT);
  });
  it("stamina depletes while sprinting and recovers", () => {
    const p = makeState().players[3];
    for (let n = 0; n < 30; n++)
      movePlayer(p, { ...idle(), x: 1, sprint: true });
    expect(p.stamina).toBeLessThan(1);
    for (let n = 0; n < 75; n++) movePlayer(p, idle());
    expect(p.stamina).toBeCloseTo(1);
  });
  it("ball rolls and decelerates, gravity returns it to ground", () => {
    const s = makeState();
    s.ball = {
      ...s.ball,
      owner: null,
      x: 0,
      y: 2,
      z: -15,
      vx: 7,
      vy: 0,
      vz: 0,
    };
    const v = s.ball.vx;
    for (let i = 0; i < HZ; i++) integrateBall(s);
    expect(s.ball.y).toBeGreaterThanOrEqual(BALL_R);
    expect(s.ball.vx).toBeLessThan(v);
    expect(s.ball.x).toBeGreaterThan(0);
  });
  it("scores when the whole ball crosses the goal and once per restart", () => {
    const m = new Match(),
      s = m.state;
    s.phase = "playing";
    s.ball = {
      ...s.ball,
      x: HALF_X - 0.4,
      z: 0,
      y: 0.4,
      vx: 27,
      vy: 0,
      vz: 0,
      owner: null,
    };
    integrateBall(s);
    expect(s.score).toEqual([1, 0]);
    expect(s.phase).toBe("goal");
    for (let i = 0; i < 30; i++) m.step();
    expect(s.score[0]).toBe(1);
  });
  it("rejects out-of-goal line shots", () => {
    const s = makeState();
    s.phase = "playing";
    s.ball = {
      ...s.ball,
      owner: null,
      x: HALF_X - 0.4,
      z: 7,
      y: BALL_R,
      vx: 27,
      vz: 0,
    };
    integrateBall(s);
    expect(s.score[0]).toBe(0);
    expect(s.phase).toBe("restart");
    expect(s.event).toBe("GOAL KICK");
  });
  it("detects touchline restart", () => {
    const s = makeState();
    s.phase = "playing";
    s.ball = {
      ...s.ball,
      owner: null,
      x: 0,
      z: HALF_Z - 0.3,
      y: BALL_R,
      vz: 24,
      vx: 0,
    };
    integrateBall(s);
    expect(s.event).toBe("KICK IN");
  });
  it("selects a forward teammate for directional pass", () => {
    const s = makeState(),
      p = s.players[3];
    p.x = 0;
    p.z = 0;
    expect(passTarget(s, p, 1, 0)?.id).toBe(4);
  });
  it("charges and releases shot, records actual xG", () => {
    const m = new Match({ training: true, drill: "shooting" }),
      s = m.state;
    for (let i = 0; i < 15; i++)
      m.step([{ ...idle(i + 1), shoot: true }, null]);
    expect(s.players[3].charge).toBeGreaterThan(0.3);
    m.step([idle(16), null]);
    expect(s.stats[0].shots).toBe(1);
    expect(s.stats[0].xg).toBeGreaterThan(0);
    expect(s.ball.owner).toBeNull();
  });
  it("advances timer to full time", () => {
    const m = new Match({ duration: 1 });
    for (let i = 0; i < 100; i++) m.step([idle(), idle()]);
    expect(m.state.phase).toBe("fulltime");
    expect(m.state.time).toBe(0);
  });
  it("goalkeeper moves and AI is bounded", () => {
    const s = makeState();
    s.ball.z = 12;
    const i = aiInput(s.players[0], s);
    expect(i.z).toBeGreaterThan(0);
    expect(Math.hypot(i.x, i.z)).toBeLessThanOrEqual(1.0001);
  });
  it("rejects malicious input, normalises valid input", () => {
    expect(parseInput({ ...idle(), x: 99 })).toBeNull();
    expect(parseInput({ ...idle(), z: NaN })).toBeNull();
    expect(parseInput({ ...idle(), seq: -1 })).toBeNull();
    expect(parseInput({ ...idle(3), x: 1, z: 1 })?.x).toBeCloseTo(Math.SQRT1_2);
  });
});

describe("football contact and statistics", () => {
  it("rebounds a fast ball off a goalpost rather than awarding a goal", () => {
    const s = makeState();
    s.phase = "playing";
    Object.assign(s.ball, {
      owner: null,
      x: HALF_X - 0.5,
      z: 3.7,
      y: 0.55,
      vx: 27,
      vy: 0,
      vz: 0,
    });
    integrateBall(s);
    expect(s.score[0]).toBe(0);
    expect(s.ball.vx).toBeLessThan(0);
    expect(s.event).toBe("POST");
  });
  it("credits a completed pass only after teammate possession", () => {
    const s = makeState();
    const target = s.players[4];
    s.phase = "playing";
    s.stats[0].passes = 1;
    Object.assign(s.ball, {
      owner: null,
      x: target.x - 0.3,
      z: target.z,
      y: BALL_R,
      vx: 2,
      vy: 0,
      vz: 0,
      passFrom: 3,
    });
    integrateBall(s);
    expect(s.ball.owner).toBe(4);
    expect(s.stats[0].completed).toBe(1);
    expect(s.ball.passFrom).toBeNull();
  });
  it("a well-positioned press wins possession and records a tackle", () => {
    const m = new Match({ autoSwitch: false });
    const s = m.state;
    s.phase = "playing";
    s.players[3].x = 0;
    s.players[3].z = 0;
    s.players[8].x = 0.95;
    s.players[8].z = 0;
    Object.assign(s.ball, {
      owner: 3,
      x: 0.5,
      z: 0,
      y: BALL_R,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    m.step([idle(1), { ...idle(1), pass: true }]);
    expect(s.ball.owner).toBe(8);
    expect(s.stats[1].tackles).toBe(1);
  });
  it("records an actual goalkeeper capture as a save", () => {
    const s = makeState();
    const keeper = s.players[5];
    s.phase = "playing";
    Object.assign(s.ball, {
      owner: null,
      x: keeper.x - 0.45,
      z: keeper.z,
      y: 0.7,
      vx: 9,
      vy: 0,
      vz: 0,
      shotFrom: 3,
    });
    integrateBall(s);
    expect(s.ball.owner).toBe(5);
    expect(s.stats[1].saves).toBe(1);
  });
});
