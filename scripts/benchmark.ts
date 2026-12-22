import { Match } from "../packages/simulation/src/index.ts";
import { idle } from "../packages/shared/src/index.ts";
const rooms = Array.from({ length: 50 }, () => new Match({ duration: 360 }));
const times: number[] = [];
const start = performance.now();
let bytes = 0;
for (let t = 0; t < 900; t++) {
  const tick = performance.now();
  for (const m of rooms) {
    m.step([idle(t + 1), null]);
    if (t % 2 === 0)
      bytes += Buffer.byteLength(
        JSON.stringify({ type: "snapshot", state: m.state }),
      );
  }
  times.push(performance.now() - tick);
}
times.sort((a, b) => a - b);
const elapsed = performance.now() - start;
console.log(
  JSON.stringify(
    {
      rooms: rooms.length,
      ticks: 900,
      elapsedMs: Math.round(elapsed),
      meanTickMs: elapsed / 900,
      p95TickMs: times[Math.floor(times.length * 0.95)],
      maxTickMs: times.at(-1),
      meanSnapshotBytes: Math.round(bytes / (450 * rooms.length)),
      node: process.version,
    },
    null,
    2,
  ),
);
