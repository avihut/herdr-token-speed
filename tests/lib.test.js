import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BARS, barsOf, codexAverage, look, newTrack, opencodeAverage, placeOf, probeOf, rest, say, statusOf, viewOf } from "../mods/token-speed/lib.js";
import { SCREENS } from "../mods/token-speed/probe.js";

const spinner = (elapsed, tok, more = "") => ({ active: true, spinner: true, paren: `(${elapsed}s${tok === null ? "" : ` · ↓ ${tok} tokens`}${more})` });
// Looks every 2 s at one agent: [elapsed, tok] pairs, from time `from`.
const run = (track, readings, from = 1000000) => readings.map(([elapsed, tok], i) => look(track, spinner(elapsed, tok), from + i * 2000).speed);

test("the bracket beside the spinner", () => {
  assert.deepEqual(statusOf("(1m 3s · ↓ 6.9k tokens · thinking with high effort)"), { elapsed: 63, tok: 6900, odd: false, thinking: true });
  assert.deepEqual(statusOf("(1h 2m 3s · ↑ 1.2m tokens)"), { elapsed: 3723, tok: 1200000, odd: false, thinking: false });
  assert.deepEqual(statusOf("(12s · ↓ 387 tokens)"), { elapsed: 12, tok: 387, odd: false, thinking: false });
  assert.deepEqual(statusOf("(4s)"), { elapsed: 4, tok: null, odd: false, thinking: false });
  assert.equal(statusOf("(2m 10s · 3k tok out)").odd, true);
  assert.equal(statusOf("(esc to interrupt)"), null);
  assert.equal(statusOf(""), null);
});

test("speed is the counter's growth over the last 10 s", () => {
  const track = newTrack();
  const speeds = run(track, [[100, 5000], [102, 5200], [104, 5400], [106, 5600], [108, 5800], [110, 6000], [112, 6200]]);
  assert.equal(speeds[0], null); // one reading says nothing
  assert.equal(speeds.at(-1), 100);
  assert.equal(track.state, "writing");
});

test("a counter that stands still is zero, not missing", () => {
  const track = newTrack();
  run(track, [[10, 500], [12, 500], [14, 500], [16, 500]]);
  assert.equal(track.state, "waiting");
  assert.equal(track.speed, 0);
});

test("a new turn's count is all new; a restarted counter is only a starting point", () => {
  const turn = newTrack();
  run(turn, [[100, 9000], [102, 9000]]);
  look(turn, spinner(1, 150), 1004000);
  assert.equal(turn.acc, 150);
  const restarted = newTrack();
  run(restarted, [[30, 360], [32, 274], [34, 474]]);
  assert.equal(restarted.acc, 200); // the drop adds nothing and takes nothing
});

test("the first look and a long silence add nothing", () => {
  const track = newTrack();
  look(track, spinner(2000, 93000), 1000000);
  assert.equal(track.acc, 0);
  look(track, spinner(2100, 99000), 1100000);
  assert.equal(track.acc, 0);
});

test("a turn that begins right after a quiet spell counts from its start", () => {
  const track = newTrack();
  rest(track, 1000000);
  look(track, spinner(2, 120), 1003000);
  assert.equal(track.acc, 120);
});

test("a finished turn with shells running isn't writing", () => {
  const track = newTrack();
  look(track, { active: false, spinner: false, paren: "" }, 1000000);
  assert.equal(track.state, "quiet");
  assert.equal(track.speed, 0);
});

test("a screen that can't be read says so after a while, and never zero", () => {
  const track = newTrack();
  for (let t = 0; t <= 50; t += 2) look(track, { active: true, spinner: false, paren: "" }, t * 1000);
  assert.equal(track.state, "unread");
  assert.equal(track.speed, null);
  const reworded = newTrack();
  look(reworded, { active: true, spinner: true, paren: "(2m 10s · 3k tok out)" }, 0);
  assert.equal(reworded.state, "unread");
  const lost = newTrack();
  look(lost, null, 0);
  look(lost, null, 46000);
  assert.equal(lost.state, "unread");
});

test("a long turn that stops showing its count is waiting, not unreadable", () => {
  const track = newTrack();
  look(track, spinner(900, 19000), 1000000);
  look(track, spinner(902, 19200), 1002000);
  for (let t = 4; t <= 80; t += 2) look(track, spinner(900 + t, null), 1000000 + t * 1000);
  assert.equal(track.state, "waiting");
  assert.equal(track.speed, 0);
});

test("a young turn with no count yet has written nothing", () => {
  const track = newTrack();
  look(track, spinner(3, null), 1000000);
  assert.equal(track.state, "waiting");
});

test("the graph has a hole where there was no reading", () => {
  const bars = barsOf([{ t: 40000, v: 10 }, { t: 42000, v: 0 }, { t: 58000, v: null }, { t: 60000, v: 5 }], 60000);
  assert.equal(bars.length, BARS);
  assert.equal(bars[0], null);
  assert.equal(bars.at(-1), 5);
  assert.equal(bars.at(-2), null);
  assert.ok(bars.includes(0));
});

test("speeds in words", () => {
  assert.deepEqual([null, 0, 7.4, 190, 1234, 12800].map(say), ["–", "0", "7", "190", "1.2k", "13k"]);
});

const agent = (address, status = "working", app = "claude-code", more = {}) => ({ address, app, status, space_name: address, tab_name: "1", ...more });
const track = (state, speed) => Object.assign(newTrack(), { state, speed, points: [{ t: 0, v: speed }] });

test("no agents, idle, zero and can't read are told apart", () => {
  const view = (agents, tracks = []) => viewOf({ agents, tracks: new Map(tracks), now: 0 });
  assert.equal(view([]).kind, "none");
  assert.deepEqual([view([agent("t1", "idle")], [["t1", track("quiet", 0)]]).kind, view([agent("t1", "idle")], [["t1", track("quiet", 0)]]).total], ["idle", null]);
  assert.deepEqual([view([agent("t1")], [["t1", track("waiting", 0)]]).kind, view([agent("t1")], [["t1", track("waiting", 0)]]).total], ["speed", 0]);
  assert.equal(view([agent("t1")], [["t1", track("unread", null)]]).kind, "unread");
  assert.equal(view([agent("t1", "working", "codex")]).kind, "nolive");
});

test("the total adds Claude Code alone, and counts what it couldn't read", () => {
  const v = viewOf({ agents: [agent("t1"), agent("t2"), agent("t3"), agent("t4", "working", "codex"), agent("t5", "idle")], now: 0,
    tracks: new Map([["t1", track("writing", 100)], ["t2", track("writing", 50)], ["t3", track("unread", null)], ["t5", Object.assign(newTrack(), { state: "quiet" })]]),
    averages: new Map([["t4", { speed: 80, tokens: 300, at: 0 }]]) });
  assert.equal(v.total, 150);
  assert.equal(v.unread, 1);
  assert.equal(v.quiet, 1);
  assert.deepEqual(v.rows.map((r) => r.state), ["writing", "writing", "unread", "average"]);
});

test("a tab's own name is part of the row's", () => {
  const v = viewOf({ agents: [agent("t1", "working", "claude-code", { space_name: "shop", tab_name: "review" })], tracks: new Map([["t1", track("writing", 9)]]), now: 0 });
  assert.equal(v.rows[0].name, "shop / review");
});

test("averages of a finished reply", () => {
  const codex = codexAverage("in 2026-01-01T00:00:00.000Z\nout 2026-01-01T00:00:04.000Z 200\nin 2026-01-01T00:00:05.000Z\nout 2026-01-01T00:00:07.000Z 90\n");
  assert.deepEqual([codex.speed, codex.tokens], [45, 90]);
  assert.equal(codexAverage(""), null);
  assert.equal(opencodeAverage("300|1000|3000\n").speed, 150);
  assert.equal(opencodeAverage(""), null);
});

test("the probe passes on a bracket and nothing else of a screen", () => {
  const dir = mkdtempSync(join(tmpdir(), "token-speed-"));
  try {
    writeFileSync(join(dir, "hc"), `#!/bin/sh
case "$2" in
t1) printf '%s\\n' "⏺ A secret plan (not a status)" "  ✻ Quoted… (9s · ↓ 9 tokens)" "✻ Pondering the secret… (1m 3s · ↓ 6.9k tokens)" "  ⏵⏵ auto mode on · esc to interrupt" ;;
t2) printf '%s\\n' "› Message from someone…: push the secret" "✻ Baked for 26s · done" "  ⏵⏵ auto mode on · 1 shell" ;;
t3) printf '%s\\n' "* Working…" "  esc to interrupt" ;;
esac
`);
    chmodSync(join(dir, "hc"), 0o755);
    const out = execFileSync("sh", ["-c", SCREENS, "sh", "t1", "t2", "t3", "t4"], { env: { ...process.env, PATH: `${dir}:/usr/bin:/bin` } }).toString();
    assert.ok(!out.includes("secret"), out);
    const got = probeOf(out);
    assert.deepEqual(got.get("t1"), { active: true, spinner: true, paren: "(1m 3s · ↓ 6.9k tokens)" });
    assert.deepEqual(got.get("t2"), { active: false, spinner: false, paren: "" });
    assert.deepEqual(got.get("t3"), { active: true, spinner: true, paren: "" });
    assert.equal(got.get("t4"), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("finds its own block in a layout", () => {
  const block = { id: "a", type: "block", content: { mod: "token-speed" } };
  assert.equal(placeOf({ type: "row", children: [block] }).block, block);
  assert.equal(placeOf({ type: "row", children: [] }), null);
});
