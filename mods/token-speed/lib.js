// What the item knows, with no Herdr in it: reading the counter, turning its growth into a speed, and what to show.
//
// Claude Code shows "↓ 14.2k tokens" beside its spinner while it works. The number is what the turn has produced so far, thinking
// and tool calls included. Its growth matches the exact counts in the session log closely, but its total doesn't: it starts again
// each turn and sometimes in the middle of one. So only growth is counted.
export const EVERY = 2000; // between readings
export const WINDOW = 10000; // a speed is the growth over this long
export const HISTORY = 60000; // what the graphs cover
export const BARS = 30; // and in how many steps
const LOST = 20000; // after a longer silence, what happened in between is unknown
const UNREAD = 45000; // a turn this old with no count means the screen can't be read
const FRESH = 5000; // how long a point of a graph stands for the time after it

// --- reading ---

// The probe's lines: "address  active  spinner  (…)" or "address  gone", tab between.
export function probeOf(text) {
  const out = new Map();
  for (const line of String(text ?? "").split("\n")) {
    const [address, active, spinner, paren] = line.split("\t");
    if (!address) continue;
    out.set(address, active === "gone" || spinner === undefined ? null : { active: active === "1", spinner: spinner === "1", paren: paren ?? "" });
  }
  return out;
}

const UNIT = { h: 3600, m: 60, s: 1 }, TIMES = { "": 1, k: 1000, m: 1000000 };

// "(1m 3s · ↓ 6.9k tokens · thinking)" as { elapsed, tok, thinking }. `tok` is null when there is a time and no count, and the
// whole is null when it isn't a status at all. `odd` marks something that reads like a count in words this doesn't know.
export function statusOf(paren) {
  const m = /^\(([^()]*)\)\s*$/.exec(paren ?? "");
  if (!m) return null;
  const parts = m[1].split("·").map((p) => p.trim());
  const time = parts.find((p) => /^(\d+[hms]\s*)+$/.test(p));
  if (!time) return null;
  const elapsed = [...time.matchAll(/(\d+)([hms])/g)].reduce((s, [, n, u]) => s + n * UNIT[u], 0);
  const count = parts.map((p) => /^[↓↑]?\s*([\d.,]+)([km]?)\s*tokens$/.exec(p)).find(Boolean);
  const tok = count ? Number(count[1].replace(/,/g, "")) * TIMES[count[2]] : null;
  const known = Number.isFinite(tok) ? tok : null;
  return { elapsed, tok: known, odd: known === null && parts.some((p) => /tok|[↓↑]/i.test(p)), thinking: parts.some((p) => /\bthink/i.test(p)) };
}

// --- one agent's track ---

export const newTrack = () => ({ acc: 0, hist: [], points: [], counter: null, quietAt: null, unreadFrom: null, state: "starting", speed: null });

function speedAt(hist, now) {
  let base = hist[0];
  for (const h of hist) if (h.t <= now - WINDOW) base = h;
  if (!base || now - base.t < 1500) return null;
  return Math.max(0, hist[hist.length - 1].acc - base.acc) / ((now - base.t) / 1000);
}

function sample(track, now) {
  if (track.hist.length && now - track.hist[track.hist.length - 1].t > LOST) track.hist = [];
  track.hist.push({ t: now, acc: track.acc });
  while (track.hist.length > 1 && track.hist[1].t <= now - WINDOW) track.hist.shift();
}

function point(track, now, v) {
  track.points.push({ t: now, v });
  while (track.points.length && track.points[0].t < now - HISTORY - FRESH) track.points.shift();
}

function settle(track, now, state, speed) {
  track.state = state;
  track.speed = speed;
  point(track, now, state === "unread" || state === "starting" ? null : speed ?? 0);
  return track;
}

// The agent isn't working, so it writes nothing: no need to read its screen.
export function rest(track, now, state = "quiet") {
  track.quietAt = now;
  track.unreadFrom = null;
  track.hist = [{ t: now, acc: track.acc }];
  return settle(track, now, state, 0);
}

// One look at a working agent's screen. `reading` is null when it couldn't be had.
export function look(track, reading, now) {
  const status = reading?.spinner ? statusOf(reading.paren) : null;
  const counted = status && status.tok !== null;
  if (!counted) {
    // Turn finished, shells still running: no spinner and nothing to interrupt. It isn't writing.
    if (reading && !reading.spinner && !reading.active) return rest(track, now);
    // A turn that has shown a count and now shows its time alone is waiting on agents or tools.
    if (status && !status.odd && track.counter && Math.abs(now - status.elapsed * 1000 - track.counter.turn) <= 8000) {
      track.unreadFrom = null;
      sample(track, now);
      return settle(track, now, "waiting", speedAt(track.hist, now) ?? 0);
    }
    track.unreadFrom ??= now;
    if (now - track.unreadFrom >= UNREAD || (status && status.elapsed * 1000 >= UNREAD)) return settle(track, now, "unread", null);
    // A young turn with a time and no count has written nothing yet. Anything else is a passing frame: keep what was there.
    if (status) { sample(track, now); return settle(track, now, "waiting", speedAt(track.hist, now) ?? 0); }
    return settle(track, now, track.state, track.speed);
  }
  track.unreadFrom = null;
  const turn = now - status.elapsed * 1000, last = track.counter;
  // A turn that began since the last look has produced all of its count in that time. Otherwise a new or restarted counter is only
  // a starting point.
  if (last && now - last.at <= LOST && turn - last.turn <= 8000) track.acc += Math.max(0, status.tok - last.tok);
  else {
    const seen = Math.max(last?.at ?? 0, track.quietAt ?? 0);
    if (seen && now - seen <= LOST && turn >= seen - 3000) track.acc += status.tok;
    else if (!last || now - last.at > LOST) track.hist = [];
  }
  track.counter = { at: now, turn, tok: status.tok };
  sample(track, now);
  const speed = speedAt(track.hist, now);
  if (speed === null) return settle(track, now, "starting", null);
  return settle(track, now, speed >= 0.5 ? "writing" : "waiting", speed);
}

// The last minute in BARS steps, oldest first: a speed, or null where there is no reading.
export function barsOf(points, now) {
  // One pass over both, as both go oldest first: a card asks this for every row, inside the time Herdr gives a mod.
  const step = HISTORY / BARS, bars = [];
  for (let i = 0, k = -1; i < BARS; i++) {
    const t = now - (BARS - 1 - i) * step;
    while (k + 1 < points.length && points[k + 1].t <= t) k++;
    bars.push(k >= 0 && t - points[k].t <= FRESH ? points[k].v : null);
  }
  return bars;
}

// --- what shows ---

export const LIVE = "claude-code";
export const AVERAGED = { codex: "Codex", opencode: "OpenCode" };
const LOGOS = { "claude-code": "claude", claude: "claude", codex: "codex", opencode: "opencode", antigravity: "antigravity", agy: "antigravity", gemini: "gemini", pi: "pi", amp: "amp", copilot: "copilot", cursor: "cursor", grok: "grok", goose: "goose", kimi: "kimi", crush: "crush" };
export const logoOf = (app) => LOGOS[app] ?? "agent";

export function say(speed) {
  if (speed === null || speed === undefined) return "–";
  if (speed >= 9950) return `${Math.round(speed / 1000)}k`;
  if (speed >= 999.5) return `${(speed / 1000).toFixed(1)}k`;
  return String(Math.round(speed));
}

const nameOf = (a) => (a.tab_name && !/^\d+$/.test(a.tab_name) ? `${a.space_name} / ${a.tab_name}` : a.space_name);
const spoke = (points) => points.some((p) => p.v > 0);
export const MOST = 12; // rows in the card

// Everything the item and its card show. `agents` as Herdr lists them, `models` by address, `tracks` by address (Claude Code),
// `averages` by address (the others).
export function viewOf({ agents, models = {}, tracks = new Map(), averages = new Map(), now }) {
  if (!agents.length) return { kind: "none", total: null, unread: 0, rows: [], more: 0, quiet: 0, agents: 0 };
  let total = 0, moving = 0, unread = 0, live = 0, quiet = 0, starting = 0;
  const rows = [];
  for (const a of agents) {
    const row = { key: a.address, name: nameOf(a), logo: logoOf(a.app), model: models[a.address] ?? null, speed: null, bars: null, average: null };
    if (a.app === LIVE) {
      const track = tracks.get(a.address);
      live++;
      const state = track?.state ?? "starting";
      if (state === "writing" || state === "waiting") { total += track.speed ?? 0; moving++; }
      else if (state === "unread") unread++;
      else if (state === "starting") starting++;
      const shown = state === "writing" || state === "waiting" || state === "unread" || state === "starting" || state === "blocked" || (track && spoke(track.points));
      if (!shown) { quiet++; continue; }
      rows.push({ ...row, state, speed: track?.speed ?? null, bars: track ? barsOf(track.points, now) : null });
    } else {
      const average = averages.get(a.address) ?? null;
      if (a.status !== "working" && a.status !== "blocked") { quiet++; continue; }
      rows.push({ ...row, state: AVERAGED[a.app] ? "average" : "unsupported", average });
    }
  }
  // The ones being written by come first in the count; the order within stays Herdr's, so rows don't jump about.
  const rank = { writing: 0, waiting: 0, starting: 0, unread: 1, blocked: 2, quiet: 3, average: 4, unsupported: 5 };
  rows.sort((a, b) => rank[a.state] - rank[b.state]);
  const kind = moving ? "speed" : unread ? "unread" : starting ? "starting" : live ? "idle" : "nolive";
  return { kind, total: moving ? total : null, unread, rows: rows.slice(0, MOST), more: Math.max(0, rows.length - MOST), quiet, agents: agents.length };
}

// --- averages per finished reply, for the harnesses with nothing live ---

// Codex: lines "in <time>" and "out <time> <tokens>" picked from a session's log. A reply's time runs from the last thing sent to
// it (your message or a tool's answer) to its usage record.
export function codexAverage(text) {
  let asked = null, last = null;
  for (const line of String(text ?? "").split("\n")) {
    const [kind, time, tokens] = line.split(" "), t = Date.parse(time);
    if (!Number.isFinite(t)) continue;
    if (kind === "in") asked = t;
    else if (kind === "out" && asked !== null) {
      if (t > asked && Number(tokens) > 0) last = { speed: Number(tokens) / ((t - asked) / 1000), tokens: Number(tokens), at: t };
      asked = null;
    }
  }
  return last;
}

// OpenCode: "tokens|created|completed" of the last finished reply, times in milliseconds.
export function opencodeAverage(text) {
  const [tokens, from, to] = String(text ?? "").trim().split("|").map(Number);
  return tokens > 0 && to > from ? { speed: tokens / ((to - from) / 1000), tokens, at: to } : null;
}

// Where the item's own block is in a layout.
export function placeOf(node, parent = null) {
  if (!node) return null;
  if (node.content?.mod === "token-speed") return { block: node, parent };
  for (const child of node.children ?? []) {
    const found = placeOf(child, node);
    if (found) return found;
  }
  return null;
}
