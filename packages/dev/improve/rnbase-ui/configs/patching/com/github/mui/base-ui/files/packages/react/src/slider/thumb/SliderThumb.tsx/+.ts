import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from react-dom",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useMergedRefs",
        "import from @base-ui/utils/visuallyHidden",
        "import from @base-ui/utils/owner",
        "import from #prehydration/slider/thumb",
      );
      module.replace(
        "import from @base-ui/utils/shadowDom",
        `import { Platform } from "react-native";
import type { View, ViewStyle } from "react-native";

import { useCompositeListItem } from "../../internals/composite/list/useCompositeListItem";

import { useDirection } from "../../internals/direction-context/DirectionContext";

import { useLabelableId } from "../../internals/labelable-provider/useLabelableId";

import { useNativeSliderThumbRegistration } from "../../internals/NativeHardwareKeyScope.native";

import { hasNativeSliderControl } from "../../rn-host";

import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";`,
      );
      module.remove("import from ../../internals/types", "import from ../../merge-props");
      module.remove("import from ../../utils/useIsHydrating");
      module.replace(
        "import from ../../internals/composite/composite",
        'import { getThumbPosition, useNativeSliderLayout } from "../root/NativeSliderContext.native";',
      );
      module.remove(
        "import from ../../internals/composite/list/useCompositeListItem",
        "import from ../../internals/direction-context/DirectionContext",
        "import from ../../internals/PrehydrationScript",
        "import from ../../internals/field-root-context/FieldRootContext",
        "import from ../../internals/field-root-context/useSetFieldFocused",
        "import from ../../utils/popups/element",
        "import from ../../internals/labelable-provider/useLabelableId",
        "import from ../utils/getMidpoint",
        "import from ../utils/getSliderValue",
        "import from ../utils/roundValueToStep",
        "import from ../root/SliderRoot",
      );
      module.replace(
        "import from ./SliderThumbDataAttributes",
        `import { getDecimalPrecision, roundValueToStep } from "../utils/roundValueToStep";

import type {
  SliderThumbProps as WebProps,
  SliderThumbState,
  ThumbMetadata,
} from "./SliderThumb.tsx";

export type { SliderThumbState, ThumbMetadata } from "./SliderThumb.tsx";

type ViewProps = React.ComponentProps<typeof View>;

export interface SliderThumbProps extends Omit<
  WebProps,
  "inputRef" | "onFocus" | "onBlur" | "onKeyDown"
> {
  inputRef?: React.Ref<React.ComponentRef<typeof View>>;
  onFocus?: ViewProps["onFocus"];
  onBlur?: ViewProps["onBlur"];
  onKeyDown?: ViewProps["onKeyDown"];
}`,
      );
      module.remove("const ALL_KEYS", "function getDefaultAriaValueText", "function getNewValue");
      module.signature(
        "export const SliderThumb",
        `export const SliderThumb = React.forwardRef(function SliderThumb(
  componentProps: SliderThumbProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const SliderThumb");
        body.replace(
          "const { render",
          `const {
    render,
    className,
    style,
    disabled: disabledProp = false,
    getAriaLabel,
    getAriaValueText,
    "aria-label": ariaLabelProp,
    "aria-labelledby": ariaLabelledBy,
    "aria-valuetext": ariaValueTextProp,
    index: indexProp,
    id: idProp,
    inputRef,
    ...elementProps
  } = componentProps;`,
        );
        body.before(
          "const id",
          `const root = useSliderRootContext();

const { focus, layout, registerThumb } = useNativeSliderLayout();

const direction = useDirection();

const view = React.useRef<HTMLElement>(null);

const hidden = root.min >= root.max;

const disabled = disabledProp || root.disabled || hidden;

const isRange = root.values.length > 1;`,
        );
        body.remove(
          "const { active",
          "const formatLocale",
          "const direction",
          "const disabled",
          "const range",
          "const vertical",
          "const rtl",
          "const { setTouched",
          "const thumbRef",
          "const inputRef",
          "const setFocused",
          "const restoringFocusVisibleRef",
          "const handleFocusProp",
          "const handleBlurProp",
          "const defaultInputId",
        );
        body.replace(
          "const inputId",
          "const inputId = idProp ?? (isRange ? id : (labelableId ?? id));",
        );
        body.replace(
          "const thumbMetadata",
          "const metadata = React.useMemo(() => ({ inputId }), [inputId]);",
        );
        body.replace(
          "const { ref",
          "const { ref, index: listIndex } = useCompositeListItem({ metadata, guess: true });",
        );
        body.replace("const index", "const index = isRange ? (indexProp ?? listIndex) : 0;");
        body.replace(
          "const last",
          `const value = root.values[index];

const setView = React.useCallback(
    (host: HTMLElement | null) => {
      if (view.current && view.current !== host) focus.detachThumb(view.current);
      view.current = host;
    },
    [focus],
  );

React.useLayoutEffect(() => {
    if (view.current) focus.updateThumb(view.current, index, !disabled && value != null);
  });

const { orientation, min, max, step, largeStep, minStepsBetweenValues } = root;

const [size, setSize] = React.useState({ width: 0, height: 0 });

const vertical = orientation === "vertical";

const axisSize = vertical ? size.height : size.width;

const controlSize = vertical ? layout?.height : layout?.width;

const percent = value === undefined ? 0 : valueToPercent(value, min, max);

const position =
    root.inset && controlSize
      ? getThumbPosition(percent, controlSize, axisSize, true)
      : (\`\${percent}%\` as const);

React.useLayoutEffect(() => {
    if (index < 0) return undefined;
    registerThumb(index, { ...size, disabled });
    return () => registerThumb(index);
  }, [index, registerThumb, size, disabled]);

const distance = step * minStepsBetweenValues;

const lower = root.values[index - 1] == null ? min : root.values[index - 1] + distance;

const upper = root.values[index + 1] == null ? max : root.values[index + 1] - distance;`,
        );
        body.remove(
          "const thumbValue",
          "const thumbValuePercent",
          "const [ positionPercent",
          "const isHydrating",
          "const safeLastUsedThumbIndex",
          "const appliedInsetRef",
          "const getInsetPosition",
          "useIsoLayoutEffect ( ( ) => { if ( inset",
          "useIsoLayoutEffect ( ( ) => { if ( !",
          "const startEdge",
          "const crossOffsetProperty",
          "let zIndex",
          "if ( range )",
          "let thumbStyle",
          "if ( ! inset",
          "let cssWritingMode",
          "if ( vertical )",
        );
        body.replace(
          "const ariaLabel",
          "const ariaLabel = getAriaLabel?.(index) ?? ariaLabelProp;",
        );
        body.replace(
          "const inputProps",
          `const formatLocale = useFormatLocale(root.locale);
    const formatted = formatNumber(value, formatLocale, root.format);

const defaultText =
    root.values.length === 2
      ? \`\${formatted} \${index === 0 ? "start" : "end"} range\`
      : root.format
        ? formatted
        : undefined;

const thumbStyle: ViewStyle = {
    display: hidden ? "none" : undefined,
    position: "absolute",
    ...(vertical
      ? {
          bottom: position,
          start: "50%",
          transform: [
            { translateY: axisSize / 2 },
            { translateX: ((direction === "rtl" ? 1 : -1) * size.width) / 2 },
          ],
        }
      : {
          start: position,
          top: "50%",
          transform: [
            { translateX: ((direction === "rtl" ? 1 : -1) * axisSize) / 2 },
            { translateY: -size.height / 2 },
          ],
        }),
    // Android orders focus by child order, and Fabric reorders children by zIndex. Overlapping
    // thumbs would then lose their Tab order, so raise the last used thumb with an invisible elevation.
    ...(Platform.OS === "android"
      ? root.lastUsedThumbIndex === index
        ? { elevation: 1, shadowColor: "transparent" }
        : {}
      : { zIndex: root.lastUsedThumbIndex === index ? 1 : undefined }),
  };

function stepValue(amount: number, offset: number) {
    const rounded = amount === step ? roundValueToStep(value, step, min) : value;
    const precision = Math.max(
      getDecimalPrecision(amount),
      getDecimalPrecision(rounded),
      getDecimalPrecision(min),
    );
    return clamp(Number((rounded + amount * offset).toFixed(precision)), min, max);
  }

const props: ViewProps & {
    id?: string;
    "data-index"?: string;
    "aria-valuetext"?: string;
    "aria-describedby"?: string;
  } = {
    id: inputId,
    "data-index": index >= 0 ? String(index) : undefined,
    accessible: true,
    focusable: !disabled,
    accessibilityRole: "adjustable",
    accessibilityState: { disabled },
    accessibilityActions: disabled ? [] : [{ name: "increment" }, { name: "decrement" }],
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy ?? (ariaLabel == null ? root.labelId : undefined),
    "aria-describedby": elementProps["aria-describedby"],
    accessibilityValue: {
      min: lower,
      max: upper,
      now: value,
      text: getAriaValueText
        ? getAriaValueText(formatted, value, index)
        : (ariaValueTextProp ?? defaultText),
    },
    style: thumbStyle,
    onLayout(event) {
      const { width, height } = event.nativeEvent.layout;
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    },
    onFocus(event) {
      if (disabled || isNativeEventPrevented(event)) return;
      root.setActive(index);
      focus.focusThumb(view.current);
    },
    onBlur(event) {
      if (disabled || isNativeEventPrevented(event)) return;
      focus.blurThumb(view.current);
    },
    onAccessibilityAction(event) {
      const { actionName } = event.nativeEvent;
      if (disabled || isNativeEventPrevented(event) || value == null) return;
      let next: number;
      if (actionName === "setProgress" && "progress" in event.nativeEvent) {
        const { progress } = event.nativeEvent;
        if (typeof progress !== "number" || !Number.isFinite(progress)) return;
        next = clamp(roundValueToStep(progress, step, min), lower, upper);
      } else if (actionName === "increment" || actionName === "decrement") {
        next = stepValue(step, actionName === "increment" ? 1 : -1);
      } else {
        return;
      }
      root.handleInputChange(next, index, event as unknown as React.ChangeEvent);
    },
    onKeyDown(event) {
      if (disabled || isNativeEventPrevented(event) || value == null) return;
      const { key, shiftKey, altKey, ctrlKey, metaKey } = event.nativeEvent;
      if (altKey || ctrlKey || metaKey) return;
      const rtlSign = direction === "rtl" ? -1 : 1;
      const amount = shiftKey ? largeStep : step;
      let next: number;
      switch (key) {
        case "ArrowRight":
          next = stepValue(amount, rtlSign);
          break;
        case "ArrowLeft":
          next = stepValue(amount, -rtlSign);
          break;
        case "ArrowUp":
          next = stepValue(amount, 1);
          break;
        case "ArrowDown":
          next = stepValue(amount, -1);
          break;
        case "PageUp":
          next = stepValue(largeStep, 1);
          break;
        case "PageDown":
          next = stepValue(largeStep, -1);
          break;
        case "Home":
          next = lower;
          break;
        case "End":
          next = upper;
          break;
        default:
          return;
      }
      event.preventDefault();
      event.stopPropagation();
      root.handleInputChange(next, index, {
        key,
        nativeEvent: event.nativeEvent,
      } as unknown as React.KeyboardEvent);
    },
  };

const state: SliderThumbState = {
    ...root.state,
    disabled,
    dragging: root.dragging && root.active === index,
    index,
    value,
    // Ending a track gesture clears the active index while the host can keep input focus.
    focused: root.state.focused &&
      (root.active === -1 ? focus.isThumbFocused(view.current) : root.active === index),
  };`,
        );
        body.remove("const mergedInputRef", "const element");
        body.replace(
          "return",
          `const registration = useNativeSliderThumbRegistration(
    view,
    !disabled && value != null,
    hasNativeSliderControl && !disabled &&
      (value == null || (elementProps.tabIndex != null && elementProps.tabIndex < 0)),
    !render,
    !disabled && state.valid === false,
  );

const element = useRenderElement("div", componentProps, {
    ref: [forwardedRef, ref, inputRef, setView],
    state,
    props: [props, elementProps],
    stateAttributesMapping: sliderStateAttributesMapping,
  });

return (
  <>
    {element}
    {registration}
  </>
);`,
        );
      }
      module.remove(
        "export interface ThumbMetadata",
        "export interface SliderThumbState",
        "export interface SliderThumbProps",
      );
    });
  },
});
