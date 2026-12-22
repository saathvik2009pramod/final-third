import { spawn } from "node:child_process";
const jobs = ["dev:server", "dev:client"].map((script) =>
  spawn("npm", ["run", script], {
    stdio: "inherit",
    shell: process.platform === "win32",
  }),
);
for (const job of jobs)
  job.on("exit", (code) => {
    if (code) {
      for (const other of jobs) other.kill();
      process.exitCode = code;
    }
  });
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    for (const job of jobs) job.kill(signal);
  });
