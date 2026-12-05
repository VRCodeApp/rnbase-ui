import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

type RadioHost = React.ComponentRef<typeof Radio.Root>;

const { collectionKeyEvent } = jest.requireActual<{
  collectionKeyEvent: (fields: {
    key: string;
    altKey?: boolean;
    ctrlKey?: boolean;
    metaKey?: boolean;
  }) => Pick<
    React.KeyboardEvent,
    "defaultPrevented" | "isDefaultPrevented" | "isPropagationStopped"
  >;
}>("#collection-fixture");

function observeHosts() {
  let focused: unknown = null;
  function target(testID: string) {
    const ref = React.createRef<RadioHost>();
    return {
      testID,
      ref,
      onFocus: jest.fn((event: { currentTarget: unknown }) => {
        focused = event.currentTarget;
      }),
      onBlur: jest.fn((event: { currentTarget: unknown }) => {
        if (focused === event.currentTarget) focused = null;
      }),
    };
  }
  return {
    first: target("first-radio"),
    second: target("second-radio"),
    outside: target("outside"),
    focused: () => focused,
  };
}

type Hosts = ReturnType<typeof observeHosts>;
type FocusTarget = Hosts["first"];

async function dispatchFocus(target: FocusTarget, name: "focus" | "blur") {
  const host = target.ref.current;
  expect(host).not.toBeNull();
  const observe = name === "focus" ? target.onFocus : target.onBlur;
  const calls = observe.mock.calls.length;
  // Fabric emits events on the individual host without a relatedTarget.
  const event = { nativeEvent: {}, target: host, currentTarget: host };
  const node = screen.getByTestId(target.testID);
  if (node.props.accessibilityState?.disabled) {
    // RNTL filters user-event dispatch on disabled hosts. Deliver a host event
    // directly to test the component's response when the platform sends one.
    await act(() => {
      if (name === "focus") node.props.onFocus(event);
      else node.props.onBlur(event);
    });
  } else {
    await fireEvent(node, name, event);
  }
  expect(observe).toHaveBeenCalledTimes(calls + 1);
  expect(observe.mock.lastCall?.[0].currentTarget === host).toBe(true);
}

function Radios({
  hosts,
  firstMounted = true,
  firstDisabled = false,
  defaultValue,
  validate,
}: {
  hosts: Hosts;
  firstMounted?: boolean;
  firstDisabled?: boolean;
  defaultValue?: string;
  validate?: Field.Root.Props["validate"];
}) {
  return (
    <Field.Root testID="field" validationMode={validate ? "onBlur" : undefined} validate={validate}>
      <RadioGroup defaultValue={defaultValue}>
        {firstMounted && (
          <Radio.Root key="first" value="a" disabled={firstDisabled} {...hosts.first} />
        )}
        <Radio.Root key="second" value="b" {...hosts.second} />
      </RadioGroup>
    </Field.Root>
  );
}

describe("<RadioGroup />", () => {
  async function prepareNavigation(onValueChange: jest.Mock, secondDisabled = false) {
    const hosts = observeHosts();
    await render(
      <Field.Root>
        <RadioGroup testID="group" onValueChange={onValueChange}>
          <Radio.Root value="a" {...hosts.first} />
          <Radio.Root value="b" {...hosts.second} disabled={secondDisabled} />
        </RadioGroup>
        <Button {...hosts.outside}>Outside</Button>
      </Field.Root>,
    );
    const first = hosts.first.ref.current!;
    const second = hosts.second.ref.current!;
    const firstRequest = jest.fn();
    const secondRequest = jest.fn();
    Object.defineProperty(first, "focus", { configurable: true, value: firstRequest });
    Object.defineProperty(second, "focus", { configurable: true, value: secondRequest });
    await dispatchFocus(hosts.first, "focus");
    const firstNode = screen.getByTestId(hosts.first.testID);
    return {
      hosts,
      firstNode,
      secondNode: screen.getByTestId(hosts.second.testID),
      group: screen.getByTestId("group"),
      firstRequest,
      secondRequest,
      arrow: async (modifiers: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean } = {}) => {
        const event = Object.assign(collectionKeyEvent({ key: "ArrowDown", ...modifiers }), {
          target: first,
          currentTarget: first,
        });
        await fireEvent(firstNode, "keyDown", event);
        return event;
      },
    };
  }

  it("requests focus and commits selection for a delivered arrow", async () => {
    const onValueChange = jest.fn();
    const { arrow, firstNode, secondNode, secondRequest, group } =
      await prepareNavigation(onValueChange);
    expect(group).not.toHaveProp("data-touched");
    expect(firstNode).not.toBeChecked();
    expect((await arrow()).isDefaultPrevented()).toBe(true);
    expect(secondRequest).toHaveBeenCalledTimes(1);
    expect(firstNode).not.toBeChecked();
    expect(secondNode).toBeChecked();
    expect(group).toHaveProp("data-touched", "");
    expect(onValueChange).toHaveBeenCalledWith("b", expect.anything());
  });

  describe("prop: onValueChange", () => {
    it("keeps selection and Field state unchanged when a delivered arrow change is canceled", async () => {
      const onValueChange = jest.fn((_, details: RadioGroup.ChangeEventDetails) =>
        details.cancel(),
      );
      const { arrow, firstNode, secondNode, secondRequest, group } =
        await prepareNavigation(onValueChange);
      expect((await arrow()).isDefaultPrevented()).toBe(true);
      expect(secondRequest).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        "b",
        expect.objectContaining({ isCanceled: true }),
      );
      expect(firstNode).not.toBeChecked();
      expect(secondNode).not.toBeChecked();
      expect(group).not.toHaveProp("data-touched");
      expect(group).not.toHaveProp("data-dirty");
      expect(group).not.toHaveProp("data-filled");
    });
  });

  describe("should manage arrow key navigation", () => {
    it.each(["metaKey", "ctrlKey", "altKey", "single"] as const)(
      "leaves a delivered ignored arrow unprevented and issues no focus request (%s)",
      async (scenario) => {
        const onValueChange = jest.fn();
        const { arrow, firstNode, secondRequest, firstRequest, hosts } = await prepareNavigation(
          onValueChange,
          scenario === "single",
        );
        expect(
          (await arrow(scenario === "single" ? {} : { [scenario]: true })).isDefaultPrevented(),
        ).toBe(false);
        expect(firstRequest).not.toHaveBeenCalled();
        expect(secondRequest).not.toHaveBeenCalled();
        expect(firstNode).not.toBeChecked();
        await dispatchFocus(hosts.first, "blur");
        await dispatchFocus(hosts.outside, "focus");
        await dispatchFocus(hosts.outside, "blur");
        await dispatchFocus(hosts.first, "focus");
        expect(firstNode).not.toBeChecked();
        expect(onValueChange).not.toHaveBeenCalled();
      },
    );
  });

  describe("Field", () => {
    describe("[data-focused] without a blur event", () => {
      it("is kept when a previously focused radio unmounts after focus moves to a sibling", async () => {
        const hosts = observeHosts();
        const { rerender } = await render(<Radios hosts={hosts} />);
        await dispatchFocus(hosts.first, "focus");
        await dispatchFocus(hosts.first, "blur");
        await dispatchFocus(hosts.second, "focus");
        const second = hosts.second.ref.current;
        expect(hosts.focused() === second).toBe(true);
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");

        await rerender(<Radios hosts={hosts} firstMounted={false} />);

        expect(hosts.first.ref.current).toBeNull();
        expect(hosts.second.ref.current === second).toBe(true);
        expect(hosts.focused() === second).toBe(true);
        expect(hosts.second.onBlur).not.toHaveBeenCalled();
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      });

      it("is not acquired when focus lands on a disabled radio", async () => {
        const hosts = observeHosts();
        await render(<Radios hosts={hosts} firstDisabled />);
        expect(screen.getByTestId("first-radio")).toBeDisabled();
        await dispatchFocus(hosts.first, "focus");
        expect(hosts.focused() === hosts.first.ref.current).toBe(true);
        expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
      });

      it("is not reacquired when a radio disabled while focused is refocused", async () => {
        const hosts = observeHosts();
        const { rerender } = await render(<Radios hosts={hosts} />);
        const first = hosts.first.ref.current;
        await dispatchFocus(hosts.first, "focus");
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");

        await rerender(<Radios hosts={hosts} firstDisabled />);
        expect(hosts.first.ref.current === first).toBe(true);
        expect(screen.getByTestId("field")).not.toHaveProp("data-focused");

        await dispatchFocus(hosts.first, "blur");
        await dispatchFocus(hosts.first, "focus");
        expect(hosts.focused() === first).toBe(true);
        expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
      });

      it("is reacquired when a radio that kept focus while disabled is re-enabled", async () => {
        const hosts = observeHosts();
        const { rerender } = await render(<Radios hosts={hosts} />);
        const first = hosts.first.ref.current;
        await dispatchFocus(hosts.first, "focus");

        await rerender(<Radios hosts={hosts} firstDisabled />);
        expect(hosts.first.ref.current === first).toBe(true);
        expect(hosts.focused() === first).toBe(true);
        expect(screen.getByTestId("field")).not.toHaveProp("data-focused");

        await rerender(<Radios hosts={hosts} />);
        expect(hosts.first.ref.current === first).toBe(true);
        expect(hosts.first.onFocus).toHaveBeenCalledTimes(1);
        expect(hosts.first.onBlur).not.toHaveBeenCalled();
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      });

      it("is reacquired when an arrow key moves focus from a disabled radio to an enabled sibling", async () => {
        const hosts = observeHosts();
        const { rerender } = await render(<Radios hosts={hosts} />);
        const first = hosts.first.ref.current!;
        const second = hosts.second.ref.current!;
        await dispatchFocus(hosts.first, "focus");
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");

        await rerender(<Radios hosts={hosts} firstDisabled />);
        expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
        // The RN Jest preset uses shared focus mocks. Observe the actual target instance.
        const firstRequest = jest.fn();
        const secondRequest = jest.fn();
        Object.defineProperty(first, "focus", { configurable: true, value: firstRequest });
        Object.defineProperty(second, "focus", { configurable: true, value: secondRequest });
        const event = Object.assign(collectionKeyEvent({ key: "ArrowDown" }), {
          target: first,
          currentTarget: first,
        });
        await act(() => screen.getByTestId(hosts.first.testID).props.onKeyDown(event));
        expect(firstRequest).not.toHaveBeenCalled();
        expect(secondRequest).toHaveBeenCalledTimes(1);
        expect(event.isDefaultPrevented()).toBe(true);
        expect(event.isPropagationStopped()).toBe(true);

        await dispatchFocus(hosts.first, "blur");
        await dispatchFocus(hosts.second, "focus");
        expect(hosts.focused() === second).toBe(true);
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      });

      it("clears the previous focus when the focused radio is replaced", async () => {
        const hosts = observeHosts();
        const { rerender } = await render(<Radios hosts={hosts} />);
        const previous = hosts.first.ref.current;
        await dispatchFocus(hosts.first, "focus");
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");

        await rerender(<Radios hosts={hosts} firstMounted={false} />);
        expect(hosts.first.ref.current).toBeNull();
        expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
        expect(hosts.first.onBlur).not.toHaveBeenCalled();

        await rerender(<Radios hosts={hosts} />);
        const replacement = hosts.first.ref.current;
        expect(replacement).not.toBeNull();
        expect(replacement === previous).toBe(false);
        expect(screen.getByTestId("field")).not.toHaveProp("data-focused");

        await dispatchFocus(hosts.first, "focus");
        expect(hosts.focused() === replacement).toBe(true);
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      });

      it.each(["sibling", "outside"] as const)(
        "keeps the destination after a disabled radio blurs to the %s",
        async (destination) => {
          jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
          try {
            const hosts = observeHosts();
            const validate = jest.fn((_value: unknown) => null);
            const example = (firstDisabled: boolean) => (
              <>
                <Radios
                  hosts={hosts}
                  firstDisabled={firstDisabled}
                  defaultValue="a"
                  validate={validate}
                />
                <Button {...hosts.outside}>Outside</Button>
              </>
            );
            const { rerender } = await render(example(false));
            const field = screen.getByTestId("field");
            await dispatchFocus(hosts.first, "focus");
            expect(field).toHaveProp("data-focused", "");

            await rerender(example(true));
            expect(field).not.toHaveProp("data-focused");
            const internal = destination === "sibling";
            const next = internal ? hosts.second : hosts.outside;
            await dispatchFocus(hosts.first, "blur");
            await dispatchFocus(next, "focus");
            await act(() => jest.advanceTimersByTime(16));
            expect(validate).toHaveBeenCalledTimes(internal ? 0 : 1);

            await rerender(example(false));
            expect(hosts.focused() === next.ref.current).toBe(true);
            expect(hosts.first.onFocus).toHaveBeenCalledTimes(1);
            expect(hosts.first.onBlur).toHaveBeenCalledTimes(1);
            if (internal) {
              expect(field).toHaveProp("data-focused", "");
              await dispatchFocus(hosts.second, "blur");
              await dispatchFocus(hosts.outside, "focus");
              await act(() => jest.advanceTimersByTime(16));
            }
            expect(field).not.toHaveProp("data-focused");
            expect(validate).toHaveBeenCalledTimes(1);
            expect(validate.mock.calls[0][0]).toBe("a");
          } finally {
            jest.useRealTimers();
          }
        },
      );
    });

    describe("prop: validationMode", () => {
      it("onBlur validates only when focus leaves the group", async () => {
        jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
        try {
          const hosts = observeHosts();
          const validate = jest.fn((value: unknown) => (value === "a" ? "error" : null));
          await render(
            <>
              <Field.Root testID="field" validationMode="onBlur" validate={validate}>
                <RadioGroup defaultValue="a" testID="group">
                  <Radio.Root value="a" {...hosts.first} />
                  <Radio.Root value="b" {...hosts.second} />
                </RadioGroup>
                <Field.Error testID="error" />
              </Field.Root>
              <Button {...hosts.outside}>Outside</Button>
            </>,
          );
          const group = screen.getByTestId("group");
          expect(group).toHaveProp("role", "radiogroup");
          await dispatchFocus(hosts.first, "focus");
          await dispatchFocus(hosts.first, "blur");
          await dispatchFocus(hosts.second, "focus");
          await act(() => jest.advanceTimersByTime(16));

          expect(validate).not.toHaveBeenCalled();
          expect(group).not.toHaveProp("data-invalid");
          expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
          expect(hosts.focused() === hosts.second.ref.current).toBe(true);

          await dispatchFocus(hosts.second, "blur");
          await dispatchFocus(hosts.outside, "focus");
          await act(() => jest.advanceTimersByTime(16));

          expect(validate).toHaveBeenCalledTimes(1);
          expect(validate.mock.calls[0][0]).toBe("a");
          expect(group).toHaveProp("data-invalid", "");
          expect(screen.getByTestId("error")).toHaveTextContent("error");
          expect(screen.getByTestId("field")).not.toHaveProp("data-focused");
          expect(hosts.focused() === hosts.outside.ref.current).toBe(true);
        } finally {
          jest.useRealTimers();
        }
      });
    });
  });
});
