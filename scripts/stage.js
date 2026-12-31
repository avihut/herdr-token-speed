// Makes a copy of the mod that draws given states with made-up data, without reading any agent. The card is drawn above its item,
// since an open one would cover the others.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function stage(to, names, { light = false, icons } = {}) {
  const mod = join(import.meta.dirname, "../mods/token-speed");
  mkdirSync(to, { recursive: true });
  for (const f of ["mod.json", "lib.js", "probe.js", "glass.js", "pointer.js", "gauge.svg"]) cpSync(join(mod, f), join(to, f));
  cpSync(join(import.meta.dirname, "states.js"), join(to, "states.js"));
  writeFileSync(join(to, "item.js"), readFileSync(join(mod, "item.js"), "utf8").replace('from "herdr"', 'from "./host.js"'));
  writeFileSync(join(to, "host.js"), `import { theme as real, settings as real2 } from "herdr";
const LIGHT = { chrome: "#f4f4f5", popover: "#ffffff", border: "#dcdce0", dim: "#8b8b94", muted: "#62626b", foreground: "#1c1c21", hover: "#e6e6ea", input: "#d5d5db", blocked: "#c93a3a", working: "#a86a00", accent: "#2563c9" };
export const theme = () => (${light} ? LIGHT : real());
export const settings = () => ({ ...real2(), dark: ${!light} }), run = () => null, agents = () => [], terminals = () => [], window = () => ({ visible: false }), exec = () => new Promise(() => {});`);
  writeFileSync(join(to, "main.js"), `import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { TokenSpeed } from "./item.js";
import { theme } from "./host.js";
import { states } from "./states.js";
export default class States extends View {
  init(_props, cx) { this.all = ${JSON.stringify(names)}.map((name) => Object.assign(new TokenSpeed(cx, ${JSON.stringify(icons ? { icons } : {})}), states[name], { name })); }
  render() {
    const t = theme();
    return h_flex().size_full().bg(t.chrome).text_color(t.foreground).items_start().flex_wrap().gap(14).p(14).children(this.all.map((s) => {
      const open = s.open, card = open ? s.card(t) : null;
      s.open = false;
      const item = s.item();
      s.open = open;
      return v_flex().id(s.name).gap(4).items_end().w(440).when(Boolean(card), (el) => el.child(card)).child(item);
    }));
  }
}`);
}
