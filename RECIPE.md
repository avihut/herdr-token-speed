# Token speed: how it works

- `mods/token-speed/lib.js` holds what it decides, with no Herdr in it: parsing the status bracket, turning the counter's growth into a speed over 10 s, the graphs and the card's rows.
- `probe.js` holds the three shell scripts. The one for screens pipes every working agent through a single `awk`, which keeps the bracket beside the spinner and the "esc to interrupt" footer, and nothing else. A spinner line starts in the first column with one of Claude Code's marks; anything a conversation quotes is indented.
- `glass.js` is the look of the card, a pane of tinted glass like macOS's menu bar panels. It imports nothing, so another mod can hold a copy.
- `item.js` is the item and its card. `main.js` is the block for a layout whose bars you can't change.
- A new or restarted counter is only a starting point. A counter that began since the last look counts in full. After 20 s of silence, what happened in between is unknown.
- A turn 45 s old that has never shown a count, a count in words it doesn't know, or an interrupt hint with no spinner for that long, is "can't read". It is never shown as zero. A turn that showed a count and now shows only its time is waiting on agents or tools: zero.
- `scripts/check.js` draws every state of `scripts/states.js` in Herdr's checker, dark and light.
