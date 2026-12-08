import { createModule } from "#patch";

export default createModule(
  "Measure anchor and popup views in window coordinates for native positioning.",
  `"use client";
import * as React from "react";
import { Keyboard, PixelRatio, useWindowDimensions } from "react-native";
import type { LayoutChangeEvent, LayoutRectangle, View, ViewStyle } from "react-native";
import { arrow, computePosition, flip, hide, limitShift, offset, shift, size } from "@floating-ui/core";
import type {
  ComputePositionReturn,
  Middleware,
  Placement,
  Side as PhysicalSide,
} from "@floating-ui/core";
import { clamp, getAlignment, getSide, getSideAxis, getPaddingObject } from "@floating-ui/utils";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useDirection } from "./direction-context/DirectionContext";
import type { Align, Side } from "./useAnchorPositioning";
import type {
  UseAnchorPositioningParameters,
  UseAnchorPositioningSharedParameters,
} from "./useAnchorPositioning.native";

import type { NativePopupAvailableSize } from "../utils/popups/positioning/NativePopupAvailableSize.native";

export type NativeRect = Pick<LayoutRectangle, "x" | "y" | "width" | "height">;
type NativePositionerRef = React.ComponentRef<typeof View>;
type NativeAnchor = {
  getBoundingClientRect?: () => NativeRect;
  /** Optional Preview Card fragments in the same window coordinates as the bounding rect. */
  getClientRects?: () => ArrayLike<{
    left: number; top: number; right: number; bottom: number; width: number; height: number;
  }>;
  /** Mounted trigger whose hover selected a fragment of this virtual reference. */
  contextElement?: NativePositionerRef | null;
  measureInWindow?: (
    onMeasure: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};
export type NativeAnchorTarget = NativePositionerRef | NativeAnchor;
export type NativePositionerAnchor =
  | NativeAnchorTarget
  | React.RefObject<NativeAnchorTarget | null>
  | (() => NativeAnchorTarget | null)
  | null;

export function measureNativeRect(element: unknown, publish: (rect: NativeRect | null) => void) {
  const target = element as NativeAnchor | null;
  if (target?.measureInWindow) {
    target.measureInWindow((x, y, width, height) => {
      publish([x, y, width, height].every(Number.isFinite) ? { x, y, width, height } : null);
    });
  } else {
    publish(target?.getBoundingClientRect?.() ?? null);
  }
}

function measure(element: unknown) {
  return new Promise<NativeRect | null>((resolve) => measureNativeRect(element, resolve));
}

function getAnchor(input: UseAnchorPositioningSharedParameters["anchor"]): NativeAnchor | null {
  const anchor = typeof input === "function" ? input() : input;
  return anchor && "current" in anchor ? anchor.current : (anchor ?? null);
}

function sameRect(previous: NativeRect | null, next: NativeRect | null) {
  return (
    previous === next ||
    Boolean(
      previous &&
      next &&
      previous.x === next.x &&
      previous.y === next.y &&
      previous.width === next.width &&
      previous.height === next.height,
    )
  );
}

function useMeasuredRect() {
  const [rect, setRect] = React.useState<NativeRect | null>(null);
  const latest = React.useRef(rect);
  const publish = React.useCallback((next: NativeRect | null, onlyIfEmpty = false, tolerance = 0) => {
    const previous = latest.current;
    const withinTolerance =
      tolerance > 0 &&
      previous !== null &&
      next !== null &&
      Math.abs(previous.width - next.width) <= tolerance &&
      Math.abs(previous.height - next.height) <= tolerance;
    if ((!onlyIfEmpty || previous === null) && !withinTolerance && !sameRect(previous, next)) {
      latest.current = next;
      setRect(next);
    }
  }, []);
  return [rect, publish] as const;
}

function isRect(value: unknown): value is NativeRect {
  return (
    value != null &&
    typeof value === "object" &&
    "x" in value &&
    "y" in value &&
    "width" in value &&
    "height" in value
  );
}

function intersect(a: NativeRect, b: NativeRect): NativeRect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  };
}

const emptyRect = { x: 0, y: 0, width: 0, height: 0 };
const layoutElement = {};
type NativeOrigin = [x: number | string, y: number | string, z: number];

interface NativeAnchoredLayout {
  availableSize: NativePopupAvailableSize | undefined;
  ref: React.RefObject<NativePositionerRef | null>;
  onLayout: (event: LayoutChangeEvent) => void;
  setSize: (width: number, height: number) => void;
  update: () => void;
  style: ViewStyle | undefined;
  arrowRef: React.RefCallback<NativePositionerRef>;
  arrowStyle: ViewStyle | undefined;
  arrowUncentered: boolean;
  side: Side;
  align: Align;
  physicalSide: PhysicalSide;
  anchor: NativeRect | null;
  anchorHidden: boolean;
}

export function useNativeAnchoredLayout({
  anchor,
  side,
  align,
  sideOffset = 0,
  alignOffset = 0,
  collisionBoundary = "clipping-ancestors",
  collisionPadding = 5,
  collisionAvoidance,
  positionMethod = "absolute",
  sticky = false,
  shift: shiftOptions,
  disableAnchorTracking,
  lazyFlip = false,
  arrowPadding = 5,
  active = true,
  transformOrigin,
}: UseAnchorPositioningSharedParameters & {
  side: Side;
  align: Align;
  active?: boolean;
  shift?: UseAnchorPositioningParameters["shift"];
  lazyFlip?: boolean | "placement";
} & Pick<UseAnchorPositioningParameters, "transformOrigin">): NativeAnchoredLayout {
  const { width, height: windowHeight } = useWindowDimensions();
  const [keyboardTop, setKeyboardTop] = React.useState(() => Keyboard.metrics()?.screenY);
  const height = Math.min(windowHeight, keyboardTop ?? windowHeight);
  const rtl = useDirection() === "rtl";
  const resolvesOrigin = transformOrigin !== undefined;
  const rtlAlignment =
    transformOrigin?.direction === undefined ? rtl : transformOrigin.direction === "rtl";
  const ref = React.useRef<NativePositionerRef | null>(null);
  const [arrowElement, setArrow] = React.useState<NativePositionerRef | null>(null);
  const [arrowRect, setArrowRect] = useMeasuredRect();
  const [reference, setReference] = useMeasuredRect();
  const [floating, setFloating] = useMeasuredRect();
  const [origin, setOrigin] = useMeasuredRect();
  const [boundary, setBoundary] = useMeasuredRect();
  const [result, setResult] = React.useState<(ComputePositionReturn & { availableSize?: NativePopupAvailableSize | undefined }) | null>(null);
  const [mountPlacement, setMountPlacement] = React.useState<Placement | null>(null);
  const generation = React.useRef(0);
  const measuringAnchor = React.useRef<NativeAnchor | null>(null);

  const resolveAnchor = useStableCallback(() => getAnchor(anchor));
  const update = useStableCallback(() => {
    if (!active) {
      return;
    }
    const current = generation.current;
    const target = resolveAnchor();
    measuringAnchor.current = target;
    measureNativeRect(target, (next) => {
      if (current === generation.current && target === measuringAnchor.current) {
        // An all-zero window measurement supplies no host anchor. A virtual anchor
        // can intentionally describe a point at the window origin.
        setReference(target?.measureInWindow && sameRect(next, emptyRect) ? null : next);
      }
    });
    const node = ref.current;
    measureNativeRect(node?.parentElement, (next) => {
      if (current === generation.current && node === ref.current) {
        setOrigin(next);
      }
    });
    if (!floating && node) {
      measureNativeRect(node, (next) => {
        if (current === generation.current && node === ref.current && next) {
          setFloating({ ...emptyRect, width: next.width, height: next.height }, true);
        }
      });
    }
    if (arrowElement) {
      const publish = (rect: NativeRect | null) => {
        if (current === generation.current) setArrowRect(rect);
      };
      const measureWindow = () => measureNativeRect(arrowElement, (next) => {
        publish(next && { ...emptyRect, width: next.width, height: next.height });
      });
      // Arrow offsets and the transform origin are calculated in local layout points.
      // A window measurement includes the Positioner's scale and would apply it twice.
      if (arrowElement.measureLayout && (arrowElement as NativeAnchor).getBoundingClientRect) {
        arrowElement.measureLayout(arrowElement, (_x, _y, width, height) => {
          publish({ ...emptyRect, width, height });
        }, measureWindow);
      } else {
        measureWindow();
      }
    }
    const viewport = { x: 0, y: 0, width, height: windowHeight };
    const boundaries =
      collisionBoundary === "clipping-ancestors"
        ? []
        : Array.isArray(collisionBoundary)
          ? collisionBoundary
          : [collisionBoundary];
    if (!boundaries.length) {
      setBoundary(viewport);
      return;
    }
    void Promise.all(
      boundaries.map((part) =>
        isRect(part) ? part : measure("current" in part ? part.current : part),
      ),
    ).then((rects) => {
      if (current === generation.current) {
        const next = rects.reduce<NativeRect>(
          (clip, rect) => (rect ? intersect(clip, rect) : clip),
          viewport,
        );
        setBoundary(next);
      }
    });
  });

  const setSize = useStableCallback((nextWidth: number, nextHeight: number) => {
    // Android rounds a view's edges to whole pixels, so a size that is a fraction of a pixel can
    // be reported one pixel apart as the view moves. Repositioning for that never settles.
    const onePixel = 1 / PixelRatio.get() + 0.001;
    setFloating({ ...emptyRect, width: nextWidth, height: nextHeight }, false, onePixel);
    update();
  });

  const onLayout = useStableCallback((event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    setSize(w, h);
  });

  React.useLayoutEffect(() => {
    if (!active) {
      setReference(null);
      // A remounted positioner must use its own dimensions before locking its placement.
      setFloating(null);
      setResult(null);
      setMountPlacement(null);
      return undefined;
    }
    update();
    const frame = requestAnimationFrame(update);
    // Scrolling an ancestor moves the measured window rectangle without emitting child onLayout.
    const tracking = disableAnchorTracking ? undefined : setInterval(update, 64);
    return () => {
      generation.current += 1;
      cancelAnimationFrame(frame);
      clearInterval(tracking);
    };
  }, [
    active,
    arrowElement,
    typeof anchor === "function" ? resolveAnchor : anchor,
    collisionBoundary,
    disableAnchorTracking,
    height,
    windowHeight,
    setFloating,
    setReference,
    update,
    width,
  ]);

  React.useEffect(() => {
    if (!active) {
      return undefined;
    }
    setKeyboardTop(Keyboard.metrics()?.screenY);
    const show = Keyboard.addListener("keyboardDidShow", (event) =>
      setKeyboardTop(event.endCoordinates.screenY),
    );
    const hideKeyboard = Keyboard.addListener("keyboardDidHide", () => setKeyboardTop(undefined));
    return () => {
      show.remove();
      hideKeyboard.remove();
    };
  }, [active]);

  const physicalSide =
    side === "inline-start"
      ? rtl
        ? "right"
        : "left"
      : side === "inline-end"
        ? rtl
          ? "left"
          : "right"
        : side;
  const getLogicalSide = React.useCallback(
    (resolved: typeof physicalSide): Side => {
      if (
        (side === "inline-start" || side === "inline-end") &&
        (resolved === "left" || resolved === "right")
      ) {
        return (resolved === "left") === !rtl ? "inline-start" : "inline-end";
      }
      return resolved;
    },
    [rtl, side],
  );
  const shiftCrossAxis = shiftOptions?.crossAxis ?? false;
  const shiftWithinLayout = shiftOptions?.rootBoundary === "layoutViewport";
  const sideMode = collisionAvoidance?.side ?? "flip";
  const alignMode = collisionAvoidance?.align ?? "flip";
  const fallbackAxisSide = collisionAvoidance?.fallbackAxisSide ?? "end";
  const preferredSide = lazyFlip && mountPlacement ? getSide(mountPlacement) : physicalSide;
  const preferredAlign = lazyFlip === "placement" && mountPlacement
    ? getAlignment(mountPlacement) ?? "center"
    : align;
  const placement = (preferredAlign === "center"
    ? preferredSide
    : preferredSide + "-" + preferredAlign) as Placement;

  React.useLayoutEffect(() => {
    if (!active || !reference || !boundary) {
      return undefined;
    }
    let current = true;
    // Native measurements stay in app-window coordinates. Ordinary collision checks also
    // account for an overlay keyboard. A layout-viewport shift uses the measured window
    // and any caller-provided clipping boundaries, before applying keyboard occlusion.
    const visualBoundary = intersect(boundary, { x: 0, y: 0, width, height });
    const padding = getPaddingObject(collisionPadding);
    const middleware: Middleware[] = [
      offset((state) => {
        const sides = getSide(state.placement);
        const data = {
          anchor: state.rects.reference,
          positioner: state.rects.floating,
          side: getLogicalSide(sides),
          align: getAlignment(state.placement) ?? "center",
        };
        const crossOffset = typeof alignOffset === "function" ? alignOffset(data) : alignOffset;
        return {
          mainAxis: typeof sideOffset === "function" ? sideOffset(data) : sideOffset,
          crossAxis: crossOffset,
          alignmentAxis: crossOffset,
        };
      }),
    ];
    const flipMiddleware =
      sideMode !== "none" &&
      flip({
        // A popup that grows to its current layout cap can use more room on the other side.
        // Apply the pinned one-point flip bias only to collision detection, never to resting offsets.
        padding: {
          top: padding.top + 1 + Number(side === "bottom"),
          bottom: padding.bottom + 1 + Number(side === "top"),
          left: padding.left + 1 + Number(side === "right"),
          right: padding.right + 1 + Number(side === "left"),
        },
        mainAxis: !shiftCrossAxis && sideMode === "flip",
        crossAxis: alignMode === "flip" ? "alignment" : false,
        fallbackAxisSideDirection: fallbackAxisSide,
      });
    const shiftMiddleware =
      (alignMode !== "none" || sideMode === "shift") &&
      shift({
        padding: collisionPadding,
        rootBoundary: shiftWithinLayout ? boundary : undefined,
        mainAxis: alignMode !== "none",
        crossAxis: sticky || shiftCrossAxis || sideMode === "shift",
        limiter: sticky || shiftCrossAxis ? undefined : limitShift(({ placement: currentPlacement }) => {
          if (!arrowElement || !arrowRect) return {};
          const vertical = getSideAxis(currentPlacement) === "y";
          const arrowSize = vertical ? arrowRect.width : arrowRect.height;
          const paddingSum = vertical ? padding.left + padding.right : padding.top + padding.bottom;
          return { offset: (arrowSize + paddingSum) / 2 };
        }),
      });
    if (align === "center" || alignMode === "shift" || sideMode === "shift") {
      if (shiftMiddleware) {
        middleware.push(shiftMiddleware);
      }
      if (flipMiddleware) {
        middleware.push(flipMiddleware);
      }
    } else {
      if (flipMiddleware) {
        middleware.push(flipMiddleware);
      }
      if (shiftMiddleware) {
        middleware.push(shiftMiddleware);
      }
    }
    let availableSize: NativePopupAvailableSize | undefined;
    // A real measurement can be zero. The provisional rectangle before layout cannot
    // determine the final side or the space available to descendants.
    if (floating) {
      middleware.push(size({
        padding: collisionPadding,
        apply({ availableWidth, availableHeight }) {
          availableSize = { width: Math.max(0, availableWidth), height: Math.max(0, availableHeight) };
        },
      }));
    }
    if (arrowElement && arrowRect) {
      middleware.push(arrow({ element: arrowElement, padding: arrowPadding }));
    }
    if (resolvesOrigin && floating) {
      middleware.push({
        name: "transformOrigin",
        fn(state) {
          const renderedSide = getSide(state.placement);
          const renderedAlign = getAlignment(state.placement);
          const vertical = getSideAxis(renderedSide) === "y";
          const crossAxis = vertical ? "x" : "y";
          const sideAxis = vertical ? "y" : "x";
          const crossLength = vertical ? "width" : "height";
          const sideLength = vertical ? "height" : "width";
          const shiftData = state.middlewareData.shift;
          const arrowOffset = state.middlewareData.arrow?.[crossAxis];
          let crossOrigin: number | string;
          if (arrowRect && arrowOffset !== undefined) {
            crossOrigin = arrowOffset + arrowRect[crossLength] / 2;
          } else if (renderedAlign && Math.abs(shiftData?.[crossAxis] ?? 0) <= 1) {
            const atFarEdge = (renderedAlign === "start") === (vertical && rtlAlignment);
            crossOrigin = atFarEdge ? "100%" : "0%";
          } else {
            const center = reference[crossAxis] + reference[crossLength] / 2;
            // A virtual arrow contributes a point on the popup without shifting its layout.
            crossOrigin = clamp(0, center - state[crossAxis], floating[crossLength]);
          }

          const farSide = renderedSide === "top" || renderedSide === "left";
          const sideDelta = state.middlewareData.offset?.[sideAxis] ?? 0;
          const sideOffsetValue = farSide ? -sideDelta : sideDelta;
          const sideOrigin =
            vertical && shiftData?.enabled.y && Math.abs(shiftData.y) > sideOffsetValue
              ? reference.y + reference.height / 2 - state.y
              : (farSide ? floating[sideLength] : 0) - sideDelta;
          const value: NativeOrigin = vertical
            ? [crossOrigin, sideOrigin, 0]
            : [sideOrigin, crossOrigin, 0];
          return { data: { value } };
        },
      });
    }
    middleware.push(hide({ padding: collisionPadding }));

    // Layout can publish before a positioner ref is committed. The native platform reads the
    // captured rectangles, so the provisional element only gives the collision middleware a
    // valid opaque handle until the host instance becomes available.
    void computePosition(resolveAnchor() ?? layoutElement, ref.current ?? layoutElement, {
      placement,
      strategy: positionMethod,
      middleware,
      platform: {
        getElementRects: () => ({ reference, floating: floating ?? emptyRect }),
        getClippingRect: ({ rootBoundary }) => isRect(rootBoundary) ? rootBoundary : visualBoundary,
        getDimensions: (element) => (element === arrowElement ? arrowRect : floating) ?? emptyRect,
        isRTL: () => rtlAlignment,
        isElement: (element) => Boolean(element?.measureInWindow),
      },
    }).then((next) => {
      if (!current) {
        return;
      }
      // The provisional zero-size popup cannot determine which placement fits after layout.
      if (lazyFlip && floating && floating.width > 0 && floating.height > 0 &&
          (getSide(next.placement) !== getSide(placement) ||
            (lazyFlip === "placement" && next.placement !== placement))) {
        setMountPlacement(next.placement);
      }
      setResult((previous) => {
        const prevArrow = previous?.middlewareData.arrow;
        const nextArrow = next.middlewareData.arrow;
        const prevHide = previous?.middlewareData.hide;
        const nextHide = next.middlewareData.hide;
        const prevOrigin = previous?.middlewareData.transformOrigin?.value as NativeOrigin | undefined;
        const nextOrigin = next.middlewareData.transformOrigin?.value as NativeOrigin | undefined;
        return previous &&
          previous.x === next.x &&
          previous.y === next.y &&
          previous.placement === next.placement &&
          previous.availableSize?.width === availableSize?.width &&
          previous.availableSize?.height === availableSize?.height &&
          prevArrow?.x === nextArrow?.x &&
          prevArrow?.y === nextArrow?.y &&
          prevArrow?.centerOffset === nextArrow?.centerOffset &&
          prevHide?.referenceHidden === nextHide?.referenceHidden &&
          prevOrigin?.[0] === nextOrigin?.[0] &&
          prevOrigin?.[1] === nextOrigin?.[1]
          ? previous
          : { ...next, availableSize };
      });
    });
    return () => {
      current = false;
    };
  }, [
    active,
    align,
    alignMode,
    alignOffset,
    arrowElement,
    arrowRect,
    arrowPadding,
    boundary,
    collisionPadding,
    fallbackAxisSide,
    floating,
    getLogicalSide,
    height,
    lazyFlip,
    placement,
    positionMethod,
    reference,
    resolveAnchor,
    resolvesOrigin,
    rtlAlignment,
    shiftCrossAxis,
    shiftWithinLayout,
    side,
    sideMode,
    sideOffset,
    sticky,
    width,
  ]);

  const resolvedSide = result ? getSide(result.placement) : physicalSide;
  const resolvedAlign = result ? (getAlignment(result.placement) ?? "center") : align;
  const arrowData = result?.middlewareData.arrow;
  let style: ViewStyle | undefined;
  let arrowStyle: ViewStyle | undefined;
  if (active && reference && result) {
    const nativeOrigin = result.middlewareData.transformOrigin?.value as NativeOrigin | undefined;
    style = {
      position: "absolute",
      left: result.x - (origin?.x ?? 0),
      top: result.y - (origin?.y ?? 0),
      ...(nativeOrigin && { transformOrigin: nativeOrigin }),
    };
    if (arrowData) {
      const dimension = { top: "bottom", bottom: "top", left: "right", right: "left" } as const;
      arrowStyle = {
        position: "absolute",
        ...(arrowData.x == null ? { top: arrowData.y } : { left: arrowData.x }),
        [dimension[resolvedSide]]: 0,
      };
    }
  }
  return {
    availableSize: active && reference ? result?.availableSize : undefined,
    ref,
    onLayout,
    setSize,
    update,
    style,
    arrowRef: setArrow,
    arrowStyle,
    arrowUncentered: (arrowData?.centerOffset ?? 0) !== 0,
    side: getLogicalSide(resolvedSide),
    align: resolvedAlign,
    physicalSide: resolvedSide,
    anchor: reference,
    anchorHidden: Boolean(anchor && (!reference || result?.middlewareData.hide?.referenceHidden)),
  };
}
`,
);
