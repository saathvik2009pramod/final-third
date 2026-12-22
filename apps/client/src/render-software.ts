import {
  HALF_X,
  HALF_Z,
  GOAL_HALF,
  GOAL_H,
  BALL_R,
  clamp,
  teams,
  type Player,
  type State,
  type Team,
} from "../../../packages/shared/src/index.ts";
import type { Settings } from "./settings.ts";

type V3 = [number, number, number];
type P2 = [number, number, number];
type Face = { vertices: V3[]; color: string; normal: V3; center: V3 };
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, n: number): V3 => [a[0] * n, a[1] * n, a[2] * n];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v: V3): V3 => mul(v, 1 / (Math.hypot(...v) || 1));
const mix = (a: V3, b: V3, t: number): V3 => add(mul(a, 1 - t), mul(b, t));
const avg = (vs: V3[]): V3 => mul(vs.reduce(add, [0, 0, 0]), 1 / vs.length);
const light = unit([-0.4, 1, 0.6]);
const shades = new Map<string, string>();
function shade(hex: string, normal: V3) {
  const f =
    Math.round((0.67 + Math.max(0, dot(normal, light)) * 0.33) * 18) / 18;
  const key = hex + f,
    cached = shades.get(key);
  if (cached) return cached;
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((x) =>
    Math.round(clamp(x * f, 0, 255)),
  );
  const color = "rgb(" + c.join(",") + ")";
  shades.set(key, color);
  return color;
}
function face(out: Face[], vertices: V3[], color: string, centerOfSolid?: V3) {
  let normal = unit(
    cross(sub(vertices[1], vertices[0]), sub(vertices[2], vertices[0])),
  );
  const center = avg(vertices);
  if (centerOfSolid && dot(normal, sub(center, centerOfSolid)) < 0) {
    vertices = vertices.slice().reverse();
    normal = mul(normal, -1);
  }
  out.push({ vertices, normal, center, color: shade(color, normal) });
}
function box(
  out: Face[],
  lo: V3,
  hi: V3,
  color: string,
  transform: (v: V3) => V3 = (v) => v,
) {
  const vs: V3[] = [
    [lo[0], lo[1], lo[2]],
    [hi[0], lo[1], lo[2]],
    [hi[0], hi[1], lo[2]],
    [lo[0], hi[1], lo[2]],
    [lo[0], lo[1], hi[2]],
    [hi[0], lo[1], hi[2]],
    [hi[0], hi[1], hi[2]],
    [lo[0], hi[1], hi[2]],
  ].map((v) => transform(v as V3));
  const center = avg(vs);
  for (const ids of [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [3, 2, 6, 7],
    [0, 3, 7, 4],
    [1, 5, 6, 2],
  ])
    face(
      out,
      ids.map((i) => vs[i]),
      color,
      center,
    );
}
function bone(
  out: Face[],
  a: V3,
  b: V3,
  ra: number,
  rb: number,
  color: string,
  transform: (v: V3) => V3,
  sides = 6,
) {
  const d = unit(sub(b, a)),
    e = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
    f = cross(d, e);
  const rings = [a, b].map((p, j) =>
    Array.from({ length: sides }, (_, i) => {
      const t = (i / sides) * Math.PI * 2;
      return transform(
        add(p, mul(add(mul(e, Math.cos(t)), mul(f, Math.sin(t))), j ? rb : ra)),
      );
    }),
  );
  const center = transform(mix(a, b, 0.5));
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    face(
      out,
      [rings[0][i], rings[0][j], rings[1][j], rings[1][i]],
      color,
      center,
    );
  }
  face(out, rings[0], color, center);
  face(out, rings[1], color, center);
}
function torso(out: Face[], transform: (v: V3) => V3, color: string) {
  const a: V3[] = [
    [-0.23, 0.91, -0.15],
    [0.23, 0.91, -0.15],
    [0.23, 0.91, 0.15],
    [-0.23, 0.91, 0.15],
  ];
  const b: V3[] = [
    [-0.33, 1.45, -0.18],
    [0.33, 1.45, -0.18],
    [0.33, 1.45, 0.18],
    [-0.33, 1.45, 0.18],
  ];
  const v = [...a, ...b].map(transform),
    center = avg(v);
  for (const ids of [
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
    [4, 5, 6, 7],
    [0, 3, 2, 1],
  ])
    face(
      out,
      ids.map((i) => v[i]),
      color,
      center,
    );
}
function sphere(
  out: Face[],
  center: V3,
  rad: V3,
  color: string,
  transform: (v: V3) => V3,
  hair?: string,
  panels = false,
) {
  const rows = 6,
    cols = 8,
    worldCenter = transform(center);
  const vertices: Array<V3[]> = Array.from({ length: rows + 1 }, (_, r) => {
    const a = -Math.PI / 2 + (r * Math.PI) / rows;
    return Array.from({ length: cols }, (_, i) => {
      const t = (i * Math.PI * 2) / cols;
      return transform(
        add(center, [
          rad[0] * Math.cos(a) * Math.cos(t),
          rad[1] * Math.sin(a),
          rad[2] * Math.cos(a) * Math.sin(t),
        ]),
      );
    });
  });
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < cols; i++) {
      const j = (i + 1) % cols,
        vs = [
          vertices[r][i],
          vertices[r][j],
          vertices[r + 1][j],
          vertices[r + 1][i],
        ];
      if (r === 0) vs.splice(1, 1);
      if (r === rows - 1) vs.splice(3, 1);
      face(
        out,
        vs,
        panels && (r + i * 2) % 5 === 0
          ? "#353c3b"
          : hair && r >= rows - 2
            ? hair
            : color,
        worldCenter,
      );
    }
}

/** A real perspective 3D software renderer. Canvas is the rasterisation target,
 * but all geometry, lighting, depth and animation are computed in world space. */
export class SoftwareRenderer {
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private eye: V3 = [0, 28, 39];
  private forward: V3 = [0, 0, -1];
  private right: V3 = [1, 0, 0];
  private up: V3 = [0, 1, 0];
  private focal = 1;
  private cx = 0;
  private cy = 0;
  private cameraX = 0;
  private staticFaces: Face[] = [];
  private walks = new Array(10).fill(0) as number[];
  private smooth: Map<number, { x: number; z: number }> = new Map();
  constructor(
    private canvas: HTMLCanvasElement,
    private settings: Settings,
  ) {
    const c = canvas.getContext("2d", { alpha: false });
    if (!c) throw Error("Canvas rendering unavailable");
    this.ctx = c;
    document.body.dataset.renderer = "software3d";
    canvas.setAttribute("aria-label", "Perspective 3D football stadium");
    this.stadium();
    this.quality();
  }
  quality() {
    const w = Math.max(1, this.canvas.clientWidth),
      h = Math.max(1, this.canvas.clientHeight);
    const dpr =
      this.settings.quality === "low"
        ? 1
        : Math.min(devicePixelRatio || 1, 1.5);
    if (w === this.width && h === this.height && dpr === this.dpr) return;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }
  private project(v: V3): P2 | null {
    const p = sub(v, this.eye),
      z = dot(p, this.forward);
    if (z < 0.5) return null;
    return [
      this.cx + (dot(p, this.right) * this.focal) / z,
      this.cy - (dot(p, this.up) * this.focal) / z,
      z,
    ];
  }
  private polygon(vs: V3[], fill: string) {
    const p = vs.map((v) => this.project(v));
    if (p.some((v) => !v)) return;
    const c = this.ctx;
    c.beginPath();
    c.moveTo(p[0]![0], p[0]![1]);
    for (let i = 1; i < p.length; i++) c.lineTo(p[i]![0], p[i]![1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  private line(vs: V3[], color: string, width = 1, closed = false) {
    const ps = vs.map((v) => this.project(v));
    if (ps.some((p) => !p)) return;
    const c = this.ctx;
    c.beginPath();
    c.moveTo(ps[0]![0], ps[0]![1]);
    for (let i = 1; i < ps.length; i++) c.lineTo(ps[i]![0], ps[i]![1]);
    if (closed) c.closePath();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = "round";
    c.lineCap = "round";
    c.stroke();
  }
  private ring(x: number, z: number, r: number, y = 0.035, n = 36) {
    return Array.from({ length: n }, (_, i): V3 => [
      x + Math.cos((i / n) * Math.PI * 2) * r,
      y,
      z + Math.sin((i / n) * Math.PI * 2) * r,
    ]);
  }
  private groundRect(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    color: string,
  ) {
    this.polygon(
      [
        [x1, 0, z1],
        [x2, 0, z1],
        [x2, 0, z2],
        [x1, 0, z2],
      ],
      color,
    );
  }
  private drawFaces(faces: Face[]) {
    const visible = faces
      .filter((f) => dot(f.normal, sub(this.eye, f.center)) > 0.001)
      .map((f) => ({ f, depth: dot(sub(f.center, this.eye), this.forward) }));
    visible.sort((a, b) => b.depth - a.depth);
    for (const { f } of visible) this.polygon(f.vertices, f.color);
  }
  private stadium() {
    const f = this.staticFaces;
    // Far grandstand: stepped concrete, seat rows, fascia, roof and supports.
    for (let i = 0; i < 5; i++) {
      const z = -20 - i * 1.35,
        y = i * 0.58;
      box(f, [-32, 0, z - 0.72], [32, y + 0.55, z + 0.67], "#495654");
      for (let j = 0; j < 27; j++) {
        const x = -29 + j * 2.22;
        box(
          f,
          [x, y + 0.56, z - 0.5],
          [x + 1.82, y + 0.8, z + 0.25],
          (j + i) % 6 === 0 ? "#8b9b90" : j % 4 === 0 ? "#447965" : "#243c39",
        );
      }
    }
    box(f, [-33, 4.05, -28.1], [33, 4.35, -19.3], "#223f39");
    box(f, [-33, 3.76, -19.55], [33, 4.1, -19.15], "#678377");
    for (let i = 0; i < 7; i++)
      box(
        f,
        [-30 + i * 10, 0, -27.4],
        [-29.82 + i * 10, 4.2, -27.2],
        "#829187",
      );
    // Low surrounding arena walls and segmented pitch-side advertising.
    for (const sign of [-1, 1]) {
      box(
        f,
        [sign < 0 ? -32 : 31, 0, -19.4],
        [sign < 0 ? -31 : 32, 1.7, 19.4],
        "#3d5350",
      );
      for (let j = 0; j < 13; j++) {
        const x = -30 + j * 4.7,
          z = sign * 18.9;
        box(
          f,
          [x, 0, z - 0.1],
          [x + 4.4, 0.63, z + 0.12],
          j % 4 === 0 ? "#9fd638" : "#283f39",
        );
      }
      for (const z of [-24, 22]) {
        const x = sign * 31;
        box(f, [x - 0.13, 0, z - 0.13], [x + 0.13, 8.6, z + 0.13], "#71847b");
        box(f, [x - 1.05, 8.3, z - 0.2], [x + 1.05, 8.8, z + 0.25], "#e7ebd6");
      }
    }
  }
  private pitch() {
    this.groundRect(-34, -29, 34, 23, "#3c4b42");
    this.groundRect(-30, -19.5, 30, 19.5, "#295a37");
    for (let i = 0; i < 12; i++) {
      const x = -HALF_X + i * ((HALF_X * 2) / 12);
      this.groundRect(
        x,
        -HALF_Z,
        x + (HALF_X * 2) / 12,
        HALF_Z,
        i % 2 ? "#448943" : "#3b7b3b",
      );
    }
    const marking = "#f0f3de",
      y = 0.045;
    this.line(
      [
        [-HALF_X, y, -HALF_Z],
        [HALF_X, y, -HALF_Z],
        [HALF_X, y, HALF_Z],
        [-HALF_X, y, HALF_Z],
      ],
      marking,
      1.7,
      true,
    );
    this.line(
      [
        [0, y, -HALF_Z],
        [0, y, HALF_Z],
      ],
      marking,
      1.6,
    );
    this.line(this.ring(0, 0, 4.5), marking, 1.7, true);
    this.polygon(this.ring(0, 0, 0.13), marking);
    for (const d of [-1, 1]) {
      const gx = HALF_X * d;
      for (const [depth, width] of [
        [7.8, 9],
        [2.8, 5.2],
      ]) {
        const x = gx - depth * d;
        this.line(
          [
            [gx, y, -width],
            [x, y, -width],
            [x, y, width],
            [gx, y, width],
          ],
          marking,
          1.5,
        );
      }
      this.polygon(this.ring(gx - d * 6, 0, 0.12), marking);
    }
  }
  private goal(net: boolean) {
    for (const sign of [-1, 1]) {
      const x = HALF_X * sign,
        back = x + sign * 2.2;
      if (net) {
        this.polygon(
          [
            [x, GOAL_H, -GOAL_HALF],
            [back, GOAL_H, -GOAL_HALF],
            [back, 0, -GOAL_HALF],
            [x, 0, -GOAL_HALF],
          ],
          "rgba(218,234,220,.09)",
        );
        for (let z = -GOAL_HALF; z <= GOAL_HALF + 0.02; z += 0.5) {
          this.line(
            [
              [x, GOAL_H, z],
              [back, GOAL_H, z],
              [back, 0, z],
            ],
            "rgba(221,237,223,.54)",
            0.72,
          );
        }
        for (let y = 0; y <= GOAL_H + 0.02; y += 0.35) {
          this.line(
            [
              [x, y, -GOAL_HALF],
              [back, y, -GOAL_HALF],
              [back, y, GOAL_HALF],
              [x, y, GOAL_HALF],
            ],
            "rgba(221,237,223,.45)",
            0.72,
          );
        }
        for (const z of [-GOAL_HALF, GOAL_HALF])
          for (let i = 1; i < 5; i++) {
            const nx = x + ((back - x) * i) / 5;
            this.line(
              [
                [nx, 0, z],
                [nx, GOAL_H, z],
              ],
              "rgba(221,237,223,.48)",
              0.7,
            );
          }
      } else {
        this.line(
          [
            [x, 0, -GOAL_HALF],
            [x, GOAL_H, -GOAL_HALF],
            [x, GOAL_H, GOAL_HALF],
            [x, 0, GOAL_HALF],
          ],
          "#f5f8ee",
          2.7,
        );
        for (const z of [-GOAL_HALF, GOAL_HALF]) {
          this.line(
            [
              [x, 0, z],
              [back, 0, z],
              [back, GOAL_H, z],
              [x, GOAL_H, z],
            ],
            "#becdc4",
            1.25,
          );
        }
      }
    }
  }
  private player(
    out: Face[],
    s: State,
    p: Player,
    dt: number,
    menu: boolean,
    team: Team,
  ) {
    const kit = teams[s.config.kits[p.team]];
    const skin = ["#b67852", "#e1b78f", "#8d5137", "#c29167", "#eac6a3"][
      p.id % 5
    ];
    const speed = Math.hypot(p.vx, p.vz),
      was = this.smooth.get(p.id) || { x: p.x, z: p.z };
    const a = 1 - Math.exp(-dt * 22),
      snap = Math.hypot(p.x - was.x, p.z - was.z) > 5;
    const pos = {
      x: snap ? p.x : was.x + (p.x - was.x) * a,
      z: snap ? p.z : was.z + (p.z - was.z) * a,
    };
    this.smooth.set(p.id, pos);
    if (speed > 0.1) this.walks[p.id] += dt * (2.3 + speed * 1.55);
    const sin = Math.sin(p.angle),
      cos = Math.cos(p.angle);
    const xf = (v: V3): V3 => [
      pos.x + v[0] * cos + v[2] * sin,
      v[1],
      pos.z - v[0] * sin + v[2] * cos,
    ];
    this.polygon(
      this.ring(pos.x + 0.2, pos.z - 0.14, 0.53, 0.025),
      "rgba(9,28,16,.25)",
    );
    if (!menu && s.selected[team] === p.id)
      this.line(this.ring(pos.x, pos.z, 0.72, 0.055), "#d4ff6f", 2.7, true);
    torso(out, xf, kit.color);
    box(out, [-0.26, 0.71, -0.17], [0.26, 0.98, 0.17], kit.trim, xf);
    bone(out, [0, 1.44, 0], [0, 1.58, 0], 0.105, 0.11, skin, xf, 7);
    sphere(
      out,
      [0, 1.7, 0.025],
      [0.163, 0.207, 0.16],
      skin,
      xf,
      ["#3b2923", "#624731", "#302c28", "#3b2b23", "#8a6444"][p.id % 5],
    );
    const stride = clamp(speed * 0.073, 0, 0.45);
    for (const [i, d] of [-1, 1].entries()) {
      const cycle = Math.sin(this.walks[p.id] + i * Math.PI);
      const kick =
        p.actionTime > 0 &&
        i === 0 &&
        (p.action === "shoot" || p.action === "pass");
      const swing = kick ? 0.56 : cycle * stride;
      const hip: V3 = [d * 0.135, 0.8, 0],
        knee: V3 = [d * 0.14, 0.44 - (kick ? 0.06 : 0), swing * 0.6],
        ankle: V3 = [
          d * 0.145,
          0.13 + Math.max(0, -cycle * stride) * 0.3,
          swing,
        ];
      bone(out, hip, knee, 0.115, 0.085, skin, xf);
      bone(out, knee, ankle, 0.087, 0.075, "#e9e9df", xf);
      box(
        out,
        [ankle[0] - 0.105, ankle[1] - 0.09, ankle[2] - 0.11],
        [ankle[0] + 0.105, ankle[1] + 0.01, ankle[2] + 0.23],
        "#1b2722",
        xf,
      );
      const shoulder: V3 = [d * 0.29, 1.4, 0],
        elbow: V3 = [d * 0.43, 1.14, -swing * 0.31],
        hand: V3 = [d * 0.4, 0.94, -swing * 0.58 + 0.03];
      bone(out, shoulder, elbow, 0.115, 0.076, kit.color, xf);
      bone(out, elbow, hand, 0.074, 0.061, skin, xf);
    }
  }
  render(s: State, team: Team, dt: number, menu = false) {
    this.quality();
    const c = this.ctx,
      w = this.width,
      h = this.height;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#385b65");
    sky.addColorStop(0.43, "#2b494a");
    sky.addColorStop(1, "#172921");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const wide = this.settings.camera === "wide",
      close = this.settings.camera === "close";
    const follow = menu ? 0 : clamp(s.ball.x * 0.86, -23, 23);
    this.cameraX +=
      (follow - this.cameraX) *
      (1 - Math.exp(-dt * (this.settings.motion ? 3 : 10)));
    const zoom = clamp(this.settings.zoom, 0.8, 1.2);
    this.eye = [
      this.cameraX - 1.5,
      ((wide || menu ? 33 : close ? 14 : 19) * this.settings.cameraHeight) /
        zoom,
      (wide || menu ? 45 : close ? 24 : 32) / zoom,
    ];
    const target: V3 = [
      this.cameraX,
      0,
      menu ? 0 : clamp(s.ball.z * 0.4, -5.5, 5.5),
    ];
    this.forward = unit(sub(target, this.eye));
    this.right = unit(cross(this.forward, [0, 1, 0]));
    this.up = cross(this.right, this.forward);
    this.focal = Math.min(h * 1.12, w * 0.85);
    this.cx = w / 2;
    this.cy = h * 0.48;
    this.pitch();
    this.drawFaces(this.staticFaces);
    this.goal(true);
    const faces: Face[] = [];
    for (const p of s.players) this.player(faces, s, p, dt, menu, team);
    this.polygon(
      this.ring(s.ball.x + 0.12, s.ball.z - 0.08, 0.26, 0.045),
      "rgba(8,22,13,.38)",
    );
    sphere(
      faces,
      [s.ball.x, Math.max(BALL_R, s.ball.y), s.ball.z],
      [BALL_R, BALL_R, BALL_R],
      "#f6f5ed",
      (v) => v,
      undefined,
      true,
    );
    this.drawFaces(faces);
    this.goal(false);
  }
}
