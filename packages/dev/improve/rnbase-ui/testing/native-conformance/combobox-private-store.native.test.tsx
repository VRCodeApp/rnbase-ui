/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Read the packed store and native form context used by the public entries. */
import * as React from "react";
import { act, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { View } from "react-native";
import { renderToString } from "react-dom/server";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Form } from "@rnbase-ui/react/form";
import type { ComboboxStore } from "../../../../../../npm/@rnbase-ui/react/dist/types/native/combobox/store.js";
import type { NativeFormContext as FormRegistration } from "../../../../../../npm/@rnbase-ui/react/dist/types/native/internals/form-context/NativeFormContext.native.js";
import {
  FormSnapshot,
  getRegistrations,
  renderChildren,
  type ObserveForm,
} from "#form-owner-fixture";
import { nativeEscape, nativePublicHost } from "#overlay-fixture";

const { useComboboxRootContext } = jest.requireActual<{
  useComboboxRootContext: () => ComboboxStore;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/combobox/root/ComboboxRootContext.js");

const { NativeFormContext } = jest.requireActual<{
  NativeFormContext: React.Context<FormRegistration | null>;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/internals/form-context/NativeFormContext.native.js",
);

function StoreProbe({ storeRef }: { storeRef: { current: ComboboxStore | null } }) {
  storeRef.current = useComboboxRootContext();
  return null;
}

function InlineOwnershipFixture({
  inline,
  storeRef,
  children,
  withPopupInput = true,
}: {
  inline: boolean;
  storeRef: { current: ComboboxStore | null };
  children?: React.ReactNode;
  withPopupInput?: boolean;
}) {
  return (
    <Autocomplete.Root items={["alpha", "beta"]} inline={inline} name="search">
      <StoreProbe storeRef={storeRef} />
      {children}
      <Autocomplete.Trigger testID="trigger" />
      <Autocomplete.Portal keepMounted>
        <Autocomplete.Positioner>
          <Autocomplete.Popup>
            {withPopupInput && <Autocomplete.Input testID="popup-input" />}
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}

function current<T>(ref: { current: T | null }): T {
  if (ref.current === null) throw new Error("The mounted context was not observed");
  return ref.current;
}

describe("combobox store synchronization", () => {
  it("publishes an inline transition in a single store transaction", async () => {
    const storeRef = { current: null as ComboboxStore | null };
    const { rerender } = await render(
      <InlineOwnershipFixture inline={false} storeRef={storeRef} />,
    );
    const store = current(storeRef);
    expect(store.state.inputInsidePopup).toBe(true);
    expect(store.state.inline).toBe(false);
    expect(store.state.inputOwnsFormValue).toBe(false);

    const snapshots: { inline: boolean; inputOwnsFormValue: boolean }[] = [];
    const unsubscribe = store.subscribe(({ inline, inputOwnsFormValue }) => {
      snapshots.push({ inline, inputOwnsFormValue });
    });
    try {
      await rerender(<InlineOwnershipFixture inline storeRef={storeRef} />);
    } finally {
      unsubscribe();
    }

    const changes = snapshots.filter(
      (snapshot, index) =>
        index === 0 ||
        snapshot.inline !== snapshots[index - 1].inline ||
        snapshot.inputOwnsFormValue !== snapshots[index - 1].inputOwnsFormValue,
    );
    expect(changes).toEqual([{ inline: true, inputOwnsFormValue: true }]);
    expect(storeRef.current).toBe(store);
  });

  it("settles inputOwnsFormValue through the useStore path when inline is set", async () => {
    const storeRef = { current: null as ComboboxStore | null };
    const observed: string[] = [];

    const OwnershipProbe = React.memo(function OwnershipProbe() {
      const store = useComboboxRootContext();
      const inline = store.useState("inline");
      const inputOwnsFormValue = store.useState("inputOwnsFormValue");
      observed.push(`${inline}:${inputOwnsFormValue}`);
      return null;
    });

    const probe = <OwnershipProbe />;
    const { rerender } = await render(
      <InlineOwnershipFixture inline={false} storeRef={storeRef}>
        {probe}
      </InlineOwnershipFixture>,
    );
    expect(observed.at(-1)).toBe("false:false");
    observed.length = 0;
    await rerender(
      <InlineOwnershipFixture inline storeRef={storeRef}>
        {probe}
      </InlineOwnershipFixture>,
    );
    expect(observed.at(-1)).toBe("true:true");
  });

  it("exposes real commands to a descendant ref callback on the first commit", async () => {
    const onOpenChange = jest.fn();
    const nativeEvent = { key: "ArrowDown", type: "keydown" };
    let dispatched = false;
    type TriggerKeyDown = NonNullable<
      React.ComponentProps<typeof Autocomplete.Trigger>["onKeyDown"]
    >;
    let onKeyDown: TriggerKeyDown | undefined;

    await render(
      <Autocomplete.Root items={["alpha", "beta"]} onOpenChange={onOpenChange}>
        <Autocomplete.Trigger
          testID="trigger"
          render={(props) => {
            onKeyDown = props.onKeyDown;
            return <View {...props} />;
          }}
          ref={(host) => {
            if (host && !dispatched) {
              if (!onKeyDown)
                throw new Error("The trigger did not provide its production key handler");
              dispatched = true;
              onKeyDown({
                key: "ArrowDown",
                nativeEvent,
                target: host,
                currentTarget: host,
              } as unknown as Parameters<TriggerKeyDown>[0]);
            }
          }}
        />
        <Autocomplete.Portal>
          <Autocomplete.Positioner>
            <Autocomplete.Popup>
              <Autocomplete.Input />
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>,
    );

    expect(dispatched).toBe(true);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0][0]).toBe(true);
    expect(onOpenChange.mock.calls[0][1].event).toBe(nativeEvent);
  });

  it("gives form value ownership to the hidden input when the input is inside the popup", async () => {
    const storeRef = { current: null as ComboboxStore | null };
    const formRef = { current: null as FormRegistration | null };
    function FormProbe() {
      formRef.current = React.useContext(NativeFormContext);
      return null;
    }
    function Owner({ withPopupInput = true }: { withPopupInput?: boolean }) {
      return (
        <React.StrictMode>
          <Form>
            <FormProbe />
            <InlineOwnershipFixture
              inline={false}
              storeRef={storeRef}
              withPopupInput={withPopupInput}
            />
          </Form>
        </React.StrictMode>
      );
    }

    const { rerender } = await render(<Owner />);
    const store = current(storeRef);
    function expectOneRegistration() {
      const fields = current(formRef).context.formRef.current.fields;
      const named = Array.from(fields.values()).filter((field) => field.name === "search");
      expect(named).toHaveLength(1);
      expect(named[0].controlRef.current).toBe(store.state.triggerElement);
      expect(named[0].getValue()).toBe("");
    }

    expect(store.state.inputInsidePopup).toBe(true);
    expect(store.state.inputOwnsFormValue).toBe(false);
    expect(screen.getByTestId("popup-input", { includeHiddenElements: true })).not.toHaveProp(
      "name",
    );
    expectOneRegistration();

    await rerender(<Owner withPopupInput={false} />);
    expectOneRegistration();

    await rerender(<Owner />);
    expect(store.state.inputOwnsFormValue).toBe(false);
    expect(screen.getByTestId("popup-input", { includeHiddenElements: true })).not.toHaveProp(
      "name",
    );
    expectOneRegistration();
  });

  it("keeps form value ownership across hydration", async () => {
    const items = ["alpha", "beta"];
    const storeRef = { current: null as ComboboxStore | null };
    const observe = jest.fn<ReturnType<ObserveForm>, Parameters<ObserveForm>>();
    const editorRef = React.createRef<React.ComponentRef<typeof Autocomplete.Input>>();
    const onValueChange = jest.fn();
    const onFormSubmit = jest.fn();
    const serverEditor = jest.fn(() => <>editor</>);

    function Search({ server = false }: { server?: boolean }) {
      return (
        <Form onFormSubmit={onFormSubmit} render={server ? renderChildren : undefined}>
          <FormSnapshot observe={observe} />
          <Autocomplete.Root items={items} name="search" onValueChange={onValueChange}>
            <StoreProbe storeRef={storeRef} />
            <Autocomplete.Input
              testID="input"
              ref={editorRef}
              render={server ? serverEditor : undefined}
            />
            <Autocomplete.Portal>
              <Autocomplete.Positioner />
            </Autocomplete.Portal>
          </Autocomplete.Root>
          <Button type="submit" render={server ? () => <>Submit</> : undefined}>
            Submit
          </Button>
        </Form>
      );
    }

    expect(renderToString(<Search server />)).toBe("editor<!-- -->Submit");
    expect(serverEditor).toHaveBeenCalledTimes(1);
    expect(serverEditor).toHaveBeenCalledWith(
      expect.objectContaining({ testID: "input", role: "combobox", name: "search", value: "" }),
      expect.any(Object),
    );
    expect(observe).toHaveBeenCalledTimes(1);
    expect(getRegistrations(observe)).toEqual([]);
    expect(editorRef.current).toBeNull();
    expect(onFormSubmit).not.toHaveBeenCalled();
    const serverStore = current(storeRef);
    expect(serverStore.state.inputOwnsFormValue).toBe(true);
    expect(serverStore.state.inputElement).toBeNull();

    observe.mockClear();
    await render(<Search />);
    expect(current(storeRef)).not.toBe(serverStore);
    const input = screen.getByTestId("input");
    const host = nativePublicHost(input);
    expect(screen.queryAllByDisplayValue(/.*/, { includeHiddenElements: true })).toEqual([input]);
    expect(screen.getByRole("combobox")).toBe(input);
    expect(input).toHaveProp("name", "search");
    expect(editorRef.current).toBe(host);
    expect(current(storeRef).state.inputOwnsFormValue).toBe(true);
    expect(current(storeRef).state.inputElement).toBe(host);

    function expectOwner(value: string) {
      const fields = getRegistrations(observe);
      expect(fields).toHaveLength(1);
      expect(fields[0].name).toBe("search");
      expect(fields[0].controlRef.current).toBe(host);
      expect(fields[0].getValue()).toBe(value);
    }

    const user = userEvent.setup();
    const submit = screen.getByRole("button", { name: "Submit" });
    expectOwner("");
    await user.press(submit);
    await user.type(input, "beta");
    expect(onValueChange).toHaveBeenLastCalledWith(
      "beta",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(input).toHaveDisplayValue("beta");
    expectOwner("beta");
    await user.press(submit);
    expect(onFormSubmit.mock.calls.map(([values]) => values)).toEqual([
      { search: "" },
      { search: "beta" },
    ]);
  });

  describe("interaction anchor", () => {
    it("follows the input, and returns to it after a trigger press or a change of open state", async () => {
      const storeRef = { current: null as ComboboxStore | null };
      await render(
        <Combobox.Root items={["apple", "banana"]}>
          <StoreProbe storeRef={storeRef} />
          <Combobox.Input testID="input" />
          <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item key={item} value={item}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      const store = current(storeRef);
      const input = screen.getByTestId("input");
      const host = nativePublicHost(input);
      const user = userEvent.setup();
      expect(store.select("anchorElement")).toBe(host);

      await user.press(screen.getByTestId("trigger"));
      await waitFor(() => expect(store.select("open")).toBe(true));
      expect(store.select("anchorElement")).toBe(host);

      await nativeEscape(input);
      await waitFor(() => expect(store.select("open")).toBe(false));
      expect(store.select("anchorElement")).toBe(host);

      await act(() => store.clearPositioning());
      expect(store.select("anchorElement")).toBeNull();
      await user.press(input);
      await waitFor(() => expect(store.select("open")).toBe(true));
      expect(store.select("anchorElement")).toBe(host);
    });
  });
});
