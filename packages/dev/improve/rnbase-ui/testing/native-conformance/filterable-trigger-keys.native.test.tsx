import { filterFocusCalls, mockCommitFilterKey } from "#menu-keyboard-fixture";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, screen } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";
import type { ReactNode } from "react";
import exchange from "#filter-trigger-keys";

const filterListFocus = {
  blur: null as null | (() => Promise<void>),
  focusCalls: filterFocusCalls,
};
afterEach(async () => {
  await filterListFocus.blur?.();
  filterListFocus.blur = null;
  mockCommitFilterKey.mockClear();
});

async function pressFilterKeys(sequence: string) {
  const key = sequence === "[ArrowDown]" ? "ArrowDown" : sequence;
  const trigger = screen.getByTestId("trigger");
  const editor = screen.getByLabelText("Filter");
  const triggerTag = findNodeHandle(nativePublicHost(trigger));
  const editorTag = findNodeHandle(nativePublicHost(editor));
  const scopes = screen.container.queryAll(
    (node) => node.props.filterTrigger === true && node.props.inputTag === triggerTag,
  );
  expect(scopes).toHaveLength(1);
  await nativeBubble(scopes[0], "onHardwareKey", {
    nativeEvent: {
      focusedTag: triggerTag,
      key,
      altKey: false,
      ctrlKey: false,
      shiftKey: false,
      metaKey: false,
      repeat: false,
    },
  });
  if (key === "ArrowDown") {
    expect(mockCommitFilterKey).not.toHaveBeenCalled();
    return;
  }
  // FilterTriggerKeyTest observes this change through a stock ReactEditText on the same command.
  expect(key).toBe(exchange.triggerKey);
  expect(editor.props.value).toBe(exchange.initialText);
  expect(mockCommitFilterKey).toHaveBeenCalledTimes(1);
  const [scopeHost, ...args] = mockCommitFilterKey.mock.calls[0];
  expect(scopeHost === nativePublicHost(scopes[0])).toBe(true);
  expect(args).toEqual([triggerTag, editorTag, key]);
  for (const change of exchange.changes) {
    await fireEvent(editor, "change", { nativeEvent: { target: editorTag, ...change } });
  }
}

for (const [name, component] of Object.entries({ Menu, Select })) {
  registerSharedHelper(
    `src/${name.toLowerCase()}/filter-root/${name}FilterRoot.test.tsx`,
    "filterablePopupConformanceTests",
    {
      [name]: component,
      filterListFocus,
      pressFilterKeys,
      wrapList: (children: ReactNode) => <PortalHost>{children}</PortalHost>,
    },
    { nativeFile: "filterable-trigger-keys.native.test.tsx" },
  );
}
