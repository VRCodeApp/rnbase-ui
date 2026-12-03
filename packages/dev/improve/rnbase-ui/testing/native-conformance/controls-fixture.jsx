import * as React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";
import { OTPField } from "@rnbase-ui/react/otp-field";
import { Slider } from "@rnbase-ui/react/slider";
import { nativeChangeText, nativeKeyPress } from "#fixture";

export async function readNumberFieldValue(text, locale, format) {
  const field = await render(
    <NumberField.Root locale={locale} format={format} allowOutOfRange>
      <NumberField.Input testID="number" />
    </NumberField.Root>,
  );
  try {
    const input = field.getByTestId("number");
    await nativeChangeText(input, text);
    return input.props.accessibilityValue.now ?? null;
  } finally {
    await field.unmount();
  }
}

export async function canReadNumberFieldDigit(text) {
  return (await readNumberFieldValue(text)) !== null;
}

export async function readNumberFieldValues(texts, locale, format) {
  let value;
  const field = await render(
    <NumberField.Root
      locale={locale}
      format={format}
      allowOutOfRange
      onValueChange={(next) => {
        value = next;
      }}
    >
      <NumberField.Input testID="number" />
    </NumberField.Root>,
  );
  try {
    const input = field.getByTestId("number");
    let parsed;
    await act(() => {
      // Deliver the independent vectors in one batch to avoid remounting the input for each.
      parsed = texts.map((text, index) => {
        value = null;
        input.props.onChange({ nativeEvent: { text, eventCount: index + 1 } });
        return value;
      });
    });
    return parsed;
  } finally {
    await field.unmount();
  }
}

export async function forEachControlVector(values, check) {
  for (const value of values) await check(value);
}

async function readSteppedNumber(value, step, options, small) {
  let startingValue = Number.isFinite(step) ? value - step : 0;
  let scrubDelta;
  const reached = startingValue + step;
  if (reached !== value && !(Number.isNaN(reached) && Number.isNaN(value))) {
    // A fractional drag can reach an exact candidate between representable whole-step sums.
    // Scrubbing scales the distance before the stepper's direction-aware snap runs.
    const direction = Math.sign(step);
    startingValue = Math.sign(value) === direction ? 0 : 2 * value;
    scrubDelta = direction * Math.abs(value / step);
    if (startingValue + scrubDelta * Math.abs(step) !== value) {
      throw new Error(
        `Native stepping cannot reproduce ${value} from ${startingValue} and ${step}`,
      );
    }
  }
  const field = await render(
    <NumberField.Root
      {...options}
      defaultValue={startingValue}
      step={Math.abs(step)}
      smallStep={Math.abs(step)}
    >
      <NumberField.Input testID="number" />
      {scrubDelta !== undefined && <NumberField.ScrubArea testID="scrub" pixelSensitivity={0} />}
    </NumberField.Root>,
  );
  try {
    const input = field.getByTestId("number");
    if (scrubDelta === undefined) {
      await nativeKeyPress(input, { key: step < 0 ? "ArrowDown" : "ArrowUp", altKey: small });
    } else {
      const scrub = field.getByTestId("scrub");
      const contact = (pageX) => {
        const touch = { identifier: 1, pageX, pageY: 0 };
        return { nativeEvent: { ...touch, touches: [touch], altKey: small } };
      };
      await fireEvent(scrub, "responderGrant", contact(Math.max(0, -scrubDelta)));
      await fireEvent(scrub, "responderMove", contact(Math.max(0, scrubDelta)));
    }
    return input.props.accessibilityValue.now ?? null;
  } finally {
    await field.unmount();
  }
}

export function readRoundedNumber(value, format) {
  return readSteppedNumber(value, value || 1, { format, min: -Infinity, max: Infinity }, false);
}

export async function readValidatedNumber(value, options) {
  const { step, minWithDefault, maxWithDefault, format, snapOnStep, small, clamp } = options;
  const props = {
    min: minWithDefault === Number.MIN_SAFE_INTEGER ? undefined : minWithDefault,
    max: maxWithDefault === Number.MAX_SAFE_INTEGER ? undefined : maxWithDefault,
    format,
    snapOnStep,
    allowOutOfRange: !clamp,
  };
  if (value !== null && step !== undefined) {
    return readSteppedNumber(value, step, props, small);
  }
  const field = await render(
    <NumberField.Root {...props}>
      <NumberField.Input testID="number" />
    </NumberField.Root>,
  );
  try {
    const input = field.getByTestId("number");
    const [mantissa, exponent = "0"] = String(value).split("e");
    const inputNumber =
      format?.style === "percent" ? Number(`${mantissa}e${Number(exponent) + 2}`) : value;
    const text = inputNumber?.toLocaleString("en-US", {
      useGrouping: false,
      maximumFractionDigits: 100,
    });
    await nativeChangeText(input, value === null ? "" : text);
    return input.props.accessibilityValue.now ?? null;
  } finally {
    await field.unmount();
  }
}

async function readOTP({ defaultValue, length, validationType, normalizeValue }, edit) {
  const field = await render(
    <OTPField.Root
      defaultValue={defaultValue}
      length={length}
      validationType={validationType}
      normalizeValue={normalizeValue}
    >
      {Array.from({ length }, (_, index) => (
        <OTPField.Input key={index} testID={`slot-${index}`} />
      ))}
    </OTPField.Root>,
  );
  try {
    if (edit) await nativeChangeText(field.getByTestId(`slot-${edit.index}`), edit.text);
    return field
      .getAllByTestId(/^slot-/)
      .map((slot) => slot.props.value)
      .join("");
  } finally {
    await field.unmount();
  }
}

export function stripNativeOTPWhitespace(text) {
  return readOTP({ defaultValue: text ?? undefined, length: 6, validationType: "none" });
}

export function readNormalizedOTP(text, length, validationType, normalizeValue) {
  return readOTP({ defaultValue: text ?? undefined, length, validationType, normalizeValue });
}

export function readReplacedOTP(defaultValue, index, text, length, validationType, normalizeValue) {
  return readOTP({ defaultValue, length, validationType, normalizeValue }, { index, text });
}

export function readRemovedOTP(defaultValue, index) {
  return readOTP({ defaultValue, length: defaultValue.length }, { index, text: "" });
}

async function observeSlider(defaultValue, props, interact) {
  const values = Array.isArray(defaultValue) ? defaultValue : [defaultValue];
  let changedThumb;
  const field = await render(
    <Slider.Root
      defaultValue={defaultValue}
      {...props}
      onValueChange={(_value, details) => {
        changedThumb = details.activeThumbIndex;
      }}
    >
      <Slider.Control testID="control">
        {values.map((_, index) => (
          <Slider.Thumb index={index} key={index} />
        ))}
      </Slider.Control>
    </Slider.Root>,
  );
  try {
    const thumbs = field.getAllByRole("adjustable");
    await interact(field.getByTestId("control"), thumbs);
    const nextValues = thumbs.map((thumb) => thumb.props.accessibilityValue.now);
    return {
      value: Array.isArray(defaultValue) ? nextValues : nextValues[0],
      thumbIndex: changedThumb,
    };
  } finally {
    await field.unmount();
  }
}

export async function readSliderInput(next, index, min, max, range, values) {
  const delta = next - values[index];
  const result = await observeSlider(
    range ? values : values[0],
    { min, max, largeStep: Math.abs(delta) },
    async (_control, thumbs) => {
      await fireEvent(thumbs[index], "keyDown", {
        nativeEvent: { key: delta < 0 ? "ArrowLeft" : "ArrowRight", shiftKey: true },
        preventDefault() {},
        stopPropagation() {},
      });
    },
  );
  return result.value;
}

// Make the gesture's local coordinates real control coordinates, including touches past either end.
async function dragSlider(values, index, next, props) {
  const { min, max } = props;
  const width = 1000;
  const left = 300;
  const touch = (value) => {
    const x = ((value - min) * width) / (max - min);
    return {
      nativeEvent: { locationX: x, locationY: 10, pageX: left + x, pageY: 20, identifier: 1 },
    };
  };
  return observeSlider(values, props, async (control) => {
    await fireEvent(control, "layout", {
      nativeEvent: { layout: { x: left, y: 10, width, height: 20 } },
    });
    const start = Array.isArray(values) ? values[index] : values;
    await fireEvent(control, "responderGrant", touch(start));
    await fireEvent(control, "responderMove", touch(next));
    await fireEvent(control, "responderRelease", touch(next));
  });
}

export async function readPushedSliderValues(values, index, next, min, max, step, distance) {
  const result = await dragSlider(values, index, next, {
    min,
    max,
    step,
    minStepsBetweenValues: distance / step,
    thumbCollisionBehavior: "push",
  });
  return result.value;
}

export async function readSliderCollision(
  behavior,
  values,
  current,
  initial,
  index,
  next,
  min,
  max,
  step,
  minStepsBetweenValues,
) {
  if ((current && current !== values) || (initial && initial !== values)) {
    throw new Error("A changing range must be driven through a continuous native gesture");
  }
  const result = await dragSlider(values, index, next, {
    min,
    max,
    step,
    minStepsBetweenValues,
    thumbCollisionBehavior: behavior,
  });
  return { ...result, didSwap: result.thumbIndex !== index };
}

export async function readRoundedSliderValue(value, step, min) {
  const result = await dragSlider(min, 0, value, { min, max: 100, step });
  return result.value;
}

export function horizontalSliderLayout(width = 100) {
  return { x: 0, y: 0, width, height: 10 };
}

export function sliderLayout(x, y, width, height) {
  return { x, y, width, height };
}

export function createNativeSliderGesture() {
  const layouts = new WeakMap();
  async function layout(element, rectangle) {
    layouts.set(element, rectangle);
    await fireEvent(element, "layout", { nativeEvent: { layout: rectangle } });
  }
  return {
    layout,
    async layoutHorizontalThumbs() {
      const control = screen.getByTestId("control");
      const track = layouts.get(control);
      for (const thumb of within(control).getAllByRole("adjustable")) {
        const style = StyleSheet.flatten(thumb.props.style);
        if (
          !track ||
          typeof style.start !== "string" ||
          !style.start.endsWith("%") ||
          typeof style.top !== "string" ||
          !style.top.endsWith("%") ||
          typeof style.width !== "number" ||
          typeof style.height !== "number"
        ) {
          throw new Error("Expected a measured track and explicitly sized, centered native thumbs");
        }
        const x = (parseFloat(style.start) / 100) * track.width;
        const y = (parseFloat(style.top) / 100) * track.height;
        await layout(thumb, { x, y, width: style.width, height: style.height });
      }
    },
    async dispatch(name, { clientX = 0, clientY = 0, pointerId = 1 }) {
      const control = screen.getByTestId("control");
      const { x, y } = layouts.get(control);
      await fireEvent(control, name, {
        nativeEvent: {
          pageX: clientX,
          pageY: clientY,
          locationX: clientX - x,
          locationY: clientY - y,
          identifier: pointerId,
        },
      });
    },
  };
}

export async function incrementNativeSlider(thumb) {
  expect(thumb.props.accessibilityActions).toContainEqual({ name: "increment" });
  await fireEvent(thumb, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
}

export function pressSubmitFromLayout(element) {
  const event = {
    nativeEvent: {},
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
  };
  void fireEvent(element, "press", event);
  expect(event.defaultPrevented).toBe(true);
}

export function trackFormFocus() {
  const refs = new Map();
  const hosts = new WeakMap();
  const calls = jest.fn();
  return {
    calls,
    ref(key) {
      if (!refs.has(key)) {
        refs.set(key, (host) => {
          if (!host) return undefined;
          if (hosts.has(host)) throw new Error(`Focus targets share a host ref: ${key}`);
          hosts.set(host, key);
          // The Jest host has no Fabric tree traversal. Compare the current rendered hosts,
          // including after a reorder, to supply the contract exposed by the device.
          const needsHostOrder = typeof host.compareDocumentPosition !== "function";
          if (needsHostOrder) {
            host.compareDocumentPosition = (other) => {
              const otherKey = hosts.get(other);
              if (otherKey === undefined) return 1;
              const order = screen.container
                .queryAll((node) => refs.has(node.props.testID), { includeHidden: true })
                .map((node) => node.props.testID);
              const first = order.indexOf(key);
              const second = order.indexOf(otherKey);
              if (first === -1 || second === -1) return 1;
              return first < second ? 4 : first > second ? 2 : 0;
            };
          }
          // The preset places the same mock focus method on several host prototypes.
          // Observe each actual ref separately so siblings cannot overwrite one another's spy.
          const originalFocus = Object.getOwnPropertyDescriptor(host, "focus");
          Object.defineProperty(host, "focus", {
            configurable: true,
            value: () => calls(key),
          });
          return () => {
            if (originalFocus) Object.defineProperty(host, "focus", originalFocus);
            else delete host.focus;
            hosts.delete(host);
            if (needsHostOrder) delete host.compareDocumentPosition;
          };
        });
      }
      return refs.get(key);
    },
    expect(key, focused) {
      expect(refs.has(key)).toBe(true);
      if (focused) expect(calls).toHaveBeenLastCalledWith(key);
      else expect(calls.mock.lastCall?.[0]).not.toBe(key);
    },
  };
}

export async function setNativeViewportMetrics({ width, height, contentWidth, contentHeight }) {
  const viewport = screen.getByTestId("viewport");
  const [horizontal] = viewport.queryAll(
    (node) => node.props.horizontal === true && typeof node.props.onScroll === "function",
  );
  const event = {
    nativeEvent: {
      contentOffset: { x: 0, y: 0 },
      contentSize: { width: contentWidth, height: contentHeight },
      layoutMeasurement: { width, height },
    },
  };
  await fireEvent.scroll(viewport, event);
  await fireEvent.scroll(horizontal, event);
}

export function trackRadioHosts() {
  const hosts = new Map();
  const callbacks = new Map();
  return {
    ref(value) {
      if (!callbacks.has(value)) {
        callbacks.set(value, (host) => {
          if (host) hosts.set(value, host);
          else hosts.delete(value);
        });
      }
      return callbacks.get(value);
    },
    get(value) {
      const host = hosts.get(value);
      if (!host) throw new Error(`Radio ${value} has no mounted native host`);
      return host;
    },
    value(host) {
      return [...hosts].find(([, node]) => node === host)?.[0] ?? null;
    },
  };
}
