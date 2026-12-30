// Puts the item at the right end of a personal layout's status bar, or in a bar of its own at the bottom if it has none.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { placeOf } from "../mods/token-speed/lib.js";

export function place(root) {
  if (placeOf(root)) return "it's there already";
  const find = (test, n = root, parent = null) => (test(n) ? { n, parent } : (n.children ?? []).map((c) => find(test, c, n)).find(Boolean));
  const item = { id: "token-speed", type: "block", content: { mod: "token-speed" } };
  const status = find((n) => n.id === "status" && n.type === "block" && n.size?.px !== undefined);
  if (status?.parent?.type === "column") {
    const { size, ...block } = status.n, at = status.parent.children;
    at[at.indexOf(status.n)] = { id: "status-row", type: "row", resizable: false, size, children: [{ ...block, size: { weight: 1 } }, { ...item, size: { px: 120 } }] };
    return null;
  }
  const work = find((n) => n.id === "work" && n.type === "column")?.n;
  if (!work?.children) throw new Error('it has no "status" block and no "work" column. Add the block by hand.');
  work.children.push({ ...item, size: { px: 28 } });
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const name = process.argv[2];
  if (!name || !/^[\w-]+$/.test(name)) { console.error("Say which layout: mise run place <layout>"); process.exit(1); }
  const file = join(process.env.HERDR_APP_HOME ?? join(homedir(), ".config/herdr-app"), "layouts", `${name}.json`);
  try {
    const text = readFileSync(file, "utf8"), root = JSON.parse(text), already = place(root);
    if (already) console.log(`${name}: ${already}`);
    else {
      copyFileSync(file, `${file}.before-token-speed`);
      writeFileSync(file, JSON.stringify(root, null, 2) + "\n");
      console.log(`${name}: done. The layout as it was is in ${file}.before-token-speed`);
    }
  } catch (e) { console.error(`${name}: ${e.message}`); process.exit(1); }
}
