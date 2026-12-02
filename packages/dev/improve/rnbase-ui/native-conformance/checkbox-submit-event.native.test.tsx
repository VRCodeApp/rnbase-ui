import * as React from "react";
import { findNodeHandle, type GestureResponderEvent } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Form } from "@rnbase-ui/react/form";

// Replace the view manager boundary. The package mounts and dispatches its real key scope.
jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const scopeName = "RnbaseHardwareKeyScope";
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  function Scope(props: object) {
    return react.createElement(native.View, { ...props, testID: "hardware-key-scope" });
  }
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android" };
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === scopeName || native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: string) =>
            name === scopeName
              ? { NativeProps: { menuBindings: "Array" } }
              : native.UIManager.getViewManagerConfig(name),
        };
      }
      if (property === "requireNativeComponent") {
        return (name: string) => (name === scopeName ? Scope : native.requireNativeComponent(name));
      }
      if (property === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          if (!tags.has(host)) tags.set(host, ++nextTag);
          return tags.get(host);
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

// Fabric's SyntheticEvent assigns the phase queries on the event and implements
// preventDefault, stopPropagation and persist on its prototype.
class NativeCarrier {
  bubbles = true;
  cancelable = true;
  eventPhase = 2;
  isTrusted = true;
  timeStamp = 321;
  defaultPrevented = false;
  isDefaultPrevented = () => false;
  isPropagationStopped = () => false;

  constructor(
    readonly type: string,
    readonly nativeEvent: { preventDefault: () => void; stopPropagation: () => void },
    readonly target: unknown,
    public currentTarget: unknown = target,
  ) {}

  preventDefault() {
    this.defaultPrevented = true;
    this.nativeEvent.preventDefault();
    this.isDefaultPrevented = () => true;
  }
  stopPropagation() {
    this.nativeEvent.stopPropagation();
    this.isPropagationStopped = () => true;
  }
  persist() {
    this.isPersistent = () => true;
  }
  isPersistent() {
    return false;
  }
}

describe("native submitter click event", () => {
  describe.each(["ordinary press", "direct Enter", "bridged Enter"] as const)("%s", (carrier) => {
    it.each(["uncanceled", "onPress veto", "onClick veto"] as const)(
      "keeps the activation separate from the key phase (%s)",
      async (veto) => {
        const form = React.createRef<React.ComponentRef<typeof Form>>();
        const checkbox = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
        const button = React.createRef<React.ComponentRef<typeof Button>>();
        const sequence: string[] = [];
        const ordinary = carrier === "ordinary press";
        const bridged = carrier === "bridged Enter";
        let native: NativeCarrier["nativeEvent"];

        function inspect(callback: "onPress" | "onClick", event: GestureResponderEvent) {
          sequence.push(callback);
          const stoppedBefore = event.isPropagationStopped();
          event.stopPropagation?.();
          event.persist?.();
          if (`${callback} veto` === veto) event.preventDefault();
          return {
            type: event.type,
            target: event.target === button.current,
            currentTarget: event.currentTarget === button.current,
            native: (event.nativeEvent as object) === native,
            timeStamp: event.timeStamp,
            persist: typeof event.persist,
            stoppedBefore,
            stopped: event.isPropagationStopped(),
            canceled: event.isDefaultPrevented(),
            defaultPrevented: event.defaultPrevented,
          };
        }
        const press = jest.fn((event: GestureResponderEvent) => inspect("onPress", event));
        const click = jest.fn((event: GestureResponderEvent) => inspect("onClick", event));
        const submit = jest.fn((event: Parameters<NonNullable<Form.Props["onSubmit"]>>[0]) => {
          sequence.push("submit");
          return (
            (event.currentTarget as unknown) === form.current &&
            (event.nativeEvent as Event & { submitter?: unknown }).submitter === button.current
          );
        });
        const formKey = jest.fn((event: Parameters<NonNullable<Form.Props["onKeyDown"]>>[0]) => {
          sequence.push("form key");
          return {
            type: event.type,
            target: event.target === checkbox.current,
            currentTarget: event.currentTarget === form.current,
            native: (event.nativeEvent as object) === native,
            stopped: event.isPropagationStopped(),
            canceled: event.isDefaultPrevented(),
          };
        });
        await render(
          <Form ref={form} onSubmit={submit} onKeyDown={formKey} testID="form">
            <Checkbox.Root
              ref={checkbox}
              name="choice"
              onKeyDown={() => {
                sequence.push("checkbox key");
              }}
            />
            <Button ref={button} type="submit" onPress={press} onClick={click}>
              Submit
            </Button>
          </Form>,
        );

        const checkboxHost = screen.getByRole("checkbox");
        const dispatchType = ordinary ? "click" : bridged ? "hardwareKey" : "keydown";
        const nativeMethods = { preventDefault: jest.fn(), stopPropagation: jest.fn() };
        native = Object.freeze({
          ...nativeMethods,
          ...(ordinary
            ? { target: findNodeHandle(button.current), timestamp: 321 }
            : { key: "Enter", repeat: false, focusedTag: findNodeHandle(checkbox.current) }),
        });
        const source = new NativeCarrier(
          dispatchType,
          native,
          ordinary ? button.current : checkbox.current,
        );
        if (ordinary) {
          // Pressable forwards its non-pointer native click through onPress and onClick.
          await fireEvent(screen.getByRole("button"), "click", source);
        } else {
          await fireEvent(checkboxHost, "focus", { nativeEvent: {} });
          await act(async () => {
            if (bridged) {
              screen
                .getByTestId("hardware-key-scope", { includeHiddenElements: true })
                .props.onHardwareKey(source);
            } else {
              checkboxHost.props.onKeyDown(source);
              source.currentTarget = form.current;
              screen.getByTestId("form").props.onKeyDown(source);
            }
            source.currentTarget = null;
          });
          expect(formKey.mock.results).toEqual([
            {
              type: "return",
              value: {
                type: "keydown",
                target: true,
                currentTarget: true,
                native: true,
                stopped: false,
                canceled: false,
              },
            },
          ]);
          expect(source.type).toBe(dispatchType);
          expect(source.isPropagationStopped()).toBe(false);
          expect(source.defaultPrevented).toBe(false);
          expect(source.isDefaultPrevented()).toBe(false);
          expect(nativeMethods.preventDefault).not.toHaveBeenCalled();
          expect(nativeMethods.stopPropagation).not.toHaveBeenCalled();
          expect(checkboxHost).not.toBeChecked();
        }

        const event = {
          type: "click",
          target: true,
          currentTarget: true,
          native: true,
          timeStamp: 321,
          persist: "function",
          stopped: true,
        };
        expect(press.mock.results).toEqual([
          {
            type: "return",
            value: {
              ...event,
              stoppedBefore: false,
              canceled: veto === "onPress veto",
              defaultPrevented: veto === "onPress veto",
            },
          },
        ]);
        if (veto === "onPress veto") {
          expect(click).not.toHaveBeenCalled();
        } else {
          expect(click.mock.results).toEqual([
            {
              type: "return",
              value: {
                ...event,
                stoppedBefore: true,
                canceled: veto === "onClick veto",
                defaultPrevented: veto === "onClick veto",
              },
            },
          ]);
        }
        expect(submit.mock.results).toEqual(
          veto === "uncanceled" ? [{ type: "return", value: true }] : [],
        );
        expect(sequence).toEqual([
          ...(ordinary ? [] : ["checkbox key", "form key"]),
          "onPress",
          ...(veto === "onPress veto" ? [] : ["onClick"]),
          ...(veto === "uncanceled" ? ["submit"] : []),
        ]);
      },
    );
  });
});
