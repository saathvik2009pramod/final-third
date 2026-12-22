import {
  HALF_X,
  HALF_Z,
  GOAL_HALF,
  teams,
  type State,
  type Team,
} from "../../../packages/shared/src/index.ts";
import type { Settings } from "./settings.ts";

/** Canvas compatibility renderer; the rules/physics remain the shared simulation. */
export class CompatibilityRenderer {
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  constructor(
    private canvas: HTMLCanvasElement,
    private settings: Settings,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw Error("Canvas unavailable");
    this.ctx = ctx;
    canvas.setAttribute("aria-label", "Top-down football pitch");
    document.body.dataset.renderer = "2d";
    this.quality();
  }
  quality() {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const dpr =
      this.settings.quality === "low" ? 1 : Math.min(devicePixelRatio || 1, 2);
    if (w === this.width && h === this.height && dpr === this.dpr) return;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }
  render(s: State, team: Team, _dt: number, menu = false) {
    this.quality();
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.width,
      h = this.height;
    c.fillStyle = "#101e19";
    c.fillRect(0, 0, w, h);
    const scale = Math.min(w / 61, h / 43);
    const ox = w / 2,
      oy = h / 2;
    const x = (v: number) => ox + scale * v;
    const y = (v: number) => oy + scale * v;
    const rect = (
      a: number,
      b: number,
      cw: number,
      ch: number,
      fill: string,
    ) => {
      c.fillStyle = fill;
      c.fillRect(x(a), y(b), cw * scale, ch * scale);
    };
    rect(-29, -20, 58, 40, "#234d33");
    for (let i = 0; i < 10; i++)
      rect(
        -HALF_X + i * 5.2,
        -HALF_Z,
        5.2,
        HALF_Z * 2,
        i % 2 ? "#388547" : "#347c41",
      );
    c.strokeStyle = "#e5edda";
    c.lineWidth = Math.max(1, scale * 0.1);
    const outline = (a: number, b: number, cw: number, ch: number) =>
      c.strokeRect(x(a), y(b), cw * scale, ch * scale);
    outline(-HALF_X, -HALF_Z, HALF_X * 2, HALF_Z * 2);
    c.beginPath();
    c.moveTo(x(0), y(-HALF_Z));
    c.lineTo(x(0), y(HALF_Z));
    c.stroke();
    c.beginPath();
    c.arc(x(0), y(0), 4.7 * scale, 0, Math.PI * 2);
    c.stroke();
    for (const sign of [-1, 1]) {
      const goalX = sign === -1 ? -HALF_X - 1.9 : HALF_X;
      outline(goalX, -GOAL_HALF, 1.9, GOAL_HALF * 2);
      const box = sign === -1 ? -HALF_X : HALF_X - 8;
      outline(box, -9, 8, 18);
      const small = sign === -1 ? -HALF_X : HALF_X - 3.2;
      outline(small, -5.4, 3.2, 10.8);
    }
    for (const p of s.players) {
      const kit = teams[s.config.kits[p.team]];
      const px = x(p.x),
        py = y(p.z),
        r = scale * 0.64;
      if (!menu && p.team === team && s.selected[team] === p.id) {
        c.beginPath();
        c.arc(px, py, r + 5, 0, Math.PI * 2);
        c.strokeStyle = "#fbff9b";
        c.lineWidth = 2.4;
        c.stroke();
      }
      c.fillStyle = "#183422";
      c.beginPath();
      c.ellipse(px + 2, py + 4, r, r * 0.75, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = kit.color;
      c.beginPath();
      c.arc(px, py, r, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = kit.trim;
      c.lineWidth = Math.max(1, scale * 0.15);
      c.stroke();
      c.fillStyle = "#19251e";
      c.font = "bold " + Math.max(9, scale * 0.64) + "px system-ui";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(p.role === "GK" ? "G" : String((p.id % 5) + 1), px, py + 0.5);
    }
    const bx = x(s.ball.x),
      by = y(s.ball.z);
    c.fillStyle = "#122c1b";
    c.beginPath();
    c.arc(bx + 2, by + 2, scale * 0.34, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fffdee";
    c.beginPath();
    c.arc(
      bx,
      by - Math.max(0, s.ball.y - 0.22) * scale * 0.3,
      Math.max(3, scale * 0.29),
      0,
      Math.PI * 2,
    );
    c.fill();
    c.strokeStyle = "#24362b";
    c.lineWidth = 1;
    c.stroke();
  }
}
