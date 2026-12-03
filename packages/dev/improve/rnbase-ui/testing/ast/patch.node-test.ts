import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import {
  discoverPatches,
  generalNativePatch,
} from "@-/dev.improve.rnbase-ui.configs.patching.com.github.mui.base-ui";

import { nativePatch } from "@-/dev.improve.rnbase-ui.native";
const patches = await discoverPatches();
const formPatchTargets = [
  "checkbox-group/CheckboxGroup.tsx",
  "field/control/FieldControl.tsx",
  "field/description/FieldDescription.tsx",
  "field/error/FieldError.tsx",
  "field/root/FieldRoot.tsx",
  "form/Form.tsx",
  "internals/field-register-control/useFieldControlRegistration.ts",
  "internals/field-register-control/useRegisterFieldControl.ts",
  "internals/labelable-provider/LabelableProvider.tsx",
];
const collectionPatchTargets = [
  "accordion/panel/AccordionPanel.tsx",
  "collapsible/panel/CollapsiblePanel.tsx",
  "collapsible/root/useCollapsibleRoot.ts",
  "internals/composite/list/CompositeList.tsx",
  "internals/composite/list/CompositeListModel.ts",
  "tabs/root/TabsRoot.tsx",
  "tabs/panel/TabsPanel.tsx",
  "toolbar/button/ToolbarButton.tsx",
  "toolbar/input/ToolbarInput.tsx",
  "toast/action/ToastAction.tsx",
  "toast/close/ToastClose.tsx",
  "toast/provider/ToastProvider.tsx",
  "toast/store.ts",
  "toast/useToastManager.ts",
  "toast/utils/useToastLabelPart.ts",
];
const comboboxPatchTargets = [
  "autocomplete/root/AutocompleteRoot.tsx",
  "combobox/backdrop/ComboboxBackdrop.tsx",
  "combobox/chip/ComboboxChip.tsx",
  "combobox/chip-remove/ComboboxChipRemove.tsx",
  "combobox/chips/ComboboxChips.tsx",
  "combobox/clear/ComboboxClear.tsx",
  "combobox/empty/ComboboxEmpty.tsx",
  "combobox/input/ComboboxInput.tsx",
  "combobox/input-group/ComboboxInputGroup.tsx",
  "combobox/item/ComboboxItem.tsx",
  "combobox/label/ComboboxLabel.tsx",
  "combobox/list/ComboboxList.tsx",
  "combobox/popup/ComboboxPopup.tsx",
  "combobox/portal/ComboboxPortal.tsx",
  "combobox/root/AriaCombobox.tsx",
  "combobox/status/ComboboxStatus.tsx",
  "combobox/store.ts",
  "combobox/trigger/ComboboxTrigger.tsx",
  "combobox/utils/ComboboxInternalDismissButton.tsx",
  "combobox/utils/handleInputPress.ts",
  "combobox/utils/parts.ts",
];

const codemod = createRequire(import.meta.url).resolve("codemod/codemod");
const upstream = new URL(
  "../../../../../../repos/com/github/mui/base-ui/packages/react/src/",
  import.meta.url,
);

void test("native patches distinguish executable syntax from comments and strings", () => {
  const menuItem = "menu/item/useMenuItemCommonProps.ts";
  const menuTrigger = "menu/trigger/MenuTrigger.tsx";
  const select = "select/root/SelectRoot.tsx";
  const dialog = "dialog/title/DialogTitle.tsx";
  const drawer = "drawer/root/DrawerRoot.tsx";
  const combo = "combobox/root/AriaCombobox.tsx";
  const dismiss = "combobox/utils/ComboboxInternalDismissButton.tsx";
  const empty = "combobox/empty/ComboboxEmpty.tsx";
  stageFixture(
    (path, source) => {
      switch (path) {
        case menuItem:
          return (
            source.replace("onMouseMove(event", "onMouseMove /* retain method comment */ (event") +
            '\nconst decoy = { onMouseMove() { return "nodeItemHover"; } };\n'
          );
        case menuTrigger:
          return (
            source.replace(
              "React.useEffect(() => {\n    const doc",
              "React /* hook */ .useEffect ( () => {\n    const doc",
            ) + "\nReact.useEffect(() => 'doc.addEventListener', []);\n"
          );
        case select:
          return (
            source
              .replace(
                "    autoComplete,",
                "    /* example autoComplete, */\n    autoComplete /* kept binding note */,",
              )
              .replace("    setValidityData,", "    setValidityData /* trailing binding note */")
              .replace("{hiddenInputs}", "{ /* removed with expression */ hiddenInputs }")
              .replace(
                "validation.getValidationProps",
                "validation /* form validation */ .getValidationProps",
              ) + "\nconst decoy = <input data-message='getValidationProps' />;\n"
          );
        case dialog:
          return source.replace(
            "return useRenderElement",
            "return /* keep label anchor */ useRenderElement",
          );
        case drawer:
          return (
            source.replace(
              "new CloseWatcherCtor()",
              "new /* browser watcher */ CloseWatcherCtor ( )",
            ) + "\nReact.useEffect(() => 'CloseWatcherCtor', []);\n"
          );
        case combo:
          return (
            source.replace(
              "inputRef.current.value !== stringVal",
              "inputRef.current /* old receiver */ .value !== /* preserve comparison */ stringVal",
            ) + '\nconst decoy = "inputRef.current.value !== stringVal";\n'
          );
        case dismiss:
          return source.replace(
            "style={visuallyHiddenInput}",
            "style = { /* hidden button */ visuallyHiddenInput }",
          );
        case empty:
          return source.replace("'aria-live':", '"aria-live":');
        default:
          return source;
      }
    },
    (target, diagnostics) => {
      assert.doesNotMatch(diagnostics, /patch drift|Failed to execute codemod/);
      function read(path: string) {
        return readFileSync(join(target, path.replace(/\.tsx?$/, ".native$&")), "utf8");
      }
      assert.match(read(menuItem), /onPointerMove \/\* retain method comment \*\/ \(event/);
      assert.match(read(menuItem), /onMouseMove\(\) \{ return "nodeItemHover"; \}/);
      assert.match(read(menuTrigger), /useEffect\(\(\) => 'doc\.addEventListener', \[\]\)/);
      assert.doesNotMatch(read(menuTrigger), /addEventListener\('mouseup'/);
      assert.match(
        read(select),
        /\/\* example autoComplete, \*\/\s*autoComplete \/\* kept binding note \*\/,/,
      );
      assert.match(
        read(select),
        /validationMode,\s+\/\* trailing binding note \*\/\s+\} = useFieldRootContext/,
      );
      assert.doesNotMatch(
        read(select),
        /\n\s+setValidityData\s+\/\*|form validation|getValidationProps\(disabled|removed with expression/,
      );
      assert.match(read(select), /<input data-message='getValidationProps' \/>/);
      assert.match(read(dialog), /const element = \/\* keep label anchor \*\/ useRenderElement/);
      assert.match(read(dialog), /useNativeDialogLabel\(store, 'nativeTitle', id, element\)/);
      assert.match(read(drawer), /useEffect\(\(\) => 'CloseWatcherCtor', \[\]\)/);
      assert.doesNotMatch(read(drawer), /browser watcher/);
      assert.match(read(combo), /String\(inputValue\) !== \/\* preserve comparison \*\/ stringVal/);
      assert.match(read(combo), /const decoy = "inputRef.current.value !== stringVal"/);
      assert.match(read(dismiss), /accessible style=\{\{ position: 'absolute'/);
      assert.match(read(empty), /'aria-live': live/);
    },
    [menuItem, menuTrigger, select, dialog, drawer, combo, dismiss, empty],
  );
});

void test("native popup patches carry the registered handle trigger ID into the upstream open state", () => {
  stageFixture(
    (_path, source) => source.replace(/from '([^']+)';/g, 'from "$1";'),
    (target, diagnostics) => {
      assert.doesNotMatch(diagnostics, /Native overlay patch drift/);
      const handle = readFileSync(join(target, "utils/popups/popupHandle.native.ts"), "utf8");
      const store = readFileSync(join(target, "utils/popups/store.native.ts"), "utf8");
      assert.match(handle, /triggerElement \? triggerId \?\? undefined : undefined/);
      assert.match(store, /registeredTriggerId \?\? trigger\?\.id/);
      assert.match(store, /if \(details\.isCanceled\)\s*\{\s*return;/);
      assert.match(store, /triggerElements\.hasElement\(closeTrigger\)/);
    },
    ["utils/popups/popupHandle.ts", "utils/popups/store.ts"],
  );
});

void test("native stores keep selector subscriptions independent of Metro's module load order", () => {
  stageFixture(
    (_path, source) => source.replace(/from '([^']+)';/g, 'from "$1";'),
    (target, diagnostics) => {
      assert.doesNotMatch(diagnostics, /patch drift/);
      const store = readFileSync(join(target, "@base-ui-utils/store/useStore.native.ts"), "utf8");
      assert.match(store, /canUseRawUseSyncExternalStore \? useStoreR19 : useStoreLegacy/);
      assert.match(store, /useSyncExternalStore\(store\.subscribe, getSelection, getSelection\)/);
      assert.doesNotMatch(store, /register\(|fastHooks|useStoreFast/);
    },
    ["@base-ui-utils/store/useStore.ts"],
  );
});

void test("native combobox patches preserve the upstream selection and filtering", () => {
  stageFixture(
    (_path, source) => source.replace(/from '([^']+)';/g, 'from "$1";'),
    (target, diagnostics) => {
      assert.doesNotMatch(diagnostics, /Native combobox patch drift/);
      const read = (path: string) => readFileSync(join(target, `combobox/${path}`), "utf8");
      const root = read("root/AriaCombobox.native.tsx");
      assert.doesNotMatch(root, /@floating-ui\/react-dom|<input\b|inputRef\.current\.value/);
      assert.match(root, /new ComboboxStore/);
      assert.match(root, /flattenLeafItems/);
      assert.match(
        root,
        /onSelectedValueChange\?\.\(nextValue, eventDetails\)|onSelectedValueChange\?\.\(nextValue as any, eventDetails\)/,
      );
      assert.match(read("input/ComboboxInput.native.tsx"), /nativeComboboxInputProps\(props,/);
      assert.match(read("portal/ComboboxPortal.native.tsx"), /bridge=\{bridge\}/);
    },
    comboboxPatchTargets,
  );
});

function stageFixture(
  transform: (path: string, source: string) => string,
  verify: (target: string, diagnostics: string) => void,
  targets: readonly string[] = formPatchTargets,
  expectedStatus = 0,
) {
  const target = realpathSync(mkdtempSync(join(tmpdir(), "rnbase-ui-native-patch-")));
  try {
    for (const relative of targets) {
      const file = join(target, relative.replace(/\.tsx?$/, ".native$&"));
      const source = relative.startsWith("@base-ui-utils/")
        ? new URL(relative.replace("@base-ui-utils/", "../../utils/src/"), upstream)
        : new URL(relative, upstream);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, transform(relative, readFileSync(source, "utf8")));
    }

    const registry = join(target, "native-plan.mjs");
    const native = Object.fromEntries(
      targets.map((file) => [
        file.replace(/\.tsx?$/, ".native$&"),
        generalNativePatch(file) ?? patches.get(file)!.path,
      ]),
    );
    writeFileSync(registry, "export default " + JSON.stringify({ native }));
    const result = spawnSync(
      codemod,
      [
        "jssg",
        "run",
        "--language",
        "tsx",
        "--target",
        target,
        "--param",
        `dist=${target}`,
        "--param",
        `registry=${registry}`,
        "--allow-dirty",
        "--no-interactive",
        "--disable-analytics",
        fileURLToPath(nativePatch),
      ],
      { encoding: "utf8" },
    );
    assert.ifError(result.error);
    assert.equal(result.status, expectedStatus, result.stdout + result.stderr);
    // The CLI wraps diagnostics to the terminal width, including long source paths.
    const diagnostics = stripVTControlCharacters(result.stdout + result.stderr);
    verify(target, diagnostics.replace(/\n[ \t]*│[ \t]*/g, " "));
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
}

void test("native forms patches survive formatting and additional bindings", () => {
  stageFixture(
    (path, source) => {
      const reformatted = source.replace(/from '([^']+)';/g, 'from "$1";');
      switch (path) {
        case "form/Form.tsx":
          return reformatted
            .replace("    className,\n    validationMode", "  className, validationMode")
            .replace(
              "{element}</FormContext.Provider>",
              "\n  { element }\n</FormContext.Provider>",
            );
        case "checkbox-group/CheckboxGroup.tsx":
          return reformatted.replace(
            "clearErrors, elementRef",
            "elementRef,\nsubmitCountRef, clearErrors",
          );
        default:
          return reformatted.replace("{props.children}", "\n{ props . children }\n");
      }
    },
    (target, diagnostics) => {
      assert.doesNotMatch(diagnostics, /Native forms patch drift/);
      const form = readFileSync(join(target, "form/Form.native.tsx"), "utf8");
      assert.match(form, /className, id, validationMode/);
      assert.match(form, /const nativeContext = useNativeFormSubmit\(/);
      assert.match(form, /onSubmit, onFormSubmit, onReset,/);
      const group = readFileSync(join(target, "checkbox-group/CheckboxGroup.native.tsx"), "utf8");
      assert.match(
        group,
        /const \{\s*elementRef,\s*submitCountRef, clearErrors \} = useFormContext/,
      );
      assert.match(group, /if \(!elementRef.current\) return value/);
      assert.match(group, /getNativeCheckedValues\(validation\)/);
      const label = readFileSync(
        join(target, "internals/labelable-provider/LabelableProvider.native.tsx"),
        "utf8",
      );
      assert.match(label, /<NativeLabelProvider>\{ props \. children \}<\/NativeLabelProvider>/);
      const field = readFileSync(join(target, "field/root/FieldRoot.native.tsx"), "utf8");
      assert.match(field, /<NativeFieldFormProvider><FieldRootInner/);
      const control = readFileSync(
        join(target, "internals/field-register-control/useFieldControlRegistration.native.ts"),
        "utf8",
      );
      assert.match(control, /fields\.set\(fieldKey,/);
      assert.match(control, /registeredFieldIdRef\.current = fieldKey/);
      const register = readFileSync(
        join(target, "internals/field-register-control/useRegisterFieldControl.native.ts"),
        "utf8",
      );
      assert.match(register, /return register;/);
      const fieldControl = readFileSync(
        join(target, "field/control/FieldControl.native.tsx"),
        "utf8",
      );
      assert.match(
        fieldControl,
        /getValue = useStableCallback\(\(\) => controlledValue \?\? editedValue\.current \?\? defaultText\)/,
      );
      assert.match(
        fieldControl,
        /editedValue\.current = text;\s*\/\/[^\n]+\s+register\(undefined\);/,
      );
      assert.match(fieldControl, /registerResetter\?\.\(restoreDefault\)/);
      const error = readFileSync(join(target, "field/error/FieldError.native.tsx"), "utf8");
      assert.match(error, /lastRenderedMessage,\s*\.\.\.announcementProps,/);
    },
  );
});

void test("native forms patches diagnose missing anchors", () => {
  stageFixture(
    (path, source) =>
      path === "form/Form.tsx"
        ? source.replaceAll("focusFirstInvalid", "changedFocusName")
        : source,
    (_target, diagnostics) => {
      assert.match(diagnostics, /Native forms patch drift in form\/Form\.native\.tsx/);
      assert.match(diagnostics, /expected one declaration of focusFirstInvalid/);
    },
    ["form/Form.tsx"],
    1,
  );
});

void test("native collection patches preserve the upstream list model and state management", () => {
  stageFixture(
    (_path, source) => source.replace(/from '([^']+)';/g, 'from "$1";'),
    (target, diagnostics) => {
      assert.doesNotMatch(diagnostics, /Native collection patch drift/);
      const model = readFileSync(
        join(target, "internals/composite/list/CompositeListModel.native.ts"),
        "utf8",
      );
      assert.match(model, /shareIndex\(shadowed, registration\)/);
      assert.match(model, /node\.isConnected === false/);
      assert.match(model, /return compareNativeOrder\(a, b\)/);
      assert.match(model, /hasNativeReorder\(\)\s*\{\s*return !isInDocumentOrder/);
      const list = readFileSync(
        join(target, "internals/composite/list/CompositeList.native.tsx"),
        "utf8",
      );
      assert.match(list, /if \(list\.dirty \|\| list\.hasNativeReorder\(\)\)/);
      const tabs = readFileSync(join(target, "tabs/root/TabsRoot.native.tsx"), "utf8");
      assert.match(tabs, /onValueChangeProp\?\.\(newValue, eventDetails\)/);
      assert.match(tabs, /getBoundingClientRect\?\.\(\)/);
      const toastManager = readFileSync(join(target, "toast/useToastManager.native.ts"), "utf8");
      assert.match(toastManager, /actionProps\?: .*NativeHostProps<'button'>/);
    },
    collectionPatchTargets,
  );
});

void test("shared rules handle ordinary components without a file-specific package", () => {
  const header = "accordion/header/AccordionHeader.tsx";
  assert.equal(patches.has(header), false);
  assert.equal(generalNativePatch(header), undefined);
  const meter = "meter/indicator/MeterIndicator.tsx";
  const progress = "progress/indicator/ProgressIndicator.tsx";
  assert.ok(generalNativePatch(meter));
  assert.equal(generalNativePatch(meter), generalNativePatch(progress));
  assert.equal(patches.has(meter) || patches.has(progress), false);
});

void test("a former override preserves independent upstream exports and existing hook bodies", () => {
  const context = "navigation-menu/positioner/NavigationMenuPositionerContext.ts";
  stageFixture(
    (_path, source) =>
      source.replace("return context;", "trackConsumer(context);\n  return context;") +
      "\nexport const additionalContext = React.createContext(null);\n",
    (target) => {
      const source = readFileSync(join(target, context.replace(".ts", ".native.ts")), "utf8");
      assert.match(source, /trackConsumer\(context\);\s*return context;/);
      assert.match(source, /export const additionalContext = React.createContext\(null\)/);
      assert.match(source, /arrowStyles\?: ViewStyle/);
    },
    [context],
  );
  stageFixture(
    (_path, source) =>
      source + "\nimport type { Side } from '../../internals/useAnchorPositioning';\n",
    (_target, diagnostics) =>
      assert.match(
        diagnostics,
        /expected one statement matching .*useAnchorPositioning.*, found 2/,
      ),
    [context],
    1,
  );
});
