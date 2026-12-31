// A pane of tinted glass, like macOS's own menu bar panels. It imports nothing, so Node can test it and any mod can hold a copy.
//
// The glass is the popover's color with some of the text's in it, dense enough to read on without a blur, which a mod can't have.
// What lies on it is the text's color, thinner or denser, so it takes on what is below.
export const RADIUS = 16;

const parts = (hex) => (/^#[0-9a-f]{6}/i.test(hex) ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : null);
const hexOf = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const thin = (hex, by) => (parts(hex) ? `${hex.slice(0, 7)}${Math.round(by * 255).toString(16).padStart(2, "0")}` : hex);
export function mixed(a, b, by) {
  const [from, to] = [parts(a), parts(b)];
  return from && to ? hexOf(from.map((v, i) => v + (to[i] - v) * by)) : a;
}

// A theme's colors on glass.
export function glassOf(t, light) {
  const ink = t.foreground;
  // On dark the glass is lighter than the popover was, so the colors on it are too.
  const lit = light ? {} : Object.fromEntries(["blocked", "accent", "ansi1", "ansi2", "ansi4", "ansi5", "ansi6"].filter((name) => t[name]).map((name) => [name, mixed(t[name], ink, 0.25)]));
  return {
    ...t, ...lit, popover: thin(mixed(t.popover, ink, light ? 0.03 : 0.13), 0.97), border: thin(ink, light ? 0.12 : 0.14), hover: thin(ink, light ? 0.07 : 0.09), input: thin(ink, light ? 0.14 : 0.17),
    muted: thin(ink, 0.68), dim: thin(ink, 0.5),
    // Light falls on it from above: on the edge at the top, less at the bottom, and a little on the upper part of the face.
    edge: light ? ["#ffffffff", "#ffffff66"] : ["#ffffff73", "#ffffff38"], sheen: light ? "#ffffff12" : "#ffffff02",
  };
}

// Makes a box a pane: `el` is the box, still empty, `div` is gpui-kit's, and `t` comes from glassOf. The light is made of plain boxes
// and not of painted paths, which would need the pane's size and so a second draw. The sheen is a pile of sheets, each a little longer
// than the one on it, and an edge on one side only runs out along the corners.
const SHEETS = 8;
export function paneOf(el, div, t) {
  const layer = () => div().absolute().top(0).left(0).right(0).rounded_t(RADIUS - 1);
  return el.relative().rounded(RADIUS).border(1).border_color(t.border).bg(t.popover).shadow_2xl().text_color(t.foreground)
    .children(Array.from({ length: SHEETS }, (_, i) => layer().h(`${50 * (i + 1) / SHEETS}%`).bg(t.sheen)))
    .child(layer().bottom(0).rounded(RADIUS - 1).border_t(1).border_color(t.edge[0]))
    .child(layer().bottom(0).rounded(RADIUS - 1).border_b(1).border_color(t.edge[1]));
}
