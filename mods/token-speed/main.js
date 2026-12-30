// The item as a block of its own, for a layout whose bars you can't change.
import { View } from "gpui-kit";
import { h_flex } from "gpui-base";
import { layout, nextCommand, run, theme } from "herdr";
import { placeOf } from "./lib.js";
import { TokenSpeed } from "./item.js";

export default class TokenSpeedBlock extends View {
  init(_props, cx) {
    this.speed = new TokenSpeed(cx);
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "show") this.speed.pin(!this.speed.pinned, cx);
        if (command === "look") this.speed.flip(cx);
      }
    });
  }

  // A block in a row has a fixed width, so it follows the item's.
  fit(width) {
    const px = Math.ceil(width), { block, parent } = placeOf(layout()) ?? {};
    if (px === this.asked || parent?.type !== "row" || !block.id || block.size?.px === undefined) return;
    this.asked = px;
    if (block.size.px !== px) run("layout.resize", { id: block.id, px });
  }

  render() {
    const t = theme();
    return h_flex().size_full().justify_end().items_center().bg(t.chrome).border_t(1).border_color(t.border)
      .child(h_flex().id("room").flex_none().px(6).on_size_change((size) => this.fit(size.width)).child(this.speed.item()));
  }
}
