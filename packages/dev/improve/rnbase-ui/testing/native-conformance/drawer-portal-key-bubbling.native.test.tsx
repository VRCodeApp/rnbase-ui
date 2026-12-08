import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Drawer } = require("@rnbase-ui/react/drawer") as typeof import("@rnbase-ui/react/drawer");

const surface = 1;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

const send = (id: string, type: "topKeyDown" | "topKeyUp", key: string) =>
  React.act(async () => {
    await fabric.dispatchNode(fabric.find(surface, id)!, type, { key, code: key });
  });

describe("Drawer.Portal key bubbling under PortalHost", () => {
  it("bubbles unstopped keys to logical ancestors once and stops composite navigation keys", async () => {
    const events: string[] = [];
    let stopOuter = false;
    let outerCurrentTarget: unknown = null;
    const logicalParentRef = React.createRef<React.ComponentRef<typeof View>>();

    const record = (label: string) => (event: React.KeyboardEvent) => {
      events.push(`${label}:${event.nativeEvent.key}`);
    };

    await React.act(async () =>
      fabric.renderer.render(
        <View testID="outside-host" onKeyDown={record("outside-host") as never}>
          <PortalHost onKeyDown={record("host") as never}>
            <View
              ref={logicalParentRef}
              testID="logical-parent"
              collapsable={false}
              onKeyDown={(event) => {
                outerCurrentTarget = event.currentTarget;
                events.push(`logical-parent:${event.nativeEvent.key}`);
                if (stopOuter) event.stopPropagation();
              }}
              onKeyUp={record("logical-parent-up") as never}
            >
              <Drawer.Root open modal={false}>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup testID="popup">
                      <TextInput
                        testID="field"
                        onKeyDown={record("field") as never}
                        onKeyUp={record("field-up") as never}
                      />
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </View>
          </PortalHost>
        </View>,
        surface,
        null,
        true,
      ),
    );

    await send("field", "topKeyDown", "ArrowDown");
    expect(events).toEqual(["field:ArrowDown"]);

    events.length = 0;
    await send("field", "topKeyDown", "a");
    expect(events).toEqual(["field:a", "logical-parent:a", "host:a", "outside-host:a"]);
    expect(outerCurrentTarget).toBe(logicalParentRef.current);

    events.length = 0;
    await send("field", "topKeyUp", "a");
    expect(events).toEqual(["field-up:a", "logical-parent-up:a"]);

    stopOuter = true;
    events.length = 0;
    await send("field", "topKeyDown", "b");
    expect(events).toEqual(["field:b", "logical-parent:b"]);
  });

  it("forwards unstopped keys through nested portals without duplicating shared ancestors", async () => {
    const events: string[] = [];
    const record = (label: string) => (event: React.KeyboardEvent) => {
      events.push(`${label}:${event.nativeEvent.key}`);
    };

    await React.act(async () =>
      fabric.renderer.render(
        <PortalHost onKeyDown={record("host") as never}>
          <View testID="logical-parent" onKeyDown={record("logical-parent") as never}>
            <Drawer.Root open modal={false}>
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup testID="parent-popup" onKeyDown={record("parent-popup") as never}>
                    <Drawer.Root open modal={false}>
                      <Drawer.Portal>
                        <Drawer.Viewport>
                          <Drawer.Popup testID="child-popup">
                            <TextInput
                              testID="child-field"
                              onKeyDown={record("child-field") as never}
                            />
                          </Drawer.Popup>
                        </Drawer.Viewport>
                      </Drawer.Portal>
                    </Drawer.Root>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </View>
        </PortalHost>,
        surface,
        null,
        true,
      ),
    );

    await send("child-field", "topKeyDown", "ArrowDown");
    expect(events).toEqual(["child-field:ArrowDown"]);

    events.length = 0;
    await send("child-field", "topKeyDown", "x");
    expect(events).toEqual(["child-field:x", "parent-popup:x", "logical-parent:x", "host:x"]);
  });
});
