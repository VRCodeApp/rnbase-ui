import { fabric, openTouchPopup, surface, touch } from "#popup-touch-scroll-fixture";

const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");

type Family = "Menu" | "Popover";

async function mount(
  family: Family,
  width: number,
  keepMounted: boolean,
  { modal = true, nested = false } = {},
) {
  const change = jest.fn();
  const parts = family === "Menu" ? Menu : Popover;
  const boundary = await openTouchPopup(
    width,
    <parts.Root modal={modal} onOpenChange={change}>
      <parts.Trigger testID="trigger">Open</parts.Trigger>
      <parts.Portal keepMounted={keepMounted}>
        <parts.Positioner testID="positioner" style={{ width }}>
          <parts.Popup testID="list">
            {family === "Menu" ? <Menu.Item>1</Menu.Item> : "Content"}
            {nested && (
              <Popover.Root defaultOpen>
                <Popover.Trigger>Nested</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup testID="nested">Nested popup</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            )}
          </parts.Popup>
        </parts.Positioner>
      </parts.Portal>
    </parts.Root>,
  );
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({ reason: "trigger-press" }),
  );
  return { boundary, change };
}

function scrollHolds() {
  return fabric.setIsJSResponder.mock.calls.filter(([, enabled, block]) => enabled && block);
}

async function checkCanceledAndCompletedPress(change: jest.Mock, boundary?: number | null) {
  await touch("topTouchStart", 2);
  const holds = scrollHolds();
  expect(holds.map(([node]) => node.tag)).toEqual(boundary == null ? [] : [boundary]);
  await touch("topTouchCancel", 2);
  if (boundary != null) {
    expect(fabric.setIsJSResponder).toHaveBeenCalledWith(holds[0]![0], false, true);
    fabric.setIsJSResponder.mockClear();
  }
  expect(change).toHaveBeenCalledTimes(1);
  await touch("topTouchStart", 3);
  const pressHolds = scrollHolds();
  expect(pressHolds.map(([node]) => node.tag)).toEqual(boundary == null ? [] : [boundary]);
  await touch("topTouchEnd", 3);
  if (boundary != null) {
    expect(fabric.setIsJSResponder).toHaveBeenCalledWith(pressHolds[0]![0], false, true);
  }
  expect(change).toHaveBeenCalledTimes(2);
  expect(change).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "trigger-press" }),
  );
}

const keepModes = [
  ["unmounted while closed", false],
  ["kept mounted while closed", true],
] as const;

async function checkWidth(family: Family, keepMounted: boolean, wide: boolean) {
  const { boundary, change } = await mount(family, wide ? 380 : 240, keepMounted);
  expect(boundary).not.toBeNull();
  await checkCanceledAndCompletedPress(change, wide ? boundary : undefined);
}

// Each upstream body renders a contained trigger in every outer table row.
describe("<Menu.Root />", () => {
  describe.each(["contained triggers", "detached triggers"])("when using %s", () => {
    describe("scroll locking", () => {
      describe("touch scroll lock", () => {
        it.each(keepModes)(
          "should apply scroll lock when a touch-opened popup %s covers the viewport width",
          (_label, keepMounted) => checkWidth("Menu", keepMounted, true),
        );
        it.each(keepModes)(
          "should not apply scroll lock when a touch-opened popup %s is narrower than the viewport",
          (_label, keepMounted) => checkWidth("Menu", keepMounted, false),
        );
      });
    });
  });
});

describe("<Popover.Root />", () => {
  describe.each(["contained triggers", "detached triggers", "multiple detached triggers"])(
    "when using %s",
    () => {
      describe("scroll locking", () => {
        describe("touch scroll lock", () => {
          it.each(keepModes)(
            "applies scroll lock when a touch-opened popup %s covers the viewport width",
            (_label, keepMounted) => checkWidth("Popover", keepMounted, true),
          );
          it.each(keepModes)(
            "does not apply scroll lock when a touch-opened popup %s is narrower than the viewport",
            (_label, keepMounted) => checkWidth("Popover", keepMounted, false),
          );
        });
      });
    },
  );
});

it.each(["Menu", "Popover"] as const)(
  "does not hold a nonmodal %s trigger contact",
  async (family) => {
    const { change } = await mount(family, 380, false, { modal: false });
    await checkCanceledAndCompletedPress(change);
  },
);

it.each(["Menu", "Popover"] as const)(
  "leaves the parent %s trigger unheld while its nested Popover is open",
  async (family) => {
    const { change } = await mount(family, 380, false, { nested: true });
    expect(fabric.find(surface, "nested")).toBeDefined();
    await touch("topTouchStart", 2);
    expect(scrollHolds()).toEqual([]);
    await touch("topTouchCancel", 2);
    expect(change).toHaveBeenCalledTimes(1);
    expect(fabric.find(surface, "nested")).toBeDefined();
  },
);
