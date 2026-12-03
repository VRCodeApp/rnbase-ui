/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Observe the packed native form snapshot used by the public components. */
import * as React from "react";
import { Text } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Input } from "@rnbase-ui/react/input";
import type * as NativeForm from "../../../../../../npm/@rnbase-ui/react/dist/types/native/internals/form-context/NativeFormContext.native.js";
import type * as FieldForm from "../../../../../../npm/@rnbase-ui/react/dist/types/native/internals/form-context/FormContext.js";

const { useNativeForm } = jest.requireActual<typeof NativeForm>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/internals/form-context/NativeFormContext.native.js",
);
const { FormContext } = jest.requireActual<typeof FieldForm>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/internals/form-context/FormContext.js",
);

type Mode = "inline" | "outside" | "popup";
type EditorRef = React.ComponentRef<typeof Autocomplete.Input>;
type TriggerRef = React.ComponentRef<typeof Autocomplete.Trigger>;
type Observe = (snapshot: {
  owner: ReturnType<typeof useNativeForm>;
  field: React.ContextType<typeof FormContext>;
}) => void;

const items = ["alpha", "alpine"];

function FormSnapshot({ observe, ownerId }: { observe: Observe; ownerId?: string }) {
  const owner = useNativeForm(ownerId);
  const field = React.useContext(FormContext);
  observe({ owner, field });
  return null;
}

// Capture native host props through public render callbacks. The server only emits text.
function renderChildren({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function serverProbes() {
  return {
    editor: jest.fn(({ value }: { value?: string }) => <>{value}</>),
    trigger: jest.fn(renderChildren),
    list: jest.fn(renderChildren),
  };
}

function Suggestions({ server }: { server?: ReturnType<typeof serverProbes> }) {
  return (
    <Autocomplete.List testID="suggestions" render={server?.list}>
      {(item: string) => (
        <Autocomplete.Item key={item} value={item} render={server && renderChildren}>
          {item}
        </Autocomplete.Item>
      )}
    </Autocomplete.List>
  );
}

type SearchProps = {
  mode: Mode;
  server?: ReturnType<typeof serverProbes>;
  observe: Observe;
  editorRef?: React.Ref<EditorRef>;
  triggerRef?: React.Ref<TriggerRef>;
};

function SearchField({ mode, server, observe, editorRef, triggerRef }: SearchProps) {
  const outside = mode === "outside";
  const inline = mode === "inline";
  const editor = <Autocomplete.Input testID="input" ref={editorRef} render={server?.editor} />;

  return (
    <Field.Root name="search" render={server && renderChildren}>
      <FormSnapshot observe={observe} />
      <Autocomplete.Root
        items={items}
        inline={inline}
        defaultValue={mode === "popup" ? "alpha" : undefined}
      >
        {inline ? (
          <>
            {editor}
            <Suggestions server={server} />
          </>
        ) : (
          <>
            {outside ? (
              <Autocomplete.InputGroup render={server && renderChildren}>
                {editor}
                <Autocomplete.Trigger testID="trigger" ref={triggerRef} render={server?.trigger}>
                  Open
                </Autocomplete.Trigger>
              </Autocomplete.InputGroup>
            ) : (
              <Autocomplete.Trigger testID="trigger" ref={triggerRef} render={server?.trigger}>
                <Autocomplete.Value>
                  {(value) => (server ? value : <Text>{value}</Text>)}
                </Autocomplete.Value>
              </Autocomplete.Trigger>
            )}

            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  {!outside && (
                    <Autocomplete.Input
                      ref={editorRef}
                      render={<Input testID="input" render={server?.editor} />}
                    />
                  )}
                  <Suggestions server={server} />
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </>
        )}
      </Autocomplete.Root>
    </Field.Root>
  );
}

function SearchForm(
  props: SearchProps & { onFormSubmit?: React.ComponentProps<typeof Form>["onFormSubmit"] },
) {
  const { onFormSubmit, server } = props;
  return (
    <Form onFormSubmit={onFormSubmit} render={server && renderChildren}>
      <SearchField {...props} />
      <Button type="submit" render={server && (() => <>Submit</>)}>
        Submit
      </Button>
    </Form>
  );
}

function expectServerForm(observe: jest.MockedFunction<Observe>) {
  expect(observe).toHaveBeenCalledTimes(1);
  const [{ owner, field }] = observe.mock.calls[0];
  expect(owner).toBeTruthy();
  expect(owner?.context).toBe(field);
  expect(owner?.context.formRef.current.fields.size).toBe(0);
  expect(owner?.context.elementRef.current).toBeNull();
  expect(owner?.context.submitCountRef.current).toBe(0);
}

function getRegistrations(observe: jest.MockedFunction<Observe>) {
  const [{ owner, field }] = observe.mock.lastCall!;
  expect(owner).toBeTruthy();
  expect(owner?.context).toBe(field);
  return Array.from(field.formRef.current.fields.values());
}

function getNamedRegistration(observe: jest.MockedFunction<Observe>, value: string) {
  const named = getRegistrations(observe).filter(({ name }) => name !== undefined);
  expect(named.map((entry) => ({ name: entry.name, value: entry.getValue() }))).toEqual([
    { name: "search", value },
  ]);
  return named[0];
}

async function checkVisibleEditor(mode: "inline" | "outside") {
  const server = serverProbes();
  const observe = jest.fn<ReturnType<Observe>, Parameters<Observe>>();
  const onFormSubmit = jest.fn();
  const markup = renderToStaticMarkup(
    <SearchForm mode={mode} server={server} observe={observe} onFormSubmit={onFormSubmit} />,
  );
  expect(markup).toContain("Submit");
  expectServerForm(observe);
  expect(onFormSubmit).not.toHaveBeenCalled();
  expect(server.editor).toHaveBeenCalledTimes(1);
  expect(server.editor).toHaveBeenCalledWith(
    expect.objectContaining({ testID: "input", value: "", role: "combobox" }),
    expect.any(Object),
  );
  if (mode === "outside") {
    expect(markup).toBe("OpenSubmit");
    expect(server.trigger).toHaveBeenCalledTimes(1);
    expect(server.list).not.toHaveBeenCalled();
  } else {
    expect(server.trigger).not.toHaveBeenCalled();
    expect(server.list).toHaveBeenCalledTimes(1);
    expect(markup).toBe("alphaalpineSubmit");
  }

  observe.mockClear();
  const editorRef = React.createRef<EditorRef>();
  await render(
    <SearchForm mode={mode} editorRef={editorRef} observe={observe} onFormSubmit={onFormSubmit} />,
  );
  const editor = screen.getByTestId("input");
  expect(screen.getAllByDisplayValue("", { includeHiddenElements: true })).toEqual([editor]);
  expect(screen.getByRole("combobox")).toBe(editor);
  expect(editorRef.current).toBeTruthy();
  getNamedRegistration(observe, "");
  if (mode === "outside") {
    expect(screen.getByTestId("trigger")).toBeOnTheScreen();
    expect(screen.queryByTestId("suggestions", { includeHiddenElements: true })).toBeNull();
  } else {
    expect(screen.getByTestId("suggestions")).toBeOnTheScreen();
  }

  const user = userEvent.setup();
  await user.type(editor, "alp");
  expect(editor).toHaveDisplayValue("alp");
  const registered = getNamedRegistration(observe, "alp");
  if (mode === "outside") {
    expect(registered.controlRef.current).toBe(editorRef.current);
  }
  expect(onFormSubmit).not.toHaveBeenCalled();
  await user.press(screen.getByRole("button", { name: "Submit" }));
  expect(onFormSubmit).toHaveBeenCalledTimes(1);
  expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ search: "alp" });
}

describe("<Autocomplete.Root /> › Form", () => {
  it("server-renders only the inline input name for native FormData", () =>
    checkVisibleEditor("inline"));

  it("server-renders only the outside-popup input name for native FormData", () =>
    checkVisibleEditor("outside"));

  it("server-renders the default popup input value without a form name before hydration", async () => {
    const server = serverProbes();
    const observe = jest.fn<ReturnType<Observe>, Parameters<Observe>>();
    const onFormSubmit = jest.fn();
    expect(
      renderToStaticMarkup(
        <SearchForm mode="popup" server={server} observe={observe} onFormSubmit={onFormSubmit} />,
      ),
    ).toBe("alphaSubmit");
    expectServerForm(observe);
    expect(onFormSubmit).not.toHaveBeenCalled();
    expect(server.trigger).toHaveBeenCalledTimes(1);
    expect(server.editor).not.toHaveBeenCalled();
    expect(server.list).not.toHaveBeenCalled();

    observe.mockClear();
    const editorRef = React.createRef<EditorRef>();
    const triggerRef = React.createRef<TriggerRef>();
    await render(
      <SearchForm
        mode="popup"
        observe={observe}
        editorRef={editorRef}
        triggerRef={triggerRef}
        onFormSubmit={onFormSubmit}
      />,
    );
    const trigger = screen.getByTestId("trigger");
    expect(trigger).toHaveTextContent("alpha");
    expect(screen.queryByTestId("input", { includeHiddenElements: true })).toBeNull();
    expect(editorRef.current).toBeNull();
    expect(triggerRef.current).toBeTruthy();
    expect(getNamedRegistration(observe, "alpha").controlRef.current).toBe(triggerRef.current);

    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(onFormSubmit).toHaveBeenCalledTimes(1);
    expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ search: "alpha" });
    expect(screen.queryByTestId("input", { includeHiddenElements: true })).toBeNull();

    await user.press(trigger);
    expect(await screen.findByTestId("input")).toHaveDisplayValue("alpha");
    expect(editorRef.current).toBeTruthy();
    expect(getNamedRegistration(observe, "alpha").controlRef.current).toBe(triggerRef.current);
    const editorEntry = getRegistrations(observe).find(
      ({ controlRef }) => controlRef.current === editorRef.current,
    );
    expect(editorEntry).toBeDefined();
    expect(editorEntry?.name).toBeUndefined();
  });
});

it("selects the enclosing native server form and keeps a standalone editor out of it", async () => {
  const standalone = jest.fn<ReturnType<Observe>, Parameters<Observe>>();
  const matching = jest.fn<ReturnType<Observe>, Parameters<Observe>>();
  const missing = jest.fn<ReturnType<Observe>, Parameters<Observe>>();
  const submit = jest.fn();

  function TestCase({ server }: { server?: ReturnType<typeof serverProbes> }) {
    return (
      <>
        <SearchField mode="inline" server={server} observe={standalone} />
        <Form id="search-form" render={server && renderChildren} onFormSubmit={submit}>
          <FormSnapshot ownerId="search-form" observe={matching} />
          <FormSnapshot ownerId="other-form" observe={missing} />
          <Button type="submit" render={server && (() => <>Submit</>)}>
            Submit
          </Button>
        </Form>
      </>
    );
  }

  expect(renderToStaticMarkup(<TestCase server={serverProbes()} />)).toContain("Submit");
  expectServerForm(matching);
  expect(matching.mock.calls[0][0].owner?.id).toBe("search-form");
  expect(missing).toHaveBeenCalledWith({
    owner: null,
    field: matching.mock.calls[0][0].field,
  });
  expect(standalone).toHaveBeenCalledTimes(1);
  const [{ owner, field }] = standalone.mock.calls[0];
  expect(owner).toBeNull();
  expect(field).not.toBe(matching.mock.calls[0][0].field);
  expect(field.formRef.current.fields.size).toBe(0);
  expect(submit).not.toHaveBeenCalled();

  await render(<TestCase />);
  const user = userEvent.setup();
  const editor = screen.getByTestId("input");
  await user.type(editor, "alp");
  expect(editor).toHaveDisplayValue("alp");
  await user.press(screen.getByRole("button", { name: "Submit" }));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit.mock.lastCall?.[0]).toEqual({});
});
