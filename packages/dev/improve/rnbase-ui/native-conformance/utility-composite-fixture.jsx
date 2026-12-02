import * as React from "react";
import { CompositeItem } from "@rnbase-ui/react/internals/composite";
import { fireEvent, screen } from "@testing-library/react-native";
import { compareFixtureHostOrder } from "#utility-list-fixture";

const hosts = new Map();
const includeHidden = { includeHiddenElements: true };
let focusedHost;

export function nativeCompositeRef(node) {
  const host = hosts.get(node.props.testID);
  if (!host) {
    throw new Error(`Missing composite ref for ${node.props.testID}`);
  }
  return host;
}

export function NativeCompositeItem(props) {
  const id = props["data-testid"] ?? props.testID;
  const registerHost = React.useCallback(
    (host) => {
      if (!id || !host) return;
      hosts.set(id, host);
      // Jest's RN host ref mocks the imperative method without delivering a focus event.
      const originalFocus = Object.getOwnPropertyDescriptor(host, "focus");
      const originalOrder = Object.getOwnPropertyDescriptor(host, "compareDocumentPosition");
      Object.defineProperty(host, "compareDocumentPosition", {
        configurable: true,
        value: (other) => compareFixtureHostOrder(host, other, hosts),
      });
      Object.defineProperty(host, "focus", {
        configurable: true,
        value: () => {
          if (focusedHost === host) return;
          const node = screen.getByTestId(id, includeHidden);
          focusedHost = host;
          node.props.onFocus?.({
            target: host,
            currentTarget: host,
            nativeEvent: { target: host },
          });
        },
      });
      return () => {
        if (focusedHost === host) focusedHost = undefined;
        if (hosts.get(id) === host) hosts.delete(id);
        if (originalFocus) Object.defineProperty(host, "focus", originalFocus);
        else delete host.focus;
        if (originalOrder) Object.defineProperty(host, "compareDocumentPosition", originalOrder);
        else delete host.compareDocumentPosition;
      };
    },
    [id],
  );
  return <CompositeItem {...props} refs={[...(props.refs ?? []), registerHost]} />;
}

export function hasCompositeFocus(node) {
  return focusedHost === nativeCompositeRef(node);
}

export async function compositeKeyDown(node, fields, nativeOnly = false) {
  const target = nativeCompositeRef(node);
  const event = {
    ...(nativeOnly ? {} : fields),
    target,
    nativeEvent: { ...fields, target },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation: jest.fn(),
  };
  await fireEvent(node, "keyDown", event);
  return !event.defaultPrevented;
}
