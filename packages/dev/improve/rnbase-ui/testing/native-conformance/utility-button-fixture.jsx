import * as React from "react";
import { fireEvent } from "@testing-library/react-native";
import { host } from "@rnbase-ui/react/host";
import { mergeFixtureRefs } from "#utility-list-fixture";

const hosts = {
  a: host("a"),
  button: host("button"),
  div: host("div"),
  span: host("span"),
};
const refs = new Map();
let focused;

export function NativeButtonHost({ tag, ref, testID = "use-button-probe", ...props }) {
  const Host = hosts[tag];
  const register = React.useCallback(
    (node) => {
      if (!node) return;
      refs.set(testID, node);
      return () => {
        refs.delete(testID);
        if (focused === node) focused = undefined;
      };
    },
    [testID],
  );
  const merged = React.useMemo(() => mergeFixtureRefs(ref, register), [ref, register]);
  return <Host {...props} testID={testID} ref={merged} />;
}

export function nativeButtonRef(node) {
  const instance = refs.get(node.props.testID);
  if (!instance || typeof instance.focus !== "function") {
    throw new Error("Expected a native button host ref with a focus method");
  }
  return instance;
}

export function hasButtonFixtureFocus(node) {
  return focused === nativeButtonRef(node);
}

export async function nativeButtonFocus(node) {
  const instance = nativeButtonRef(node);
  expect(node.props.focusable).not.toBe(false);
  // RN's Jest ref provides the method, while the fixture delivers the platform focus event.
  instance.focus();
  focused = instance;
  if (node.props.onFocus) {
    await fireEvent(node, "focus", { nativeEvent: { target: instance }, target: instance });
  }
}

export async function nativeButtonBlur(node) {
  const instance = nativeButtonRef(node);
  instance.blur?.();
  focused = undefined;
  await fireEvent(node, "blur", { nativeEvent: { target: instance }, target: instance });
}

export async function nativeButtonKey(node, phase, fields) {
  const instance = nativeButtonRef(node);
  const event = {
    ...fields,
    type: phase.toLowerCase(),
    target: instance,
    currentTarget: instance,
    nativeEvent: { ...fields, target: instance },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    stopPropagation: jest.fn(),
  };
  await fireEvent(node, phase, event);
  return event;
}

export async function nativeButtonKeyGesture(node, key) {
  const fields = { key: key === "Space" ? " " : key };
  await nativeButtonKey(node, "keyDown", fields);
  await nativeButtonKey(node, "keyUp", fields);
}
