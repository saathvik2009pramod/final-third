import { createGameServer } from "./server.ts";
const port = Number(process.env.PORT || 2567),
  host = process.env.HOST || "0.0.0.0";
const app = createGameServer({
  origins: process.env.ALLOWED_ORIGINS?.split(",").map((s) => s.trim()),
  maxRooms: Number(process.env.MAX_ROOMS || 100),
});
app.server.listen(port, host, () =>
  console.log(JSON.stringify({ event: "listening", port, host })),
);
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, async () => {
    await app.close();
    process.exit(0);
  });
