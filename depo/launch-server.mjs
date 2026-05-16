import { spawn } from "node:child_process";
import { openSync } from "node:fs";
import { resolve } from "node:path";

const out = openSync("server.out.log", "a");
const err = openSync("server.err.log", "a");
const child = spawn(process.execPath, ["server.mjs"], {
  cwd: resolve("."),
  detached: true,
  stdio: ["ignore", out, err],
  windowsHide: true,
});

child.unref();
console.log(child.pid);
