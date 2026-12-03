import * as React from "react";
import { fabric, openTouchPopup, surface, touch } from "#popup-touch-scroll-fixture";
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

function mount(width: number, modal = true) {
  return openTouchPopup(
    width,
    <Select.Root modal={modal}>
      <Select.Trigger testID="trigger">Open</Select.Trigger>
      <Select.Portal>
        <Select.Positioner testID="positioner" style={{ width }}>
          <Select.Popup testID="list">
            <Select.Item value="1">1</Select.Item>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>,
  );
}

describe("<Select.Root />", () => {
  describe("scroll locking", () => {
    describe("touch scroll lock", () => {
      it("applies scroll lock when a touch-opened popup covers the viewport width", async () => {
        const boundary = await mount(380);
        await touch("topTouchStart", 2);
        const hold = fabric.setIsJSResponder.mock.calls.find(
          ([, enabled, block]) => enabled && block,
        );
        expect(hold?.[0].tag).toBe(boundary);
        await touch("topTouchCancel", 2);
        expect(fabric.setIsJSResponder).toHaveBeenCalledWith(hold![0], false, true);
        expect(fabric.find(surface, "list")).toBeDefined();
      });
      it("does not apply scroll lock when a touch-opened popup is narrower than the viewport", async () => {
        await mount(240);
        await touch("topTouchStart", 2);
        expect(
          fabric.setIsJSResponder.mock.calls.filter(([, enabled, block]) => enabled && block),
        ).toEqual([]);
        await touch("topTouchCancel", 2);
        expect(fabric.find(surface, "list")).toBeDefined();
      });
    });
  });
});

it.each([
  { width: 370, modal: true, held: true },
  { width: 369, modal: true, held: false },
  { width: 380, modal: false, held: false },
])("checks the iOS responder at width $width with modal=$modal", async (sample) => {
  const boundary = await mount(sample.width, sample.modal);
  await touch("topTouchStart", 2);
  const holds = fabric.setIsJSResponder.mock.calls.filter(([, enabled, block]) => enabled && block);
  expect(holds.map(([node]) => node.tag)).toEqual(sample.held ? [boundary] : []);
  await touch("topTouchEnd", 2);
  if (sample.held) expect(fabric.setIsJSResponder).toHaveBeenCalledWith(holds[0]![0], false, true);
});
