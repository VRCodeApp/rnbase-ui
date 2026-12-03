import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Input } from "@rnbase-ui/react/input";
import { Select } from "@rnbase-ui/react/select";
import type { ComponentProps, ReactNode } from "react";
import { Text } from "react-native";
import { FormSnapshot, getRegistrations, type ObserveForm } from "#form-owner-fixture";
import { nativePublicHost } from "#overlay-fixture";

function CollectionForm({
  children,
  onFormSubmit,
  observe,
}: {
  children: ReactNode;
  onFormSubmit: ComponentProps<typeof Form>["onFormSubmit"];
  observe?: ObserveForm;
}) {
  return (
    <Form onFormSubmit={onFormSubmit}>
      {observe && <FormSnapshot observe={observe} />}
      {children}
      <Button type="submit">Submit</Button>
    </Form>
  );
}

async function submitSelection(
  children: ReactNode,
  interact?: (user: ReturnType<typeof userEvent.setup>) => Promise<void>,
) {
  const onFormSubmit = jest.fn();
  await render(<CollectionForm onFormSubmit={onFormSubmit}>{children}</CollectionForm>);
  const user = userEvent.setup();
  await interact?.(user);
  await user.press(screen.getByRole("button", { name: "Submit" }));
  expect(onFormSubmit).toHaveBeenCalledTimes(1);
  return onFormSubmit.mock.calls[0][0];
}

async function submitExternalSelection(children: ReactNode) {
  const onFormSubmit = jest.fn();
  await render(
    <>
      <Form id="external-form" onFormSubmit={onFormSubmit}>
        <Button type="submit">Submit</Button>
      </Form>
      {children}
    </>,
  );
  await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
  expect(onFormSubmit).toHaveBeenCalledTimes(1);
  return onFormSubmit.mock.calls[0][0];
}

function expectCollectionOwner(
  observe: jest.MockedFunction<ObserveForm>,
  name: string,
  value: string | string[],
) {
  const entries = getRegistrations(observe);
  expect(entries).toHaveLength(1);
  const [entry] = entries;
  expect(entry.name).toBe(name);
  expect(entry.controlRef.current).toBe(nativePublicHost(screen.getByTestId("control")));
  expect(entry.getValue()).toEqual(value);
  return entry;
}

async function checkRequiredMultipleSelection({
  name,
  renderControl,
  editorCount,
}: {
  name: "languages" | "select";
  renderControl: (props: { value: string[]; required: boolean; disabled: boolean }) => ReactNode;
  editorCount: number;
}) {
  const observe = jest.fn<ReturnType<ObserveForm>, Parameters<ObserveForm>>();
  const onFormSubmit = jest.fn();
  function form(value: string[], required = true, disabled = false) {
    return (
      <CollectionForm observe={observe} onFormSubmit={onFormSubmit}>
        {renderControl({ value, required, disabled })}
      </CollectionForm>
    );
  }

  const { rerender } = await render(form([]));
  expect(screen.queryAllByDisplayValue(/.*/, { includeHiddenElements: true })).toHaveLength(
    editorCount,
  );
  const control = screen.getByTestId("control");
  expect(control).toHaveProp("aria-required", true);
  const user = userEvent.setup();
  const submit = screen.getByRole("button", { name: "Submit" });
  const submitCount = observe.mock.lastCall![0].field.submitCountRef;
  expect(submitCount.current).toBe(0);
  expectCollectionOwner(observe, name, []);
  await user.press(submit);
  expect(submitCount.current).toBe(1);
  expect(onFormSubmit).not.toHaveBeenCalled();
  expect(expectCollectionOwner(observe, name, []).validityData.state).toMatchObject({
    valid: false,
    valueMissing: true,
  });

  await rerender(form(["a"]));
  await user.press(submit);
  expect(expectCollectionOwner(observe, name, ["a"]).validityData.state).toMatchObject({
    valid: true,
    valueMissing: false,
  });

  await rerender(form([], false));
  expect(control).not.toHaveProp("aria-required", true);
  await user.press(submit);
  expect(expectCollectionOwner(observe, name, []).validityData.state.valid).toBe(true);

  await rerender(form([], true, true));
  expect(control).toBeDisabled();
  expect(getRegistrations(observe).map(({ name: fieldName }) => fieldName)).toEqual([]);
  await user.press(submit);

  await rerender(form([]));
  expect(control).not.toBeDisabled();
  await user.press(submit);
  expect(submitCount.current).toBe(5);
  expect(expectCollectionOwner(observe, name, []).validityData.state.valueMissing).toBe(true);
  expect(onFormSubmit.mock.calls.map(([values]) => values)).toEqual([
    { [name]: ["a"] },
    { [name]: [] },
    {},
  ]);
}

const userItems = Combobox.createItems(
  [
    { id: 1, name: "Alice" },
    { id: 2, name: "Bob" },
    { id: 3, name: "Carol" },
  ],
  { getValue: (user) => user.id, getLabel: (user) => user.name },
);

describe("Combobox.createItems", () => {
  describe("integration", () => {
    it("serializes derived values in multiple mode", async () => {
      expect(
        await submitSelection(
          <Combobox.Root items={userItems} multiple name="users" defaultValue={[1, 2]} />,
        ),
      ).toEqual({ users: ["1", "2"] });
    });

    it("serializes a derived value in single mode", async () => {
      expect(
        await submitSelection(<Combobox.Root items={userItems} name="user" defaultValue={2} />),
      ).toEqual({ user: "2" });
    });

    it("serializes the derived value with itemToStringValue", async () => {
      expect(
        await submitSelection(
          <Combobox.Root
            items={userItems}
            name="user"
            defaultValue={2}
            itemToStringValue={(id) => `user-${id}`}
          />,
        ),
      ).toEqual({ user: "user-2" });
    });
  });
});

const countries = [
  { country: "United States", code: "US" },
  { country: "Canada", code: "CA" },
  { country: "Australia", code: "AU" },
];
type Country = (typeof countries)[number];

function CountryChoices() {
  return (
    <>
      <Select.Trigger>
        <Select.Value />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner>
          <Select.Popup>
            {countries.map((country) => (
              <Select.Item key={country.code} value={country}>
                {country.country}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </>
  );
}

describe("<Select.Root />", () => {
  describe("prop: itemToStringValue", () => {
    it("uses itemToStringValue for form submission", async () => {
      expect(
        await submitSelection(
          <Select.Root<Country>
            name="country"
            defaultValue={countries[0]}
            itemToStringLabel={(item) => item.country}
            itemToStringValue={(item) => item.code}
          >
            <CountryChoices />
          </Select.Root>,
        ),
      ).toEqual({ country: "US" });
    });

    it("uses itemToStringValue for multiple selection form submission", async () => {
      expect(
        await submitSelection(
          <Select.Root<Country, true>
            name="countries"
            multiple
            defaultValue={[countries[0], countries[1]]}
            itemToStringLabel={(item) => item.country}
            itemToStringValue={(item) => item.code}
          >
            <CountryChoices />
          </Select.Root>,
        ),
      ).toEqual({ countries: ["US", "CA"] });
    });
  });

  describe("Form", () => {
    it("submits stringified value to onFormSubmit when itemToStringValue is provided", async () => {
      expect(
        await submitSelection(
          <Field.Root name="country">
            <Select.Root<Country>
              defaultValue={countries[0]}
              itemToStringLabel={(item) => item.country}
              itemToStringValue={(item) => item.code}
            >
              <CountryChoices />
            </Select.Root>
          </Field.Root>,
        ),
      ).toEqual({ country: "US" });
    });

    it("submits to an external form when `form` is provided", async () => {
      expect(
        await submitExternalSelection(
          <Select.Root name="country" form="external-form" defaultValue="US">
            <CodeChoices />
          </Select.Root>,
        ),
      ).toEqual({ country: "US" });
    });

    it("submits multiple values to an external form when `form` is provided", async () => {
      expect(
        await submitExternalSelection(
          <Select.Root multiple name="countries" form="external-form" value={["US", "CA"]}>
            <CodeChoices />
          </Select.Root>,
        ),
      ).toEqual({ countries: ["US", "CA"] });
    });

    it("triggers native HTML validation on submit", async () => {
      await render(
        <Form>
          <Field.Root name="test">
            <Select.Root required>
              <Select.Trigger>Choose an option</Select.Trigger>
            </Select.Root>
            <Field.Error match="valueMissing" testID="error">
              required
            </Field.Error>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      expect(screen.queryByTestId("error")).toBeNull();
      await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
      expect(screen.getByTestId("error")).toHaveTextContent("required");
    });
  });

  describe("prop: multiple", () => {
    it("keeps the hidden input required when no selection exists", () =>
      checkRequiredMultipleSelection({
        name: "select",
        editorCount: 0,
        renderControl: (props) => (
          <Select.Root multiple name="select" {...props}>
            <Select.Trigger testID="control">
              <Select.Value />
            </Select.Trigger>
          </Select.Root>
        ),
      }));

    it("should serialize multiple values correctly for form submission", async () => {
      expect(
        await submitSelection(
          <Select.Root multiple name="select" value={["a", "c"]}>
            <LetterChoices />
          </Select.Root>,
        ),
      ).toEqual({ select: ["a", "c"] });
    });

    it("does not submit multiple values when disabled", async () => {
      expect(
        await submitSelection(
          <Select.Root multiple disabled name="select" value={["a", "c"]}>
            <LetterChoices />
          </Select.Root>,
        ),
      ).toEqual({});
    });
  });
});

function CodeChoices() {
  return (
    <>
      <Select.Trigger>
        <Select.Value />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner>
          <Select.Popup>
            {countries.map(({ code, country }) => (
              <Select.Item key={code} value={code}>
                {country}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </>
  );
}

function LetterChoices() {
  return (
    <>
      <Select.Trigger>
        <Select.Value />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner>
          <Select.Popup>
            {["a", "b", "c"].map((value) => (
              <Select.Item key={value} value={value}>
                {value}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </>
  );
}

describe("<Select.Value />", () => {
  describe("prop: itemToStringLabel", () => {
    it("falls back to label/value properties when functions are not provided", async () => {
      const items = [
        { label: "United States", value: "US" },
        { label: "Canada", value: "CA" },
      ];
      const data = await submitSelection(
        <Select.Root name="country" value={items[1]}>
          <Select.Trigger>
            <Select.Value testID="value" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                {items.map((item) => (
                  <Select.Item key={item.value} value={item}>
                    {item.label}
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
      expect(screen.getByTestId("value")).toHaveTextContent("Canada");
      expect(data).toEqual({ country: "CA" });
    });
  });
});

function ComboboxCountryChoices({ items = countries }: { items?: Country[] }) {
  return (
    <>
      <Combobox.Input />
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List>
              {items.map((item) => (
                <Combobox.Item key={item.code} value={item}>
                  {item.country}
                </Combobox.Item>
              ))}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </>
  );
}

const labeledCountries = countries.map(({ code, country }) => ({ value: code, label: country }));

function LabeledCountryChoices() {
  return (
    <>
      <Combobox.Input />
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List>
              {labeledCountries.map((item) => (
                <Combobox.Item key={item.value} value={item}>
                  {item.label}
                </Combobox.Item>
              ))}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </>
  );
}

const countryLabel = (item: Country) => item.country;
const countryCode = (item: Country) => item.code;

describe("<Combobox.Root />", () => {
  describe("prop: itemToStringValue", () => {
    it("uses itemToStringValue for form submission", async () => {
      expect(
        await submitSelection(
          <Combobox.Root<Country>
            name="country"
            items={countries}
            defaultValue={countries[0]}
            itemToStringLabel={countryLabel}
            itemToStringValue={countryCode}
          >
            <ComboboxCountryChoices />
          </Combobox.Root>,
        ),
      ).toEqual({ country: "US" });
    });

    it("uses itemToStringValue for multiple selection form submission", async () => {
      expect(
        await submitSelection(
          <Combobox.Root<Country, true>
            multiple
            name="countries"
            items={countries}
            defaultValue={[countries[0], countries[1]]}
            itemToStringLabel={countryLabel}
            itemToStringValue={countryCode}
          >
            <ComboboxCountryChoices />
          </Combobox.Root>,
        ),
      ).toEqual({ countries: ["US", "CA"] });
    });
  });

  describe("Form", () => {
    describe("serialization for object values", () => {
      it("serializes {value,label} objects using their value field", async () => {
        expect(
          await submitSelection(
            <Combobox.Root
              name="country"
              items={labeledCountries}
              defaultValue={labeledCountries[1]}
              itemToStringLabel={(item) => item.label}
            >
              <LabeledCountryChoices />
            </Combobox.Root>,
          ),
        ).toEqual({ country: "CA" });
      });

      it("serializes multiple {value,label} objects into multiple hidden inputs", async () => {
        expect(
          await submitSelection(
            <Combobox.Root
              name="countries"
              items={labeledCountries}
              multiple
              defaultValue={[labeledCountries[0], labeledCountries[2]]}
              itemToStringLabel={(item) => item.label}
            >
              <LabeledCountryChoices />
            </Combobox.Root>,
          ),
        ).toEqual({ countries: ["US", "AU"] });
      });

      it("falls back to itemToStringValue when object lacks value", async () => {
        expect(
          await submitSelection(
            <Combobox.Root
              name="country"
              items={countries}
              defaultValue={countries[0]}
              itemToStringLabel={countryLabel}
              itemToStringValue={countryCode}
            >
              <ComboboxCountryChoices />
            </Combobox.Root>,
          ),
        ).toEqual({ country: "US" });
      });
    });

    it("submits on Enter when no item is highlighted (does not prevent)", async () => {
      const onFormSubmit = jest.fn();
      const input = await renderComboboxEntryForm(onFormSubmit, ["apple", "banana"]);

      expect(input).not.toHaveProp("aria-activedescendant");
      await submitEditing(input, "");

      expect(onFormSubmit).toHaveBeenCalledTimes(1);
    });

    it("prevents submit on Enter when an item is highlighted", async () => {
      const onFormSubmit = jest.fn();
      const input = await renderComboboxEntryForm(onFormSubmit, ["alpha", "beta"]);
      await fireEvent(input, "keyPress", {
        nativeEvent: { key: "ArrowDown" },
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
      });
      expect(screen.getByRole("option", { name: "alpha" })).toHaveProp("data-highlighted", "");

      await submitEditing(input, "");

      expect(onFormSubmit).not.toHaveBeenCalled();
    });

    it("submits stringified value to onFormSubmit when itemToStringValue is provided", async () => {
      const items = countries.slice(0, 2);
      expect(
        await submitSelection(
          <Field.Root name="country">
            <Combobox.Root<Country>
              items={items}
              defaultValue={items[0]}
              itemToStringLabel={countryLabel}
              itemToStringValue={countryCode}
            >
              <ComboboxCountryChoices items={items} />
            </Combobox.Root>
          </Field.Root>,
        ),
      ).toEqual({ country: "US" });
    });

    it("submits to an external form when `form` is provided", async () => {
      const items = countries.slice(0, 2);
      expect(
        await submitExternalSelection(
          <Combobox.Root<Country>
            name="country"
            form="external-form"
            items={items}
            defaultValue={items[0]}
            itemToStringLabel={countryLabel}
            itemToStringValue={countryCode}
          >
            <ComboboxCountryChoices items={items} />
          </Combobox.Root>,
        ),
      ).toEqual({ country: "US" });
    });

    it("submits multiple values to an external form when `form` is provided", async () => {
      expect(
        await submitExternalSelection(
          <Combobox.Root<Country, true>
            multiple
            name="countries"
            form="external-form"
            items={countries}
            defaultValue={[countries[0], countries[2]]}
            itemToStringLabel={countryLabel}
            itemToStringValue={countryCode}
          >
            <ComboboxCountryChoices />
          </Combobox.Root>,
        ),
      ).toEqual({ countries: ["US", "AU"] });
    });

    it("triggers native HTML validation on submit", async () => {
      await render(
        <Form>
          <Field.Root name="test" testID="field">
            <Combobox.Root required>
              <Combobox.Input testID="input" />
              <Combobox.Portal>
                <Combobox.Positioner />
              </Combobox.Portal>
            </Combobox.Root>
            <Field.Error match="valueMissing" testID="error">
              required
            </Field.Error>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      expect(screen.queryByTestId("error")).toBeNull();
      await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
      expect(screen.getByTestId("error")).toHaveTextContent("required");
    });
  });

  describe("selection behavior", () => {
    describe("multiple", () => {
      it("should create multiple hidden inputs for form submission", async () => {
        const items = ["a", "b", "c"];
        const observe = jest.fn<ReturnType<ObserveForm>, Parameters<ObserveForm>>();
        const onFormSubmit = jest.fn();
        function form(value: string[]) {
          return (
            <CollectionForm observe={observe} onFormSubmit={onFormSubmit}>
              <Combobox.Root multiple value={value} name="languages">
                <Combobox.Input testID="control" />
                <Combobox.Portal>
                  <Combobox.Positioner>
                    <Combobox.Popup>
                      <Combobox.List>
                        <Combobox.Item value="a">a</Combobox.Item>
                        <Combobox.Item value="b">b</Combobox.Item>
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
            </CollectionForm>
          );
        }

        const { rerender } = await render(form(items));
        const input = screen.getByTestId("control");
        expect(screen.queryAllByDisplayValue(/.*/, { includeHiddenElements: true })).toEqual([
          input,
        ]);
        expect(screen.getByRole("combobox")).toBe(input);
        expect(input).toHaveDisplayValue("");
        expectCollectionOwner(observe, "languages", items);
        const user = userEvent.setup();
        const submit = screen.getByRole("button", { name: "Submit" });
        await user.press(submit);

        const reordered = ["c", "a"];
        await rerender(form(reordered));
        expectCollectionOwner(observe, "languages", reordered);
        await user.press(submit);
        expect(onFormSubmit.mock.calls.map(([values]) => values)).toEqual([
          { languages: ["a", "b", "c"] },
          { languages: ["c", "a"] },
        ]);
      });

      it("does not submit multiple values when disabled", async () => {
        expect(
          await submitSelection(
            <Combobox.Root multiple disabled name="x" defaultValue={["a"]}>
              <Combobox.Input />
            </Combobox.Root>,
          ),
        ).toEqual({});
      });
    });
  });

  describe("prop: required", () => {
    it("keeps the hidden input required when no selection exists in multiple mode", () =>
      checkRequiredMultipleSelection({
        name: "languages",
        editorCount: 1,
        renderControl: (props) => (
          <Combobox.Root multiple name="languages" {...props}>
            <Combobox.Input testID="control" />
          </Combobox.Root>
        ),
      }));
  });

  describe("Field", () => {
    it("should receive name prop from Field.Root", async () => {
      const observe = jest.fn<ReturnType<ObserveForm>, Parameters<ObserveForm>>();
      const onValueChange = jest.fn();
      const onFormSubmit = jest.fn();
      await render(
        <CollectionForm observe={observe} onFormSubmit={onFormSubmit}>
          <Field.Root name="field-combobox">
            <Combobox.Root onValueChange={onValueChange}>
              <Combobox.Input testID="control" />
              <Combobox.Portal>
                <Combobox.Positioner>
                  <Combobox.Popup>
                    <Combobox.List>
                      <Combobox.Item value="a">a</Combobox.Item>
                      <Combobox.Item value="b">b</Combobox.Item>
                    </Combobox.List>
                  </Combobox.Popup>
                </Combobox.Positioner>
              </Combobox.Portal>
            </Combobox.Root>
          </Field.Root>
        </CollectionForm>,
      );

      const input = screen.getByTestId("control");
      expect(screen.queryAllByDisplayValue(/.*/, { includeHiddenElements: true })).toEqual([input]);
      expect(input).not.toHaveProp("name");
      expectCollectionOwner(observe, "field-combobox", "");
      const user = userEvent.setup();
      const submit = screen.getByRole("button", { name: "Submit" });
      await user.press(submit);
      await user.press(input);
      await user.press(await screen.findByRole("option", { name: "b" }));
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        "b",
        expect.objectContaining({ reason: "item-press" }),
      );
      expect(input).toHaveDisplayValue("b");
      expectCollectionOwner(observe, "field-combobox", "b");
      await user.press(submit);
      expect(onFormSubmit.mock.calls.map(([values]) => values)).toEqual([
        { "field-combobox": "" },
        { "field-combobox": "b" },
      ]);
    });
  });
});

async function renderComboboxEntryForm(
  onFormSubmit: ComponentProps<typeof Form>["onFormSubmit"],
  items: string[],
) {
  await render(
    <Form onFormSubmit={onFormSubmit}>
      <Field.Root name="q">
        <Combobox.Root items={items} openOnInputClick>
          <Combobox.Input />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item) => (
                    <Combobox.Item key={item} value={item}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </Field.Root>
      <Button type="submit">Submit</Button>
    </Form>,
  );
  const input = screen.getByRole("combobox");
  await userEvent.setup().press(input);
  return input;
}

function Suggestions({ items }: { items: string[] }) {
  return (
    <>
      <Autocomplete.Input testID="input" />
      <Autocomplete.Portal>
        <Autocomplete.Positioner>
          <Autocomplete.Popup>
            <Autocomplete.List>
              {items.map((item) => (
                <Autocomplete.Item key={item} value={item}>
                  {item}
                </Autocomplete.Item>
              ))}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </>
  );
}

function submitEditing(input: ReturnType<typeof screen.getByTestId>, text: string) {
  let prevented = false;
  return fireEvent(input, "submitEditing", {
    nativeEvent: { text },
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented() {
      return prevented;
    },
    stopPropagation: jest.fn(),
  });
}

describe("<Autocomplete.Root />", () => {
  describe("Form", () => {
    it("submits the typed input value when name is provided on Autocomplete.Root", async () => {
      expect(
        await submitSelection(
          <Field.Root name="query">
            <Autocomplete.Root>
              <Suggestions items={["base-ui"]} />
            </Autocomplete.Root>
          </Field.Root>,
          async (user) => {
            const input = screen.getByTestId("input");
            await user.type(input, "base ui");
            expect(input).toHaveDisplayValue("base ui");
            expect(input).toHaveProp("name", "query");
          },
        ),
      ).toEqual({ query: "base ui" });
    });

    it("submits the popup input value through native FormData when rendering a field-aware input", async () => {
      expect(
        await submitSelection(
          <Field.Root name="search">
            <Autocomplete.Root items={["alpha", "alpine"]}>
              <AutocompleteFieldPopup />
            </Autocomplete.Root>
          </Field.Root>,
          async (user) => {
            await user.press(screen.getByRole("combobox"));
            const input = await screen.findByTestId("input");
            expect(input).not.toHaveProp("name");
            await user.press(screen.getByRole("option", { name: "alpha" }));
            expect(screen.getByRole("combobox")).toHaveTextContent("alpha");
          },
        ),
      ).toEqual({ search: "alpha" });
    });

    it("submits the inline input value through native FormData", async () => {
      expect(
        await submitSelection(
          <Field.Root name="search">
            <Autocomplete.Root items={["alpha", "alpine"]} inline>
              <Autocomplete.Input testID="input" />
              <Autocomplete.List>
                {(item) => (
                  <Autocomplete.Item key={item} value={item}>
                    {item}
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Root>
          </Field.Root>,
          async (user) => {
            const input = screen.getByTestId("input");
            expect(input).toHaveProp("name", "search");
            await user.type(input, "alp");
          },
        ),
      ).toEqual({ search: "alp" });
    });

    it("submits a default popup input value through native FormData before the popup opens", async () => {
      expect(
        await submitSelection(
          <Field.Root name="search">
            <Autocomplete.Root items={["alpha", "alpine"]} defaultValue="alpha">
              <AutocompleteFieldPopup />
            </Autocomplete.Root>
          </Field.Root>,
          async () => {
            expect(screen.queryByTestId("input")).toBeNull();
          },
        ),
      ).toEqual({ search: "alpha" });
    });
    it("submits the typed input value when wrapped in Field.Root", async () => {
      const onFormSubmit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root>
              <Autocomplete.Input testID="input" />
            </Autocomplete.Root>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      await user.type(screen.getByTestId("input"), "hello world");
      await user.press(screen.getByRole("button", { name: "Submit" }));
      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.calls[0][0]).toEqual({ search: "hello world" });
    });

    it("submits to an external form when `form` is provided", async () => {
      const submit = jest.fn();
      const user = userEvent.setup();
      await render(
        <>
          <Form id="external-form" onFormSubmit={submit}>
            <Button type="submit">Submit</Button>
          </Form>
          <Autocomplete.Root name="query" form="external-form">
            <Autocomplete.Input testID="input" />
          </Autocomplete.Root>
        </>,
      );
      await user.type(screen.getByTestId("input"), "base ui");
      await user.press(screen.getByRole("button", { name: "Submit" }));
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0][0]).toEqual({ query: "base ui" });
    });

    it("triggers native validation when required and empty", async () => {
      await render(
        <Form>
          <Field.Root name="auto" testID="field">
            <Autocomplete.Root required>
              <Autocomplete.Input testID="input" />
            </Autocomplete.Root>
            <Field.Error match="valueMissing" testID="error">
              required
            </Field.Error>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      expect(screen.queryByTestId("error")).toBeNull();
      await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
      expect(screen.getByTestId("error")).toHaveTextContent("required");
    });

    it("submits the input value directly (not selection value)", async () => {
      const submit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Form onFormSubmit={submit}>
          <Field.Root name="search">
            <Autocomplete.Root>
              <Suggestions items={["apple", "banana"]} />
            </Autocomplete.Root>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      await user.type(screen.getByTestId("input"), "appl");
      await user.press(screen.getByRole("button", { name: "Submit" }));
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0][0]).toEqual({ search: "appl" });
    });

    it("Enter submits when no item is highlighted", async () => {
      const submit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Form onFormSubmit={submit}>
          <Field.Root name="search">
            <Autocomplete.Root items={["alpha", "beta"]} openOnInputClick>
              <Suggestions items={["alpha", "beta"]} />
            </Autocomplete.Root>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      const input = screen.getByTestId("input");
      await user.press(input);
      await submitEditing(input, "");
      expect(submit).toHaveBeenCalledTimes(1);
    });

    it("pressing Enter in the Input submits the owning form when no item is highlighted", async () => {
      const submit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Form onFormSubmit={submit}>
          <Field.Root name="q">
            <Autocomplete.Root items={["alpha", "alpine"]} submitOnItemClick>
              <Suggestions items={["alpha", "alpine"]} />
            </Autocomplete.Root>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      const input = screen.getByTestId("input");
      await user.type(input, "xyz", { skipBlur: true });
      await submitEditing(input, "xyz");
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0][0]).toEqual({ q: "xyz" });
    });
  });

  describe("prop: submitOnItemClick", () => {
    it("prevents submit on Enter when an item is highlighted by default (false)", async () => {
      const onFormSubmit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="search">
            <Autocomplete.Root items={["apple", "banana"]} autoHighlight>
              <Suggestions items={["apple", "banana"]} />
            </Autocomplete.Root>
          </Field.Root>
        </Form>,
      );
      const input = screen.getByTestId("input");
      await user.type(input, "a", { skipBlur: true });
      expect(screen.getByRole("option", { name: "apple" })).toHaveProp("data-highlighted", "");
      await submitEditing(input, "a");
      expect(input).toHaveDisplayValue("apple");
      expect(onFormSubmit).not.toHaveBeenCalled();
    });

    it("when true, clicking with pointer submits the owning form", async () => {
      const onFormSubmit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={["alpha", "alpine"]} submitOnItemClick>
              <Suggestions items={["alpha", "alpine"]} />
            </Autocomplete.Root>
          </Field.Root>
        </Form>,
      );
      await user.type(screen.getByTestId("input"), "al", { skipBlur: true });
      await user.press(screen.getByRole("option", { name: "alpha" }));
      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.calls[0][0]).toEqual({ q: "alpha" });
    });

    it("when true, clicking with pointer submits an associated external form when `form` is provided", async () => {
      const submit = jest.fn();
      const user = userEvent.setup();
      await render(
        <>
          <Form id="external-form" onFormSubmit={submit} />
          <Autocomplete.Root
            items={["alpha", "alpine"]}
            name="q"
            form="external-form"
            submitOnItemClick
          >
            <Suggestions items={["alpha", "alpine"]} />
          </Autocomplete.Root>
        </>,
      );
      await user.type(screen.getByTestId("input"), "al", { skipBlur: true });
      await user.press(screen.getByRole("option", { name: "alpha" }));
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.calls[0][0]).toEqual({ q: "alpha" });
    });

    it("when true, pressing Enter in the Input submits the owning form when an item is highlighted", async () => {
      const onFormSubmit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={["alpha", "alpine"]} submitOnItemClick>
              <Suggestions items={["alpha", "alpine"]} />
            </Autocomplete.Root>
          </Field.Root>
        </Form>,
      );
      const input = screen.getByTestId("input");
      await user.type(input, "al", { skipBlur: true });
      await fireEvent(input, "keyPress", {
        nativeEvent: { key: "ArrowDown" },
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
      });
      expect(screen.getByRole("option", { name: "alpha" })).toHaveProp("data-highlighted", "");
      await submitEditing(input, "al");
      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.calls[0][0]).toEqual({ q: "alpha" });
    });
  });
});

function AutocompleteFieldPopup() {
  return (
    <>
      <Autocomplete.Trigger>
        <Autocomplete.Value>{(value) => <Text>{value}</Text>}</Autocomplete.Value>
      </Autocomplete.Trigger>
      <Autocomplete.Portal>
        <Autocomplete.Positioner>
          <Autocomplete.Popup>
            <Autocomplete.Input render={<Input testID="input" />} />
            <Autocomplete.List>
              {(item) => (
                <Autocomplete.Item key={item} value={item}>
                  {item}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </>
  );
}
