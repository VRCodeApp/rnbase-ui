# RNBase UI

RNBase UI provides unstyled Base UI components for React Native and the web. Metro selects the native build. Web bundlers and Node select the React DOM build.

## Install

```sh
npm install @rnbase-ui/react
```

Import components from the package root or a component subpath.

```tsx
import { Button } from "@rnbase-ui/react/button";

export function SaveButton() {
  return <Button>Save</Button>;
}
```

The web build supports React and React DOM 18 and 19. For React Native, use React Native 0.88 or later and its matching React version. Add `"react-native"` to `compilerOptions.customConditions` in a React Native TypeScript project to select native declarations.

Install `@rnbase-ui/utils` directly when your app imports hooks or helpers from its subpaths.

```sh
npm install @rnbase-ui/utils
```

```ts
import { clamp } from "@rnbase-ui/utils/clamp";

const progress = clamp(0.75, 0, 1);
```

## Build from source

```sh
git submodule update --init
vp install
vp run build:rn
```

Run `vp run pack:rn` to pack both packages in `npm/@rnbase-ui/react` and `npm/@rnbase-ui/utils`.

## Native overlay destinations

Mount `PortalHost` outside scrolling or clipped views, typically once near the root of a screen. Native overlay portals use the nearest host. Its overlay surface leaves background controls available when a nonmodal popup is open. Use a host for modal `keepMounted` so the popup's children retain their state after closing.

```tsx
import * as React from "react";
import { Text, View } from "react-native";
import { PortalHost, portalContextBridge } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";

const SectionContext = React.createContext("Account");

function SectionHelp() {
  const section = React.useContext(SectionContext);

  return (
    <Popover.Root>
      <Popover.Trigger>Help</Popover.Trigger>
      <Popover.Portal
        {...portalContextBridge((children) => (
          <SectionContext.Provider value={section}>{children}</SectionContext.Provider>
        ))}
      >
        <Popover.Positioner>
          <Popover.Popup>
            <SectionContext.Consumer>{(value) => <Text>{value}</Text>}</SectionContext.Consumer>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function Screen() {
  return (
    <PortalHost>
      <View style={{ overflow: "hidden" }}>
        <SectionContext.Provider value="Billing">
          <SectionHelp />
        </SectionContext.Provider>
      </View>
    </PortalHost>
  );
}
```

Pass a `React.RefObject<PortalHostHandle | null>` from another mounted `PortalHost` as the native portal's `container` to choose an explicit destination. Base UI popup context travels with the portal, and providers above the destination remain available. Use `portalContextBridge` for application contexts introduced between the source and its destination. React DOM already preserves source context through its portals.

### Sizing a native popup to the available space

Inside an anchored Positioner, `useNativePopupAvailableSize` from `@rnbase-ui/react/host` returns the available width and height in layout points after measurement. A popup can use these values as React Native style limits. The hook returns `undefined` before measurement, outside the Positioner, and while Select aligns the selected item with its trigger.

```tsx
import { useNativePopupAvailableSize } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";

function MenuPopup({ children }: Menu.Popup.Props) {
  const space = useNativePopupAvailableSize();
  return <Menu.Popup style={{ maxHeight: space?.height }}>{children}</Menu.Popup>;
}
```

### Native popup viewport transitions

`Menu.Viewport`, `Popover.Viewport`, `Tooltip.Viewport`, and `PreviewCard.Viewport` switch content immediately by default. Set `transitionDuration` in milliseconds to enable a native crossfade when switching between triggers while the popup is open. For example, use `<Popover.Viewport transitionDuration={300}>{content}</Popover.Viewport>`. A duration of `0` or the system reduced-motion preference makes the switch immediate.

### Native Navigation Menu and Toast

Both portals accept a `PortalHost` container or use the nearest host. `NavigationMenu.Content` moves into `NavigationMenu.Viewport`. Spread `portalContextBridge(...)` onto `NavigationMenu.Content` to carry application providers between the item and the viewport. If the portal itself crosses an application provider, apply the bridge to the portal as well.

To animate a Navigation Menu exit, call `details.preventUnmountOnClose()` in `onValueChange`, then call `actionsRef.current?.unmount()` when the animation finishes. `onOpenChangeComplete(false)` runs when the retained content closes. Native `Toast.Root` accepts an `onExit(complete)` callback. Call `complete()` after the animation to remove the toast, and optionally return a cleanup function to stop the animation if the root unmounts or the toast is replaced.

Navigation Menu handles touch presses, the backdrop, and Escape or native back events. Hover handoff uses native mouse and pen pointer events when the platform delivers them. Focus follows the platform's focus system. Toast swipes use native touch responders. Android uses accessibility live regions and iOS queues announcements for normal-priority toasts.

On Android, a native app build autolinks hardware keyboard support from `@rnbase-ui/react`. A focused Combobox or Autocomplete input uses the arrow keys to move through suggestions, and Escape dismisses the focused open popup. The app keeps ordinary text editing, Tab navigation, and native submission and activation. The native scope reserves its active widget action keys before Android moves focus. `preventDefault()`, `preventBaseUIHandler()`, and canceled change events suppress the corresponding Base UI action. JavaScript-only hosts such as Expo Go still use the stock React Native event handlers. Custom input renders get the same hardware support when they forward the ref to a stock `TextInput` and leave Android's native `OnKeyListener` slot available.

An ordinary Android `Menu` moves keyboard focus through enabled items with its directional arrows, Home, and End. Enter activates the focused item, and Escape dismisses the focused menu. A nested menu returns focus to its submenu trigger on keyboard dismissal.

The native media query hook reads window dimensions and scale, color scheme, and the system reduced-motion preference. A custom `matchMedia` can supply additional queries and change events. `defaultMatches` applies to unsupported native queries, and `ssrMatchMedia` and `noSsr` control the server snapshot when the hook runs under an SSR renderer.

## Verification

On a fresh checkout, install the workspace and the pinned upstream fixture dependencies before running full verification. Set up headless Camoufox Firefox and Chromium using the [web test setup](packages/dev/improve/rnbase-ui/testing/web/README.md) and [packed integration instructions](packages/dev/improve/rnbase-ui/testing/integration/README.md).

```sh
git submodule update --init
vp install
pnpm -C repos/com/github/mui/base-ui install --frozen-lockfile
vp run ready
```

`vp run ready` checks the workspace, builds and tests the tarball, and runs full conformance. After building, `vp run test:rn:parity` runs the host and native runtime suites, Metro graph checks, declaration and export gates, and generated and upstream suites in jsdom, headless Camoufox Firefox, and headless Chromium. It writes separate Firefox and Chromium audits and checks each report's role, engine, and indexed upstream revision.

| Command                                                     | Check                                                                              |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `vp run test:rn:ast`                                        | JSSG transformations and idempotence on the pinned upstream source                 |
| `vp run test:rn:package`                                    | Offline tarball installation, Node ESM, browser bundling and strict consumer types |
| `vp run test:rn:host`                                       | Platform host behavior                                                             |
| `vp run test:rn:native`                                     | Generated React Native runtime                                                     |
| `vp run test:rn:native-conformance`                         | Native upstream mappings, dedicated fixtures, and test result audit                |
| `vp run test:rn:metro`                                      | Android and iOS Metro bundles and native dependency graphs                         |
| `vp run test:rn:types`                                      | Upstream declaration specs and public TypeScript fixtures                          |
| `vp run test:rn:exports`                                    | Public package export conditions                                                   |
| `vp run test:rn:web`                                        | Upstream web runtime suite in jsdom                                                |
| `vp run test:rn:browser`                                    | Upstream web runtime suite in headless Camoufox                                    |
| `vp run @-/dev.improve.rnbase-ui.testing.web#test:chromium` | Upstream web runtime suite in headless Chromium                                    |

The [native conformance guide](packages/dev/improve/rnbase-ui/testing/native-conformance/README.md) links the source mappings and explains how to run one family. The runner generates the mapped upstream cases from the pinned submodule for each run. Dedicated native fixtures are checked in alongside the generator. [PARITY.md](PARITY.md) lists what remains partial and why.

See the [testing guide](packages/dev/improve/rnbase-ui/testing/README.md) and [build notes](packages/dev/improve/rnbase-ui/build/README.md).
