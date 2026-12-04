import { createModule } from "#patch";

export default createModule(
  "Deliver live-region updates through the native accessibility API.",
  `import * as React from "react";
import { AccessibilityInfo, Platform, type ViewProps } from "react-native";
import { NativeAccessibilityHiddenContext } from "./NativeAccessibilityBoundary.native";
import { getNativeLabelText } from "./labelable-provider/NativeLabelContext.native";
import { unwrapLazyRenderProp } from "./useRenderElement";

type LiveRegionProps = Pick<
  ViewProps,
  | "accessible"
  | "accessibilityElementsHidden"
  | "accessibilityLabel"
  | "accessibilityLiveRegion"
  | "importantForAccessibility"
> &
  Pick<React.AriaAttributes, "aria-hidden" | "aria-label" | "aria-live"> & {
    children?: React.ReactNode;
    hidden?: boolean;
    render?: unknown;
  };

/**
 * Android announces live-region updates through the host. On iOS the host does not
 * implement live regions, so announce visible text when it first appears or changes.
 */
export function useNativeLiveRegionAnnouncement(
  children: React.ReactNode,
  props: LiveRegionProps,
  present = true,
) {
  const render = unwrapLazyRenderProp(props.render);
  const rendered = React.isValidElement<LiveRegionProps>(render) ? render.props : undefined;
  const live = { ...props, ...rendered };
  const region =
    live["aria-live"] ??
    (live.accessibilityLiveRegion === "none" ? "off" : (live.accessibilityLiveRegion ?? "polite"));
  const hidden =
    live.hidden ||
    live["aria-hidden"] === true ||
    live["aria-hidden"] === "true" ||
    live.accessibilityElementsHidden ||
    live.importantForAccessibility === "no-hide-descendants";
  const ancestorHidden = React.useContext(NativeAccessibilityHiddenContext);
  const enabled = present && !ancestorHidden && !hidden && region !== "off";
  const text = rendered && Object.hasOwn(rendered, "children") ? rendered.children : children;
  const message =
    enabled && (live["aria-label"] ?? live.accessibilityLabel ?? getNativeLabelText(text));
  const previous = React.useRef<string>();

  React.useEffect(() => {
    if (!message) {
      previous.current = undefined;
      return undefined;
    }
    if (Platform.OS !== "ios" || message === previous.current) return undefined;

    // PortalHost registers modal siblings during layout. Let visibility settle before
    // posting an announcement that UIKit cannot retract.
    let current = true;
    void Promise.resolve().then(() => {
      if (!current) return;
      previous.current = message;
      if (region === "polite" && AccessibilityInfo.announceForAccessibilityWithOptions) {
        AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
      } else {
        AccessibilityInfo.announceForAccessibility(message);
      }
    });
    return () => { current = false; };
  }, [message, region]);
  return region;
}

export function useDefaultAndroidLiveRegionProps(
  children: React.ReactNode,
  render: unknown,
  region: React.AriaAttributes["aria-live"],
) {
  const [laidOut, setLaidOut] = React.useState(false);
  if (Platform.OS !== "android" || render != null || region === "off") {
    return undefined;
  }

  // Fabric emits the child text event separately from the default View's live region.
  // Apply the View's description after its first layout so initial text emits an update too.
  return {
    accessibilityLabel: laidOut ? getNativeLabelText(children) : undefined,
    onLayout: laidOut ? undefined : () => setLaidOut(true),
  };
}
`,
);
