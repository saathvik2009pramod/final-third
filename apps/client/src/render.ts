import * as pc from "playcanvas";
import {
  HALF_X,
  HALF_Z,
  GOAL_H,
  GOAL_HALF,
  teams,
  type State,
  type Player,
  type Team,
} from "../../../packages/shared/src/index.ts";
import type { Settings } from "./settings.ts";
type Figure = {
  root: pc.Entity;
  legs: pc.Entity[];
  arms: pc.Entity[];
  shirt: pc.Entity;
  shorts: pc.Entity;
  marker: pc.Entity;
  shadow: pc.Entity;
  walk: number;
  kit: number;
};
function color(hex: string) {
  return new pc.Color().fromString(hex);
}
export class FieldRenderer {
  app: pc.Application;
  camera: pc.Entity;
  figures: Figure[] = [];
  ball: pc.Entity;
  ballShadow: pc.Entity;
  sun: pc.Entity;
  private mats = new Map<string, pc.StandardMaterial>();
  private cx = 0;
  private first = true;
  private lastQuality = "";
  constructor(
    canvas: HTMLCanvasElement,
    private settings: Settings,
  ) {
    this.app = new pc.Application(canvas, {
      graphicsDeviceOptions: {
        alpha: false,
        antialias: true,
        preserveDrawingBuffer: false,
      },
      mouse: new pc.Mouse(canvas),
    });
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.scene.ambientLight = new pc.Color(0.67, 0.68, 0.69);
    this.app.scene.fog.type = "linear";
    this.app.scene.fog.color = new pc.Color(0.1, 0.17, 0.19);
    this.app.scene.fog.start = 65;
    this.app.scene.fog.end = 160;
    this.camera = new pc.Entity("Broadcast");
    this.camera.addComponent("camera", {
      clearColor: new pc.Color(0.12, 0.2, 0.22),
      nearClip: 0.1,
      farClip: 200,
      fov: 48,
    });
    this.app.root.addChild(this.camera);
    this.sun = new pc.Entity("Sun");
    this.sun.addComponent("light", {
      type: "directional",
      color: new pc.Color(1, 0.96, 0.83),
      intensity: 1.15,
      castShadows: true,
      shadowDistance: 50,
      shadowResolution: 1024,
    });
    this.sun.setEulerAngles(45, 35, 0);
    this.app.root.addChild(this.sun);
    this.stadium();
    const batch = this.app.batcher.addGroup("Static stadium", false, 100);
    for (const entity of this.app.root.children) {
      if (entity instanceof pc.Entity && entity.render)
        entity.render.batchGroupId = batch.id;
    }
    this.app.batcher.generate([batch.id]);
    for (let i = 0; i < 10; i++) this.figures.push(this.figure(i));
    this.ball = this.mesh(
      "sphere",
      "Ball",
      "#f9f5e8",
      [0.44, 0.44, 0.44],
      [0, 0.22, 0],
    );
    this.ballShadow = this.mesh(
      "cylinder",
      "Ball shadow",
      "#23492d",
      [0.45, 0.015, 0.45],
      [0, 0.025, 0],
    );
    this.app.start();
    window.addEventListener("resize", () => this.app.resizeCanvas());
    this.quality();
  }
  private material(hex: string) {
    let m = this.mats.get(hex);
    if (!m) {
      m = new pc.StandardMaterial();
      m.diffuse = color(hex);
      m.gloss = 0.18;
      m.update();
      this.mats.set(hex, m);
    }
    return m;
  }
  private mesh(
    type: "box" | "sphere" | "cylinder" | "capsule" | "cone",
    name: string,
    hex: string,
    scale: number[],
    pos: number[],
    parent = this.app.root,
    shadow = false,
  ) {
    const e = new pc.Entity(name);
    e.addComponent("render", {
      type,
      material: this.material(hex),
      castShadows: shadow,
      receiveShadows: true,
    });
    e.setLocalScale(scale[0], scale[1], scale[2]);
    e.setLocalPosition(pos[0], pos[1], pos[2]);
    parent.addChild(e);
    return e;
  }
  private box(hex: string, s: number[], p: number[], parent?: pc.Entity) {
    return this.mesh("box", "Architecture", hex, s, p, parent);
  }
  private line(x1: number, z1: number, x2: number, z2: number, w = 0.09) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const e = this.box(
      "#e6eada",
      [len, 0.019, w],
      [(x1 + x2) / 2, 0.025, (z1 + z2) / 2],
    );
    e.setLocalEulerAngles(
      0,
      (-Math.atan2(z2 - z1, x2 - x1) * 180) / Math.PI,
      0,
    );
    return e;
  }
  private circle(
    x: number,
    z: number,
    r: number,
    start = 0,
    end = Math.PI * 2,
  ) {
    const count = Math.ceil((end - start) * 10);
    for (let i = 0; i < count; i++) {
      const a = start + ((end - start) * i) / count,
        b = start + ((end - start) * (i + 1)) / count;
      this.line(
        x + r * Math.cos(a),
        z + r * Math.sin(a),
        x + r * Math.cos(b),
        z + r * Math.sin(b),
      );
    }
  }
  private stadium() {
    this.box("#35433d", [78, 0.7, 55], [0, -0.43, 0]);
    this.box("#214a31", [58, 0.17, 40], [0, -0.12, 0]);
    for (let i = 0; i < 12; i++)
      this.box(
        i % 2 ? "#377e3f" : "#418a46",
        [(HALF_X * 2) / 12, 0.05, HALF_Z * 2],
        [-HALF_X + ((i + 0.5) * HALF_X * 2) / 12, -0.025, 0],
      );
    for (const z of [-HALF_Z, HALF_Z]) this.line(-HALF_X, z, HALF_X, z);
    for (const x of [-HALF_X, HALF_X]) this.line(x, -HALF_Z, x, HALF_Z);
    this.line(0, -HALF_Z, 0, HALF_Z);
    this.circle(0, 0, 4.5);
    this.mesh(
      "cylinder",
      "Centre spot",
      "#e6eada",
      [0.18, 0.02, 0.18],
      [0, 0.027, 0],
    );
    for (const d of [-1, 1]) {
      const x = HALF_X * d;
      for (const [deep, w] of [
        [7.8, 9],
        [2.8, 5.2],
      ]) {
        this.line(x, -w, x - deep * d, -w);
        this.line(x - deep * d, -w, x - deep * d, w);
        this.line(x - deep * d, w, x, w);
      }
      this.mesh(
        "cylinder",
        "Penalty spot",
        "#e6eada",
        [0.15, 0.02, 0.15],
        [x - d * 6, 0.027, 0],
      );
      for (const z of [-GOAL_HALF, GOAL_HALF]) {
        this.mesh(
          "cylinder",
          "Post",
          "#f4f6ef",
          [0.16, GOAL_H, 0.16],
          [x, GOAL_H / 2, z],
        );
        this.box("#dbe4db", [2.4, 0.095, 0.095], [x + d * 1.2, 0.1, z]);
        this.box("#dbe4db", [2.4, 0.095, 0.095], [x + d * 1.2, GOAL_H, z]);
      }
      this.box("#f4f6ef", [0.15, 0.15, GOAL_HALF * 2 + 0.16], [x, GOAL_H, 0]);
      this.box("#dbe4db", [0.1, 0.1, GOAL_HALF * 2], [x + d * 2.3, GOAL_H, 0]);
      for (let z = -GOAL_HALF; z <= GOAL_HALF + 0.01; z += 0.46) {
        this.box(
          "#a0b4a6",
          [0.025, GOAL_H, 0.025],
          [x + d * 2.3, GOAL_H / 2, z],
        );
        this.box("#a0b4a6", [2.3, 0.025, 0.025], [x + d * 1.15, GOAL_H, z]);
      }
      for (let y = 0.15; y < GOAL_H; y += 0.35) {
        this.box("#a0b4a6", [0.025, 0.025, GOAL_HALF * 2], [x + d * 2.3, y, 0]);
        for (const z of [-GOAL_HALF, GOAL_HALF])
          this.box("#a0b4a6", [2.3, 0.025, 0.025], [x + d * 1.15, y, z]);
      }
    }
    // Modular stands with coloured seating, concourse, support columns and roof.
    for (const z of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        this.box(
          "#3b494a",
          [66, 0.6, 1.4],
          [0, 0.3 + i * 0.62, z * (20 + i * 1.45)],
        );
        for (let j = 0; j < 28; j++)
          this.box(
            (i + j) % 5 === 0 ? "#839081" : j % 4 === 0 ? "#416d60" : "#283d3a",
            [1.8, 0.22, 0.84],
            [-30 + j * 2.2, 0.75 + i * 0.62, z * (20 + i * 1.45)],
          );
      }
      this.box("#172926", [68, 0.35, 7.4], [0, 5.3, z * 24]);
      for (let j = 0; j < 7; j++)
        this.box("#65726c", [0.23, 5, 0.25], [-30 + j * 10, 2.5, z * 27.3]);
      for (let j = 0; j < 16; j++) {
        this.box(
          j % 3 === 0 ? "#c6f957" : "#263932",
          [3.4, 0.64, 0.14],
          [-27 + j * 3.6, 0.37, z * 18.8],
        );
      }
    }
    for (const x of [-1, 1]) {
      this.box("#2d3e3a", [0.7, 3.8, 38], [x * 31, 1.7, 0]);
      for (let j = 0; j < 6; j++)
        this.box("#536661", [0.15, 2.1, 3.8], [x * 30.6, 1.1, -15 + j * 6]);
    }
    for (const x of [-30, 30])
      for (const z of [-24, 24]) {
        this.box("#79867c", [0.3, 10, 0.3], [x, 5, z]);
        this.box("#dfe6d2", [2.3, 0.6, 0.5], [x, 10, z]);
      }
  }
  private figure(id: number): Figure {
    const r = new pc.Entity("Footballer " + id);
    this.app.root.addChild(r);
    const kit = id < 5 ? 0 : 1,
      skin = ["#9b6040", "#d4a47e", "#693c2e", "#ba8960", "#e4c19b"][id % 5];
    const shirt = this.mesh(
      "box",
      "Shirt",
      teams[kit].color,
      [0.58, 0.55, 0.34],
      [0, 1.19, 0],
      r,
      true,
    );
    const shorts = this.mesh(
      "box",
      "Shorts",
      teams[kit].trim,
      [0.52, 0.34, 0.37],
      [0, 0.88, 0],
      r,
      true,
    );
    this.mesh(
      "sphere",
      "Head",
      skin,
      [0.32, 0.39, 0.33],
      [0, 1.69, 0],
      r,
      true,
    );
    this.mesh(
      "sphere",
      "Hair",
      "#302923",
      [0.33, 0.15, 0.34],
      [0, 1.81, -0.015],
      r,
    );
    this.mesh("cylinder", "Neck", skin, [0.19, 0.16, 0.19], [0, 1.5, 0], r);
    const legs: pc.Entity[] = [],
      arms: pc.Entity[] = [];
    for (const d of [-1, 1]) {
      const leg = new pc.Entity("Leg");
      r.addChild(leg);
      leg.setLocalPosition(d * 0.15, 0.81, 0);
      legs.push(leg);
      this.mesh(
        "cylinder",
        "Leg",
        skin,
        [0.22, 0.39, 0.22],
        [0, -0.16, 0],
        leg,
        true,
      );
      this.mesh(
        "cylinder",
        "Sock",
        "#ecece0",
        [0.17, 0.38, 0.17],
        [0, -0.5, 0],
        leg,
      );
      this.mesh(
        "box",
        "Boot",
        "#191f1e",
        [0.21, 0.12, 0.33],
        [0, -0.73, 0.07],
        leg,
      );
      const arm = new pc.Entity("Arm");
      r.addChild(arm);
      arm.setLocalPosition(d * 0.32, 1.43, 0);
      arms.push(arm);
      this.mesh(
        "cylinder",
        "Sleeve",
        teams[kit].color,
        [0.22, 0.25, 0.23],
        [0, -0.09, 0],
        arm,
      );
      this.mesh(
        "cylinder",
        "Forearm",
        skin,
        [0.14, 0.32, 0.15],
        [0, -0.34, 0],
        arm,
      );
      arm.setLocalEulerAngles(0, 0, d * 10);
    }
    const marker = this.mesh(
      "cylinder",
      "Selection",
      "#cbff45",
      [1.16, 0.035, 1.16],
      [0, 0.025, 0],
      r,
    );
    marker.enabled = false;
    const shadow = this.mesh(
      "cylinder",
      "Player shadow",
      "#25542c",
      [0.81, 0.015, 0.69],
      [0, 0.018, 0],
      r,
    );
    return { root: r, legs, arms, shirt, shorts, marker, shadow, walk: 0, kit };
  }
  quality() {
    if (this.lastQuality === this.settings.quality) return;
    this.lastQuality = this.settings.quality;
    this.app.graphicsDevice.maxPixelRatio =
      this.settings.quality === "high"
        ? Math.min(devicePixelRatio, 1.6)
        : this.settings.quality === "medium"
          ? 1
          : 0.7;
    this.sun.light!.castShadows = this.settings.quality !== "low";
    this.sun.light!.shadowResolution =
      this.settings.quality === "high" ? 2048 : 1024;
    this.app.resizeCanvas();
  }
  render(s: State, team: Team, dt: number, menu = false) {
    this.quality();
    const t = 1 - Math.exp(-dt * 20);
    for (const p of s.players) {
      const f = this.figures[p.id],
        pos = f.root.getPosition(),
        kit = s.config.kits[p.team];
      if (kit !== f.kit) {
        f.kit = kit;
        f.shirt.render!.material = this.material(teams[kit].color);
        f.shorts.render!.material = this.material(teams[kit].trim);
        for (const arm of f.arms) {
          const sleeve = arm.findByName("Sleeve") as pc.Entity;
          sleeve.render!.material = this.material(teams[kit].color);
        }
      }
      if (this.first || Math.hypot(pos.x - p.x, pos.z - p.z) > 7)
        f.root.setPosition(p.x, 0, p.z);
      else
        f.root.setPosition(
          pc.math.lerp(pos.x, p.x, t),
          0,
          pc.math.lerp(pos.z, p.z, t),
        );
      this.pose(f, p, dt);
      f.marker.enabled = !menu && s.selected[team] === p.id;
    }
    const b = s.ball,
      ballPos = this.ball.getPosition();
    if (this.first || Math.hypot(ballPos.x - b.x, ballPos.z - b.z) > 5)
      this.ball.setPosition(b.x, b.y, b.z);
    else
      this.ball.setPosition(
        pc.math.lerp(ballPos.x, b.x, t),
        pc.math.lerp(ballPos.y, b.y, t),
        pc.math.lerp(ballPos.z, b.z, t),
      );
    this.ball.rotate(b.vz * dt * 230, 0, -b.vx * dt * 230);
    this.ballShadow.setPosition(b.x, 0.025, b.z);
    const target = menu ? 1 : Math.max(-23, Math.min(23, b.x * 0.86));
    this.cx = this.first
      ? target
      : pc.math.lerp(
          this.cx,
          target,
          1 - Math.exp(-dt * (this.settings.motion ? 2.5 : 1)),
        );
    const preset = this.settings.camera,
      wide = preset === "wide",
      close = preset === "close";
    const z = (wide || menu ? 48 : close ? 24 : 32) / this.settings.zoom,
      y =
        ((wide || menu ? 35 : close ? 14 : 19) * this.settings.cameraHeight) /
        this.settings.zoom;
    this.camera.setPosition(this.cx - 3, y, z);
    this.camera.lookAt(
      this.cx,
      0,
      menu ? 0 : Math.max(-5.5, Math.min(5.5, b.z * 0.4)),
    );
    this.first = false;
  }
  private pose(f: Figure, p: Player, dt: number) {
    f.root.setEulerAngles(0, (p.angle * 180) / Math.PI, 0);
    const speed = Math.hypot(p.vx, p.vz);
    f.walk += dt * (3 + speed * 1.5);
    for (let i = 0; i < 2; i++) {
      let angle = Math.sin(f.walk + i * Math.PI) * Math.min(39, speed * 5.5);
      if (p.actionTime > 0 && i === 0)
        angle = p.action === "shoot" ? -62 : p.action === "tackle" ? -42 : -32;
      f.legs[i].setLocalEulerAngles(angle, 0, 0);
      f.arms[i].setLocalEulerAngles(-angle * 0.65, 0, (i === 0 ? -1 : 1) * 13);
    }
  }
}
