import * as React from "react";
import type { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Text/Text");

const { fabric, surface } = require("#utility-fabric-events") as {
  fabric: ReturnType<typeof createFabricHarness>;
  surface: number;
};
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { host, PortalHost } =
  require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Text, View } = require("react-native") as typeof import("react-native");
const Root = host("div");

type PointerListener = React.ComponentProps<typeof View>["onPointerDown"];

export async function mountClosestTree(onPointerDown?: PointerListener) {
  function render(showTarget: boolean, className: string) {
    return React.act(async () => {
      fabric.renderer.render(
        <Root
          className={className}
          id="closest-root"
          data-testid="closest-root"
          collapsable={false}
        >
          <Button id="far-button" collapsable={false}>
            <Button id="button" collapsable={false} onPointerDown={onPointerDown}>
              <View nativeID="outer-host" collapsable={false}>
                <View nativeID="inner-host" collapsable={false}>
                  {showTarget && (
                    <View nativeID="target" testID="target" collapsable={false}>
                      <Text nativeID="paragraph">target</Text>
                    </View>
                  )}
                </View>
              </View>
            </Button>
          </Button>
        </Root>,
        surface,
        null,
        true,
      );
    });
  }
  await render(true, "match");
  const document = fabric.renderer.getPublicInstanceFromRootTag(surface);
  const node = (id: string) => document.getElementById(id)!;
  return {
    document,
    root: node("closest-root"),
    farButton: node("far-button"),
    button: node("button"),
    outerHost: node("outer-host"),
    innerHost: node("inner-host"),
    target: node("target"),
    paragraph: node("paragraph"),
    detachTarget: () => render(false, "match"),
    clearRootClass: () => render(false, ""),
    dispatchPointerDown: () =>
      fabric.dispatch(surface, "target", "topPointerDown", {
        pointerId: 1,
        pointerType: "touch",
        isPrimary: true,
        button: 0,
        buttons: 1,
      }),
  };
}

export async function mountProjectedClosestTree() {
  const first = React.createRef<React.ComponentRef<typeof PortalHost>>();
  const second = React.createRef<React.ComponentRef<typeof PortalHost>>();
  async function render(destination: typeof first) {
    await React.act(async () => {
      fabric.renderer.render(
        <>
          <Root id="first" data-testid="shadow-ancestor" collapsable={false}>
            <PortalHost ref={first} />
          </Root>
          <Root id="second" data-testid="shadow-ancestor" collapsable={false}>
            <PortalHost ref={second} />
          </Root>
          <Root id="source" data-testid="shadow-ancestor" collapsable={false}>
            <View nativeID="inline" collapsable={false} />
            <Dialog.Root open modal={false}>
              <Dialog.Portal container={destination}>
                <View nativeID="projected" collapsable={false} />
              </Dialog.Portal>
            </Dialog.Root>
          </Root>
        </>,
        surface,
        null,
        true,
      );
    });
  }
  await render(first);
  const document = fabric.renderer.getPublicInstanceFromRootTag(surface);
  const node = (id: string) => {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing mounted element ${id}`);
    return element;
  };
  return {
    first: node("first"),
    second: node("second"),
    source: node("source"),
    inline: node("inline"),
    target: node("projected"),
    async moveToSecond() {
      await render(second);
      return node("projected");
    },
  };
}
