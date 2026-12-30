// Loads the mod in Herdr's checker, then draws every state there, dark and light. The checker alone sees only the first frame.
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, cpSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stage } from "./stage.js";

const check = (folder, what) => new Promise((done) => execFile("herdr-app", ["check", folder], (error, stdout, stderr) => {
  if (error) { console.error(`${what}: ${(stderr || stdout || error.message).trim()}`); process.exitCode = 1; } else console.log(`${what}: ok`);
  done();
}));
const temp = mkdtempSync(join(tmpdir(), "herdr-token-speed-"));
try {
  writeFileSync(join(temp, "package.json"), '{ "type": "module" }');
  cpSync(join(import.meta.dirname, "states.js"), join(temp, "states.js"));
  cpSync(resolve(import.meta.dirname, "../mods/token-speed/lib.js"), join(temp, "lib.js"));
  const { states } = await import(pathToFileURL(join(temp, "states.js"))), names = Object.keys(states);
  await check(resolve(import.meta.dirname, "../mods/token-speed"), "token-speed");
  // A few states to a run: Herdr stops a frame that takes long. One run at a time, to go easy on the computer.
  for (const theme of ["dark", "light"]) for (let i = 0; i < names.length; i += 4) {
    const some = names.slice(i, i + 4), to = join(temp, `${theme}-${i}`);
    stage(to, some, { light: theme === "light" });
    await check(to, `${theme}: ${some.join(", ")}`);
  }
} finally { rmSync(temp, { recursive: true, force: true }); }
