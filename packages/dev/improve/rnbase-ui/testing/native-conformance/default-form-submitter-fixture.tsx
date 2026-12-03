import * as React from "react";
import { fireEvent, screen } from "@testing-library/react-native";
import type { Button } from "@rnbase-ui/react/button";

type ButtonHost = React.ComponentRef<typeof Button>;

export function trackSubmitterOrder() {
  const hostIds = new WeakMap<object, string>();
  const ids = new Set<string>();

  return function track(id: string) {
    ids.add(id);
    const ref = React.createRef<ButtonHost>();
    const attach: React.RefCallback<ButtonHost> = (host) => {
      ref.current = host;
      if (!host) return undefined;
      hostIds.set(host, id);
      const needsHostOrder = typeof host.compareDocumentPosition !== "function";
      if (needsHostOrder) {
        // The Jest host lacks Fabric traversal. Read order from the currently mounted tree.
        Object.defineProperty(host, "compareDocumentPosition", {
          configurable: true,
          value(other: object) {
            if (other === host) return 0;
            const order = screen.container
              .queryAll((node) => ids.has(node.props.testID))
              .map((node) => node.props.testID);
            const first = order.indexOf(id);
            const second = order.indexOf(hostIds.get(other));
            if (first < 0 || second < 0) return 1;
            return first < second ? 4 : 2;
          },
        });
      }
      return () => {
        if (ref.current === host) ref.current = null;
        hostIds.delete(host);
        if (needsHostOrder) Reflect.deleteProperty(host, "compareDocumentPosition");
      };
    };
    return { ref, attach };
  };
}

export async function enterForm(testID: string) {
  const checkbox = screen.getByTestId(testID);
  await fireEvent(checkbox, "focus", { nativeEvent: {} });
  const event = {
    key: "Enter",
    nativeEvent: { key: "Enter" },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
  };
  await fireEvent(checkbox, "keyDown", event);
  await fireEvent(checkbox, "keyUp", event);
}
