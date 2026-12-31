// How fast your agents are writing, as an item for a bar: a gauge and "190 tok/s". Its card has a row per agent with its speed and
// the last minute, and a click on a row goes to that agent. Claude Code's speed is live, from the counter on each agent's screen; Codex and OpenCode show the average of
// their last finished reply.
//
// A bar of your own can hold it: `this.speed = new TokenSpeed(cx)` in init, and `this.speed.item()` in render.
import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex, Popup } from "gpui-base";
import { agents, exec, run, settings, terminals, theme, window } from "herdr";
import { AVERAGED, EVERY, LIVE, barsOf, codexAverage, look, newTrack, opencodeAverage, probeOf, rest, say, viewOf } from "./lib.js";
import { CODEX, OPENCODE, SCREENS } from "./probe.js";
import { glassOf, paneOf } from "./glass.js";
import { pointerGone, pointerMoved, within } from "./pointer.js";

const WIDTH = 440, LOOK = "token-speed.look", AVERAGE_EVERY = 10000, LEAST_SCALE = 50;
// The logos Herdr has among its program icons. One of a single color takes the color given, as an image it has a faint square
// around it on light; the others keep their own colors.
const PICTURES = new Set(["codex", "antigravity"]);
const INK = { claude: "#d97757" };

export class TokenSpeed {
  // `icons`: where this copy's own icon is, from Herdr's config folder.
  constructor(cx, { icons = "mods/token-speed" } = {}) {
    this.icons = icons;
    this.view = null; // null until the first reading
    this.tracks = new Map(); // Claude Code agents, by address
    this.averages = new Map(); // the others
    this.total = []; // points of the total's graph
    this.open = false; // the card shows
    this.pinned = false; // a click (or the palette) keeps it until the next one
    this.boxes = {};
    this.look = localStorage.getItem(LOOK) === "graph" ? "graph" : "number";
    this.tick(cx);
    cx.timer.every(EVERY, (cx) => this.tick(cx));
  }

  tick(cx) {
    if (this.busy || window()?.visible === false) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try { await this.read(); } finally { this.busy = false; }
      cx.notify();
    });
  }

  async read() {
    const list = agents(), facts = new Map(terminals().map((x) => [x.address, x]));
    const live = list.filter((a) => a.app === LIVE);
    for (const address of this.tracks.keys()) if (!live.some((a) => a.address === address)) this.tracks.delete(address);
    for (const a of live) if (!this.tracks.has(a.address)) this.tracks.set(a.address, newTrack());
    // Only a working agent writes, so only its screen is read.
    const working = live.filter((a) => a.status === "working");
    let readings = new Map();
    if (working.length) {
      try {
        const r = await exec("sh", ["-c", SCREENS, "sh", ...working.map((a) => a.address)], { timeout: 8000 });
        readings = probeOf(r.stdout);
      } catch {}
    }
    const now = Date.now();
    for (const a of live) {
      const track = this.tracks.get(a.address);
      if (a.status === "working") look(track, readings.get(a.address) ?? null, now);
      else rest(track, now, a.status === "blocked" ? "blocked" : "quiet");
    }
    await this.readAverages(list, facts, now);
    const models = Object.fromEntries(list.map((a) => [a.address, facts.get(a.address)?.labels?.["meta.model"] ?? null]));
    this.view = viewOf({ agents: list, models, tracks: this.tracks, averages: this.averages, now });
    this.total.push({ t: now, v: this.view.kind === "speed" ? this.view.total : this.view.kind === "idle" ? 0 : null });
    while (this.total.length && this.total[0].t < now - 70000) this.total.shift();
    this.view.bars = barsOf(this.total, now);
  }

  // Once in a while, the last finished reply of each agent that has nothing live, from its own records in its folder.
  async readAverages(list, facts, now) {
    if (now - (this.averaged ?? 0) < AVERAGE_EVERY) return;
    this.averaged = now;
    const next = new Map();
    await Promise.all(list.filter((a) => AVERAGED[a.app] && !a.address.includes("/")).map(async (a) => {
      const cwd = facts.get(a.address)?.cwd;
      if (!cwd) return;
      try {
        const r = await exec("sh", ["-c", a.app === "codex" ? CODEX : OPENCODE, "sh", cwd], { timeout: 8000 });
        const found = (a.app === "codex" ? codexAverage : opencodeAverage)(r.stdout);
        if (found) next.set(a.address, found);
      } catch {}
    }));
    this.averages = next;
  }

  pin(on, cx) {
    this.watch?.cancel();
    this.watch = null;
    this.pinned = this.open = on;
    this.boxes.card = null;
    cx.notify();
  }

  // To the agent's pane, in whichever space and tab it is. The card would cover it, so it closes.
  go(address, cx) {
    this.pin(false, cx);
    run("pane.focus", { terminal: address });
  }

  // How the item looks in the bar: the "number" alone or with a "graph" of the last minute. It's remembered.
  wear(how, cx) {
    this.look = how;
    localStorage.setItem(LOOK, how);
    cx.notify();
  }

  flip(cx) { this.wear(this.look === "graph" ? "number" : "graph", cx); }

  // Resting on the item opens the card, and leaving both for a moment closes it: time enough to cross the gap. A pinned card stays.
  over(part, e, cx) {
    pointerMoved(e.position);
    this.boxes[part] = e.bounds;
    if (this.watch) return;
    let on = 0, away = 0;
    this.watch = cx.timer.every(40, (cx) => {
      if (!pointerGone([this.boxes.item, this.open && this.boxes.card])) {
        away = 0;
        if (++on >= 3 && !this.open) { this.open = true; cx.notify(); }
      } else if (++away >= (this.open ? 7 : 2)) this.pin(this.pinned, cx);
    });
  }

  item() {
    const t = theme(), view = this.view;
    const item = h_flex().id("token-speed").h(20).px(8).gap(6).rounded(5).items_center().flex_none().text_size(11.8).text_color(t.muted).cursor_pointer()
      .when(this.open, (el) => el.bg(t.hover)).hover((s) => s.bg(t.hover))
      .on_mouse_move((e, cx) => this.over("item", e, cx))
      .on_click((_e, cx) => this.pin(!this.pinned, cx))
      .on_mouse_down("right", (_e, cx) => this.flip(cx))
      .child(div().relative().flex_none().child(svg(`${this.icons}/gauge.svg`).size(14))
        .when(Boolean(view?.unread && view.kind !== "unread"), (el) => el.child(div().absolute().top(-2).right(-3).size(6).rounded(3).bg(t.working))))
      .when(this.look === "graph" && Boolean(view?.bars), (el) => el.child(this.graph(t, view.bars, { bars: 20, height: 12, scale: scaleOf(view.bars) })))
      .children(this.words(t, view));
    return Popup.new("token-speed-popup", item).anchor("bottom_right").when(this.open, (el) => el.content(this.card(t)));
  }

  // What the bar says. A speed of zero, nothing writing, a screen that can't be read and no agents each have their own words.
  words(t, view) {
    if (!view) return [div().text_color(t.dim).child("tok/s")];
    if (view.kind === "speed" || view.kind === "starting") return [h_flex().gap(4).items_center()
      .child(h_flex().w(28).justify_end().font_medium().text_color(t.foreground).child(view.kind === "speed" ? say(view.total) : "…")).child("tok/s")];
    if (view.kind === "unread") return [div().text_color(t.working).child("can't read")];
    return [div().text_color(t.dim).child(view.kind === "none" ? "no agents" : view.kind === "idle" ? "idle" : "no live speed")];
  }

  // Bars of a speed over time. No reading is a hole, zero is a dot on the floor.
  // `wide` spreads the bars over the whole width it has.
  graph(t, values, { bars, height, scale, ink, wide = false }) {
    const some = values.slice(-bars);
    return h_flex().flex_none().h(height).gap(wide ? 3 : 1).items_end().when(wide, (el) => el.w_full()).children(some.map((v) => {
      // A full card holds hundreds of these, so each is built in as few calls as it can be.
      const bar = wide ? div().flex_1() : div().w(2).flex_none();
      if (v === null) return bar.h(0);
      return v <= 0 ? bar.h(1).bg(t.input) : bar.h(Math.max(2, Math.round(height * Math.min(1, v / scale)))).bg(ink ?? t.accent);
    }));
  }

  logo(t, name) {
    const at = `icons/${name}.svg`;
    return PICTURES.has(name) ? image(at).size(13).flex_none() : svg(at).size(13).flex_none().text_color(INK[name] ?? t.muted);
  }

  card(theme) {
    const t = glassOf(theme, !settings().dark), view = this.view;
    const card = paneOf(v_flex(), div, t).id("token-speed-card").w(WIDTH).mb(7).px(14).py(13).gap(10).text_size(12)
      .on_mouse_move((e, cx) => this.over("card", e, cx))
      .on_mouse_down_out((e, cx) => { if (!within(this.boxes.item, e.position)) this.pin(false, cx); })
      .child(h_flex().gap(8).items_end()
        .child(div().flex_1().font_semibold().child("Token speed"))
        .children(!view ? [] : view.kind === "speed" ? [div().text_size(22).font_semibold().child(say(view.total)), div().pb(3).text_color(t.muted).child("tok/s")] : this.words(t, view)));
    if (!view) return card.child(div().text_color(t.muted).child("Reading your agents…"));
    if (view.kind === "none") return card.child(div().text_color(t.muted).child("No agents are running in Herdr."));
    if (view.bars?.some((v) => v !== null)) card.child(this.graph(t, view.bars, { bars: 30, height: 28, scale: scaleOf(view.bars), wide: true }));
    const scale = scaleOf(view.rows.flatMap((r) => r.bars ?? []));
    if (view.rows.length) card.child(v_flex().gap(3).children(view.rows.map((r) => this.row(t, r, scale))));
    else card.child(div().text_color(t.muted).child("No agent is writing right now."));
    const notes = [];
    if (view.more) notes.push(`And ${view.more} more.`);
    if (view.quiet) notes.push(`${view.quiet} ${view.quiet === 1 ? "agent isn't" : "agents aren't"} writing.`);
    if (view.unread) notes.push(`${view.unread === 1 ? "1 agent's screen" : `${view.unread} agents' screens`} can't be read, so ${view.unread === 1 ? "it isn't" : "they aren't"} in the total.`);
    if (view.rows.some((r) => r.state === "average")) notes.push("avg: the last finished reply's tokens over its time. Not in the total.");
    return card.child(v_flex().gap(3).text_size(10.5).text_color(t.muted)
      .children(notes.map((n) => div().w_full().child(n)))
      .child(h_flex().gap(8).items_end()
        .child(div().flex_1().min_w(0).child("Claude Code's own counter, over 10 s."))
        .child(this.looks(t))));
  }

  row(t, r, scale) {
    const speed = r.state === "writing" || r.state === "waiting";
    const right = speed ? div().font_medium().text_color(r.state === "writing" ? t.foreground : t.muted).child(say(r.speed))
      : r.state === "average" ? h_flex().gap(3).child(div().font_medium().child(r.average ? say(r.average.speed) : "–")).child(div().text_color(t.muted).child("avg"))
        : div().text_color(r.state === "unread" || r.state === "blocked" ? t.working : t.dim)
          .child({ unread: "can't read", blocked: "waiting", starting: "…", quiet: "idle", unsupported: "not live" }[r.state]);
    return h_flex().id(`token-speed-${r.key}`).gap(8).items_center().mx(-6).px(6).py(2).rounded(8).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.go(r.key, cx))
      .tooltip(tooltipOf(r))
      .child(div().w(13).flex_none().child(this.logo(t, r.logo)))
      .child(div().flex_1().min_w(0).truncate().child(r.name))
      .child(div().w(72).flex_none().truncate().text_size(10.5).text_color(t.muted).child(r.model ?? ""))
      .child(div().w(89).flex_none().when(Boolean(r.bars), (el) => el.child(this.graph(t, r.bars, { bars: 30, height: 14, scale }))))
      .child(h_flex().w(62).flex_none().justify_end().child(right));
  }

  looks(t) {
    return h_flex().flex_none().p(2).gap(2).rounded(12).bg(t.hover).children(["number", "graph"].map((how) => {
      const on = how === this.look;
      return div().id(`token-speed-${how}`).px(8).py(1).rounded(10).cursor_pointer().when(on, (el) => el.bg(t.input).text_color(t.foreground))
        .when(!on, (el) => el.hover((s) => s.text_color(t.foreground))).on_click((_e, cx) => this.wear(how, cx)).child(how === "graph" ? "Graph" : "Number");
    }));
  }
}

const scaleOf = (values) => Math.max(LEAST_SCALE, ...values.filter((v) => v !== null));

function tooltipOf(r) {
  if (r.state === "writing" || r.state === "waiting") return `${r.name}: ${say(r.speed)} tokens a second`;
  if (r.state === "unread") return `${r.name}: Claude Code's status line wasn't where expected`;
  if (r.state === "blocked") return `${r.name}: waiting for you`;
  if (r.state === "average") return r.average ? `${r.name}: ${r.average.tokens} tokens in its last reply` : `${r.name}: no finished reply found in its records`;
  if (r.state === "unsupported") return `${r.name}: token speed isn't supported for this program`;
  return r.name;
}
