import { idle, norm, type Input } from "../../../packages/shared/src/index.ts";
import type { Settings } from "./settings.ts";
export class Controls {
  keys = new Set<string>();
  seq = 0;
  enabled = false;
  constructor(
    public settings: Settings,
    private onEscape: () => void,
  ) {
    window.addEventListener("keydown", (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLButtonElement && !this.enabled)
      )
        return;
      if (
        this.enabled &&
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          e.code,
        )
      )
        e.preventDefault();
      if (e.code === "Escape" && !e.repeat) {
        this.onEscape();
        return;
      }
      if (this.enabled && !e.ctrlKey && !e.metaKey) this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());
    document.addEventListener("visibilitychange", () => this.keys.clear());
  }
  clear() {
    this.keys.clear();
  }
  read(): Input {
    const i = idle(++this.seq);
    if (!this.enabled) return i;
    const k = (name: string, ...other: string[]) =>
      this.keys.has(this.settings.keys[name]) ||
      other.some((v) => this.keys.has(v));
    let x = Number(k("right", "ArrowRight")) - Number(k("left", "ArrowLeft")),
      z = Number(k("down", "ArrowDown")) - Number(k("up", "ArrowUp"));
    for (const a of [
      "shoot",
      "pass",
      "cross",
      "through",
      "switch",
      "sprint",
      "jockey",
    ] as const)
      i[a] = k(a, ...(a === "sprint" ? ["ShiftRight"] : []));
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    if (pad) {
      x += Math.abs(pad.axes[0] || 0) > 0.15 ? pad.axes[0] : 0;
      z += Math.abs(pad.axes[1] || 0) > 0.15 ? pad.axes[1] : 0;
      i.pass ||= !!pad.buttons[0]?.pressed;
      i.shoot ||= !!pad.buttons[1]?.pressed;
      i.cross ||= !!pad.buttons[2]?.pressed;
      i.through ||= !!pad.buttons[3]?.pressed;
      i.sprint ||= !!pad.buttons[7]?.pressed;
      i.switch ||= !!pad.buttons[4]?.pressed;
      i.jockey ||= !!pad.buttons[6]?.pressed;
    }
    [i.x, i.z] = norm(x, z);
    return i;
  }
}
