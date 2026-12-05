import { fabric, openTouchPopup, surface, touch } from "#popup-touch-scroll-fixture";

const { Menubar } =
  require("@rnbase-ui/react/menubar") as typeof import("@rnbase-ui/react/menubar");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");

const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

async function openBar(
  width: number,
  { keepMounted = false, modal = true, hostInsideBar = false, showEdit = false } = {},
) {
  const filePortal = (
    <Menu.Portal keepMounted={keepMounted}>
      <Menu.Positioner testID="positioner" style={{ width }}>
        <Menu.Popup testID="list" id="menubar-list">
          <Menu.Item>Open</Menu.Item>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
  return openTouchPopup(
    { positioner: width, "edit-positioner": 240 },
    <Menubar modal={modal} testID="bar" id="menubar">
      <Menu.Root>
        <Menu.Trigger testID="trigger">File</Menu.Trigger>
        {hostInsideBar ? <PortalHost>{filePortal}</PortalHost> : filePortal}
      </Menu.Root>
      {showEdit && (
        <Menu.Root>
          <Menu.Trigger testID="edit">Edit</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner testID="edit-positioner" style={{ width: 240 }}>
              <Menu.Popup testID="edit-list">
                <Menu.Item>Copy</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}
    </Menubar>,
  );
}

async function checkPanStart(target: string, boundary?: number | null) {
  fabric.setIsJSResponder.mockClear();
  await touch("topTouchStart", 2, target);
  const holds = fabric.setIsJSResponder.mock.calls.filter(([, enabled, block]) => enabled && block);
  expect(holds.map(([node]) => node.tag)).toEqual(boundary == null ? [] : [boundary]);
  await touch("topTouchCancel", 2, target);
  if (boundary != null)
    expect(fabric.setIsJSResponder).toHaveBeenCalledWith(holds[0]![0], false, true);
}

const arrangements = ["contained triggers", "detached triggers", "multiple contained triggers"];

describe("<Menubar />", () => {
  // The pinned bodies use a contained File menu under every outer table label.
  describe.each(arrangements)("when using %s", () => {
    describe("scroll locking", () => {
      it.each([
        ["unmounted while closed", false],
        ["kept mounted while closed", true],
      ] as const)(
        "applies scroll lock when a touch-opened submenu %s covers the viewport width",
        async (_name, keepMounted) => {
          const boundary = await openBar(380, { keepMounted });
          expect(boundary).not.toBeNull();
          await checkPanStart("bar", boundary);
          await checkPanStart("trigger", boundary);
          expect(fabric.find(surface, "list")).toBeDefined();
        },
      );
      it("does not apply scroll lock when a touch-opened submenu is narrower than the viewport", async () => {
        await openBar(240);
        await checkPanStart("bar");
        expect(fabric.find(surface, "list")).toBeDefined();
      });
      it("updates scroll lock when handing off between top-level touch-opened menus", async () => {
        const boundary = await openBar(380, { showEdit: true });
        expect(boundary).not.toBeNull();
        await checkPanStart("bar", boundary);
        await touch("topTouchStart", 3, "edit");
        await touch("topTouchEnd", 3, "edit");
        expect(fabric.find(surface, "list")).toBeUndefined();
        expect(fabric.find(surface, "edit-list")).toBeDefined();
        await checkPanStart("bar");
        await checkPanStart("edit");
      });
    });
  });
});

it("lets the page pan on the bar beneath a wide nonmodal menu", async () => {
  await openBar(380, { modal: false });
  await checkPanStart("bar");
  expect(fabric.find(surface, "list")).toBeDefined();
});

it("leaves an inline menu free to scroll inside the locked menubar cutout", async () => {
  const boundary = await openBar(380, { hostInsideBar: true });
  expect(boundary).not.toBeNull();
  await checkPanStart("bar", boundary);
  const document = fabric.renderer.getPublicInstanceFromRootTag(surface);
  expect(
    document.getElementById("menubar")?.contains(document.getElementById("menubar-list")!),
  ).toBe(true);
  await checkPanStart("list");
  expect(fabric.find(surface, "list")).toBeDefined();
});
