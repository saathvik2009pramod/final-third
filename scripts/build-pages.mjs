// GitHub Pages serves pre-built static files; this works whether publishing main / or /docs.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
const result = spawnSync("npm", ["run", "build:client"], {
  stdio: "inherit",
  env: { ...process.env, VITE_OFFLINE_PREVIEW: "true" },
  shell: process.platform === "win32",
});
if (result.status !== 0) process.exit(result.status ?? 1);
rmSync("docs/play", { recursive: true, force: true });
mkdirSync("docs/play", { recursive: true });
cpSync("dist/client", "docs/play", { recursive: true });
const html = readFileSync("docs/play/index.html", "utf8");
writeFileSync(
  "index.html",
  html.replaceAll("./assets/", "./docs/play/assets/"),
);
writeFileSync(
  "docs/index.html",
  html.replaceAll("./assets/", "./play/assets/"),
);
writeFileSync(".nojekyll", "");
writeFileSync("docs/.nojekyll", "");
