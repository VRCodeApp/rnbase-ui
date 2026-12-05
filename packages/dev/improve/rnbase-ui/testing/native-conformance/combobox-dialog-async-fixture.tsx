import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Input } from "@rnbase-ui/react/input";
import { useState, type RefCallback } from "react";

export function AsyncFruitDialog({
  loading,
  refFor,
}: {
  loading: boolean;
  refFor?: (id: string, editor: boolean) => RefCallback<unknown>;
}) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Popup testID="dialog" ref={refFor?.("dialog", false)}>
          <Form>
            <Field.Root>
              <Field.Label>Name</Field.Label>
              <Input testID="name" disabled={loading} ref={refFor?.("name", true)} />
            </Field.Root>
            <Field.Root>
              <Field.Label>Fruit</Field.Label>
              <Combobox.Root
                items={["apple", "banana", "cherry"]}
                value={value}
                onValueChange={setValue}
                disabled={loading}
              >
                <Combobox.Input
                  testID="editor"
                  placeholder="Select fruit..."
                  ref={refFor?.("editor", true)}
                />
                <Combobox.Trigger aria-label="Open" />
                <Combobox.Portal>
                  <Combobox.Positioner>
                    <Combobox.Popup>
                      <Combobox.List testID="list">
                        {(item: string) => (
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
            <Button type="button">Cancel</Button>
            <Button type="submit" disabled={loading}>
              Save
            </Button>
          </Form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
