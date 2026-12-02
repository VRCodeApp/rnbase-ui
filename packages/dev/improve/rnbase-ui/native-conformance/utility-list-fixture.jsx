import * as React from "react";
import { screen } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";

const hosts = new Map();
const queryRefs = new WeakMap();

export function compareFixtureHostOrder(node, other, registeredHosts = hosts) {
  if (other === node) return 0;
  let order;
  try {
    order = screen.container
      .queryAll((item) => registeredHosts.has(item.props.testID), { includeHidden: true })
      .map((item) => item.props.testID);
  } catch {
    // The native renderer publishes its screen after the initial commit.
    return 1;
  }
  const a = order.indexOf(node.props?.testID);
  const b = order.indexOf(other.props?.testID);
  if (a < 0 || b < 0) return 1;
  return a < b ? 4 : 2;
}
export function nativeListRef(node) {
  const registered = queryRefs.get(node) ?? hosts.get(node.props.testID);
  if (!registered) throw new Error(`Missing list ref for ${node.props.testID}`);
  queryRefs.set(node, registered);
  return registered;
}

function nativeText(children) {
  return React.Children.toArray(children)
    .map((child) => (React.isValidElement(child) ? nativeText(child.props.children) : child))
    .join("");
}

export function mergeFixtureRefs(...refs) {
  return (host) => {
    const cleanup = refs.map((ref) => {
      if (typeof ref === "function") {
        const result = ref(host);
        return typeof result === "function" ? result : () => ref(null);
      }
      if (ref) ref.current = host;
      return () => {
        if (ref) ref.current = null;
      };
    });
    return () => cleanup.forEach((release) => release());
  };
}

export function useRefWithInit(initializer) {
  const ref = React.useRef(null);
  if (ref.current === null) ref.current = initializer();
  return ref;
}

export function NativeListHost({ ref, children, fixtureHost = "view", ...props }) {
  const testID = props["data-testid"] ?? props.testID;
  const registered = React.useCallback(
    (node) => {
      if (!node) return;
      if (testID) hosts.set(testID, node);
      Object.defineProperties(node, {
        textContent: {
          configurable: true,
          get() {
            return nativeText(node.props.children);
          },
        },
        isConnected: { configurable: true, writable: true, value: true },
        compareDocumentPosition: {
          configurable: true,
          value(other) {
            return compareFixtureHostOrder(node, other);
          },
        },
      });
      const detach = mergeFixtureRefs(ref)(node);
      return () => {
        if (testID && hosts.get(testID) === node) hosts.delete(testID);
        node.isConnected = false;
        detach();
      };
    },
    [ref, testID],
  );
  const Host = fixtureHost === "button" ? Pressable : fixtureHost === "text" ? Text : View;
  const content =
    Host === Text
      ? children
      : React.Children.map(children, (child) =>
          typeof child === "string" || typeof child === "number" ? <Text>{child}</Text> : child,
        );
  return (
    <Host {...props} testID={testID} ref={registered}>
      {content}
    </Host>
  );
}
