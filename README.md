# Token speed for Herdr

How fast your coding agents are writing, in tokens per second, in [Herdr](https://herdr.dev)'s bottom bar.

<img src="preview.png" width="452" alt="The token speed card above its item in the bar: a total of 203 tokens a second, its graph, and a row for each agent with its speed. Made-up agents.">

- **In the bar:** a gauge and the total, such as `190 tok/s`, updated every 2 seconds. It can also draw the last 40 seconds beside the number.
- **Point at it** for a card with a row per agent: its space, harness, model, speed and the last minute. A click on the item keeps the card open, and so does **Token speed** in the command palette.
- **Click an agent's row** to go to it.
- **Number or graph.** Right-click the item, use the switch in the card, or **Token speed: number or graph** in the command palette.

## What each harness gets

| Harness | What shows | From |
| --- | --- | --- |
| Claude Code | Live speed, in the total | The counter beside its spinner, `↓ 14.2k tokens` |
| Codex | Average of the last finished reply, not in the total | Its session logs |
| OpenCode | Average of the last finished reply, not in the total | Its database |
| Others, Antigravity included | "not live" | |

No harness but Claude Code shows a count while it writes, so no other one gets a live number here.

## How far to trust it

The counter is Claude Code's own estimate. Over 123 replies from 13 agents (Claude Code 2.1.358), its growth came to 99.5% of what the session logs recorded afterwards, with the middle reply at 100% and four in five between 85% and 114%. Some output arrives in one step at the end of a reply, so a speed can jump for a few seconds. Above 1,000 the counter moves in steps of 100.

Only the counter's **growth** is counted. Its total starts again each turn, and sometimes in the middle of one. The last second or two of a turn isn't seen, because the counter goes away with the spinner.

The item's own counting was also run against 10 agents for two and a half minutes: 61,812 tokens counted, 61,903 in the logs, measured between the same replies. A single agent over that short a time can be off by a third either way.

## Telling the states apart

| The bar says | Meaning |
| --- | --- |
| `190 tok/s` | Claude Code agents are writing |
| `0 tok/s` | They're working, but nothing is coming out just now (a tool is running, say) |
| `idle` | No agent is writing |
| `can't read` | The status line isn't where it should be, perhaps after a Claude Code update |
| `no live speed` | Only agents with no live count are running |
| `no agents` | No agents are running |

An amber dot on the gauge means some agents couldn't be read, so the total is short of them. In the card's graphs, a gap means there was no reading, and a low dash means zero.

## What it reads, and what it costs

Every 2 seconds it runs `hc read` for each working Claude Code agent and keeps **only** the bracket beside the spinner and whether a turn is running. Nothing else from a screen reaches the mod, nothing is stored and nothing leaves your computer. While Herdr's window is hidden it reads nothing. With 13 agents working, a round took about 90 ms and 80 ms of CPU on an M-series Mac under heavy load.

For Codex and OpenCode it reads the times and token counts of the last reply in the agent's own folder, every 10 seconds, and only while such an agent is working.

macOS and Linux. OpenCode needs `sqlite3`, which macOS has.

## Install

Copy the mod, `mod.json` first: without it Herdr would dock the mod into your layout.

```sh
git clone https://github.com/avihut/herdr-token-speed && cd herdr-token-speed
to=~/.config/herdr-app/mods/token-speed
mkdir -p $to && cp mods/token-speed/mod.json $to/ && cp -R mods/token-speed/. $to/
```

Then give it a place in your layout. Herdr's own layouts can't be changed, so duplicate yours first (**Duplicate layout** in the command palette). Then, with [Node](https://nodejs.org):

```sh
node scripts/place.js <layout>
```

It goes at the right end of the status bar. A layout without a status bar gets a 28px bar at the bottom for it. The layout as it was is kept beside it. To remove it, take the block out of the layout and delete the `mods/token-speed` folder.

### In a bar of your own

`mise run embed <mod>` copies the item into a `token-speed` folder inside your bar mod. Then:

```js
import { TokenSpeed } from "./token-speed/item.js";
// in init(_props, cx)
this.speed = new TokenSpeed(cx, { icons: "mods/<mod>/token-speed" });
// in render(), among the bar's items
.child(this.speed.item())
```

## License

MIT
