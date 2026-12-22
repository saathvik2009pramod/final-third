export type Settings = {
  quality: "low" | "medium" | "high";
  volume: number;
  muted: boolean;
  camera: "broadcast" | "wide" | "close";
  motion: boolean;
  zoom: number;
  cameraHeight: number;
  autoSwitch: boolean;
  scale: number;
  keys: Record<string, string>;
};
const defaults: Settings = {
  quality: "medium",
  volume: 0.45,
  muted: false,
  camera: "broadcast",
  motion: true,
  zoom: 1,
  cameraHeight: 1,
  autoSwitch: true,
  scale: 1,
  keys: {
    up: "KeyW",
    down: "KeyS",
    left: "KeyA",
    right: "KeyD",
    sprint: "ShiftLeft",
    pass: "KeyJ",
    shoot: "KeyK",
    cross: "KeyL",
    through: "KeyI",
    switch: "Space",
    jockey: "KeyQ",
  },
};
export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem("ft-settings") || "{}");
    return { ...defaults, ...s, keys: { ...defaults.keys, ...s.keys } };
  } catch {
    return structuredClone(defaults);
  }
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem("ft-settings", JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}
