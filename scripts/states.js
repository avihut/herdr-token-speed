// Made-up data for scripts/check.js and the preview picture, by name of the state.
import { MOST, barsOf, newTrack, viewOf } from "./lib.js";

export const now = Date.parse("2026-01-07T12:00:00Z");

// A minute of speeds: `shape` in tokens a second, one per 2 s, null for a hole.
const points = (shape) => shape.map((v, i) => ({ t: now - (shape.length - 1 - i) * 2000, v }));
const wave = (top, from = 0) => Array.from({ length: 30 }, (_, i) => (i < from ? 0 : Math.round(top * (0.55 + 0.45 * Math.sin(i / 2.6 + top)))));
const track = (state, speed, shape) => Object.assign(newTrack(), { state, speed, points: points(shape) });
const agent = (address, space_name, tab_name = "1", app = "claude-code", status = "working") => ({ address, space_name, tab_name, app, status });

function scene(agents, tracks = [], { averages = [], models = {}, look = "number", open = true, total } = {}) {
  const view = viewOf({ agents, tracks: new Map(tracks), averages: new Map(averages), models, now });
  view.bars = barsOf(points(total ?? (view.kind === "speed" ? wave(view.total).map((v, i, a) => (i === a.length - 1 ? view.total : v)) : view.kind === "idle" ? wave(300).map((v, i) => (i > 20 ? 0 : v)) : Array(30).fill(null))), now);
  return { view, look, open };
}

const shop = [agent("t1", "web shop", "checkout"), agent("t2", "web shop", "review"), agent("t3", "billing service"), agent("t4", "docs"), agent("t5", "mobile app", "1", "codex"), agent("t6", "ops", "1", "opencode"), agent("t7", "scratch", "1", "pi"), agent("t8", "notes", "1", "claude-code", "idle")];
const models = { t1: "Opus 5.6", t2: "Sonnet 5.6", t3: "Opus 5.6", t4: "Haiku 5.5" };
const busy = [["t1", track("writing", 142, wave(150))], ["t2", track("writing", 61, wave(80, 12))], ["t3", track("waiting", 0, [...wave(120).slice(0, 24), 0, 0, 0, 0, 0, 0])], ["t4", track("unread", null, [...wave(40).slice(0, 15), ...Array(15).fill(null)])], ["t8", track("quiet", 0, Array(30).fill(0))]];
const averages = [["t5", { speed: 74, tokens: 812, at: now }], ["t6", null]];

const many = Array.from({ length: MOST + 5 }, (_, i) => agent(`m${i}`, `a space with a rather long name number ${i + 1}`, i % 3 ? "1" : "a long tab name too"));
const manyTracks = many.map((a, i) => [a.address, track("writing", i === 0 ? 4200 : 30 + i, wave(i === 0 ? 4200 : 30 + i))]);

export const states = {
  busy: scene(shop, busy, { averages, models }),
  graph: scene(shop, busy, { averages, models, look: "graph" }),
  zero: scene([agent("t1", "web shop")], [["t1", track("waiting", 0, [...wave(90).slice(0, 20), ...Array(10).fill(0)])]], { models }),
  idle: scene([agent("t8", "notes", "1", "claude-code", "idle"), agent("t9", "docs", "1", "claude-code", "done")], [["t8", track("quiet", 0, Array(30).fill(0))], ["t9", track("quiet", 0, Array(30).fill(0))]]),
  none: scene([]),
  unread: scene([agent("t1", "web shop"), agent("t2", "docs")], [["t1", track("unread", null, Array(30).fill(null))], ["t2", track("unread", null, Array(30).fill(null))]], { models }),
  waiting: scene([agent("t1", "web shop", "1", "claude-code", "blocked")], [["t1", track("blocked", 0, Array(30).fill(0))]], { models }),
  others: scene([agent("t5", "mobile app", "1", "codex"), agent("t7", "scratch", "1", "antigravity")], [], { averages }),
  many: scene(many, manyTracks),
  loading: { view: null, look: "number", open: true },
};
