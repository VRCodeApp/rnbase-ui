import { act, render, screen } from "@testing-library/react-native";
import { Toast } from "@rnbase-ui/react/toast";

it("ignores completion from a superseded native exit", async () => {
  const manager = Toast.createToastManager();
  const completions: (() => void)[] = [];
  const onRemove = jest.fn();
  const onRemoveReplacement = jest.fn();
  const cancel = jest.fn();

  function List() {
    return Toast.useToastManager().toasts.map((toast) => (
      <Toast.Root
        key={toast.id}
        toast={toast}
        onExit={(complete) => {
          completions.push(complete);
          return cancel;
        }}
      >
        <Toast.Title />
      </Toast.Root>
    ));
  }

  await render(
    <Toast.Provider toastManager={manager} timeout={0}>
      <Toast.Viewport>
        <List />
      </Toast.Viewport>
    </Toast.Provider>,
  );

  await act(() => {
    manager.add({ id: "save", title: "Saving", onRemove });
  });
  await act(() => manager.close("save"));
  expect(completions).toHaveLength(1);
  await act(() => {
    manager.add({ id: "save", title: "Saved", onRemove: onRemoveReplacement });
  });
  expect(cancel).toHaveBeenCalledTimes(1);

  await act(() => completions[0]());
  expect(screen.getByText("Saved")).toBeVisible();
  expect(onRemove).not.toHaveBeenCalled();
  expect(onRemoveReplacement).not.toHaveBeenCalled();

  await act(() => manager.close("save"));
  expect(completions).toHaveLength(2);
  await act(() => {
    completions[1]();
    completions[1]();
  });
  expect(screen.queryByText("Saved", { includeHiddenElements: true })).toBeNull();
  expect(onRemove).not.toHaveBeenCalled();
  expect(onRemoveReplacement).toHaveBeenCalledTimes(1);
});

it("completes removal for a mounted toast outside the viewport", async () => {
  const manager = Toast.createToastManager();
  const onRemove = jest.fn();

  function List() {
    return Toast.useToastManager().toasts.map((toast) => (
      <Toast.Root key={toast.id} toast={toast}>
        <Toast.Title />
      </Toast.Root>
    ));
  }

  await render(
    <Toast.Provider toastManager={manager} timeout={0}>
      <List />
    </Toast.Provider>,
  );
  await act(() => {
    manager.add({ title: "Saving", onRemove });
  });
  expect(screen.getByText("Saving")).toBeVisible();
  await act(() => manager.close());
  expect(screen.queryByText("Saving", { includeHiddenElements: true })).toBeNull();
  expect(onRemove).toHaveBeenCalledTimes(1);
});
