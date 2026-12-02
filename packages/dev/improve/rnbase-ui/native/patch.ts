import type { Edit, SgNode, Transform } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { patchCollections } from "#collections";
import { patchComboboxes } from "#comboboxes";
import { patchOverlays } from "#overlays";
import { patchMenus } from "#menus";
import { patchRanges } from "#ranges";
import { patchSelects } from "#selects";

type Node = SgNode<TSX>;

const patch: Transform<TSX> = async (source, { params, targetDir }) => {
  const filename = source.filename().replaceAll("\\", "/");
  const dist = (params.dist ?? targetDir).replaceAll("\\", "/").replace(/\/$/, "");
  const file = filename.startsWith(`${dist}/`)
    ? filename.slice(dist.length + 1)
    : filename.replace(/^\.\//, "");
  const root = source.root();
  const edits: Edit[] = [];

  function one<T extends Node>(matches: T[], description: string) {
    if (matches.length !== 1) {
      throw new Error(
        `Native forms patch drift in ${file}: expected one ${description}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function importFrom(module: string) {
    return one(
      root
        .findAll<"import_statement">({ rule: { kind: "import_statement" } })
        .filter((node) => node.field("source").text().slice(1, -1) === module),
      `import from ${module}`,
    );
  }

  function removeImportBinding(module: string, name: string) {
    const specifier = one(
      root
        .findAll<"import_specifier">({ rule: { kind: "import_specifier" } })
        .filter(
          (node) =>
            node.field("name").text() === name &&
            node
              .ancestors()
              .some(
                (ancestor) =>
                  ancestor.is("import_statement") &&
                  ancestor.field("source").text().slice(1, -1) === module,
              ),
        ),
      `${name} import from ${module}`,
    );
    const bindings = specifier.parent();
    const declaration = specifier.ancestors().find((ancestor) => ancestor.is("import_statement"));
    if (!bindings || !declaration) {
      throw new Error(
        `Native forms patch drift in ${file}: missing import declaration for ${name}`,
      );
    }
    const siblings = bindings
      .children()
      .filter((node) => node.is("import_specifier") && node.id() !== specifier.id());
    edits.push(
      siblings.length === 0
        ? declaration.replace("")
        : bindings.replace(`{ ${siblings.map((node) => node.text()).join(", ")} }`),
    );
  }

  function valueOf(name: string, callee: string) {
    const declaration = one(
      root
        .findAll<"variable_declarator">({ rule: { kind: "variable_declarator" } })
        .filter((node) => node.field("name").text() === name),
      `declaration of ${name}`,
    );
    const value = declaration.field("value");
    if (
      !value?.matches({
        rule: { kind: "call_expression", has: { field: "function", pattern: callee } },
      })
    ) {
      throw new Error(`Native forms patch drift in ${file}: expected ${name} to use ${callee}`);
    }
    return value;
  }

  function after(node: Node, text: string) {
    const index = node.range().end.index;
    edits.push({ startPos: index, endPos: index, insertedText: text });
  }

  function before(node: Node, text: string) {
    const index = node.range().start.index;
    edits.push({ startPos: index, endPos: index, insertedText: text });
  }

  function matching(pattern: string) {
    return one(root.findAll({ rule: { pattern } }), pattern);
  }

  function wrapProviderChild(provider: string, childName: string, wrapper: string) {
    const providerElement = one(
      root.findAll<"jsx_element">({ rule: { kind: "jsx_element" } }).filter((node) => {
        const opening = node.children().find((child) => child.is("jsx_opening_element"));
        return opening?.is("jsx_opening_element") && opening.field("name")?.text() === provider;
      }),
      provider,
    );
    const child = one(
      providerElement.children().filter(
        (node) =>
          node.is("jsx_expression") &&
          node
            .children()
            .find((part) => part.isNamed())
            ?.matches({ rule: { pattern: childName } }),
      ),
      `${provider} child`,
    );
    edits.push(child.replace(`<${wrapper}>${child.text()}</${wrapper.split(" ")[0]}>`));
  }

  if (file === "@base-ui-utils/useAnimationFrame.native.ts") {
    const scheduler = one(
      root
        .findAll({ rule: { kind: "class_declaration" } })
        .filter((node) => node.field("name")?.text() === "Scheduler"),
      "animation frame scheduler",
    );
    const policyComment = one(
      scheduler.findAll({ rule: { kind: "comment", regex: "never calls the native" } }),
      "animation frame cancellation policy",
    );
    const clockComment = one(
      scheduler.findAll({
        rule: { kind: "comment", regex: "In a test environment with fake timers" },
      }),
      "animation frame clock policy",
    );
    const state = one(
      scheduler
        .field("body")
        .children()
        .filter((member) => member.field("name")?.text() === "isScheduled"),
      "scheduled animation frame state",
    );
    edits.push(
      policyComment.replace(
        "/* Share each native frame across callbacks and release it once its final consumer cancels. */",
      ),
      clockComment.replace(
        "/* A test can replace the animation-frame clock while a frame is pending. */",
      ),
      state.replace("cancelFrame: (() => void) | null = null"),
      matching("this.isScheduled = false").replace("this.cancelFrame = null"),
      matching("if (!this.isScheduled || didRAFChange) { $$$BODY }").replace(
        `if (!this.cancelFrame || didRAFChange) {
      this.cancelPendingFrame();
      const cancel = globalThis.cancelAnimationFrame.bind(globalThis);
      const handle = requestAnimationFrame((timestamp) => {
        if (this.cancelFrame === cancelFrame) this.tick(timestamp);
      });
      const cancelFrame = () => cancel(handle);
      this.cancelFrame = cancelFrame;
    }`,
      ),
      matching("this.callbacksCount -= 1;").replace(
        `this.callbacksCount -= 1;
    if (this.callbacksCount === 0) {
      this.cancelPendingFrame();
      this.callbacks = [];
      this.startId = this.nextId;
    }`,
      ),
      matching("previous.callbacks = [];").replace(
        "previous.cancelPendingFrame();\n  previous.callbacks = [];",
      ),
    );
    const body = scheduler.field("body");
    before(
      body.children().at(-1)!,
      `
  cancelPendingFrame() {
    const cancel = this.cancelFrame;
    this.cancelFrame = null;
    cancel?.();
  }
`,
    );
  }

  if (file === "@base-ui-utils/store/useStore.native.ts") {
    // Metro can require this module inside a fastComponent render, after its setup has run.
    // Use the upstream per-selector subscription to keep hook order independent of load order.
    const fastHookImports = root
      .findAll({ rule: { kind: "import_statement" } })
      .filter((node) => node.field("source")?.text().slice(1, -1) === "../fastHooks");
    if (fastHookImports.length !== 2) {
      throw new Error(`Native store patch drift in ${file}: expected both fastHooks imports`);
    }
    edits.push(
      matching("canUseRawUseSyncExternalStore ? useStoreFast : useStoreLegacy").replace(
        "canUseRawUseSyncExternalStore ? useStoreR19 : useStoreLegacy",
      ),
      ...fastHookImports.map((node) => node.replace("")),
      matching("register($HOOKS);").replace(""),
      one(
        root.findAll({
          rule: {
            kind: "export_statement",
            has: {
              kind: "type_alias_declaration",
              has: { field: "name", regex: "^StoreInstance$" },
            },
          },
        }),
        "StoreInstance export",
      ).replace(""),
      one(
        root.findAll({
          rule: {
            kind: "function_declaration",
            has: { field: "name", regex: "^useStoreFast$" },
          },
        }),
        "useStoreFast declaration",
      ).replace(""),
    );
  }

  if (file === "checkbox-group/CheckboxGroup.native.tsx") {
    const originalImport = importFrom("../field/root/useFieldValidation");
    edits.push(
      originalImport.replace(
        "import { getNativeCheckedValues } from '../field/root/useFieldValidation.native';",
      ),
    );
    edits.push(
      valueOf("getFormValue", "useStableCallback").replace(`useStableCallback(() => {
    if (!elementRef.current) return value;
    const checkedValues = getNativeCheckedValues(validation);
    return checkedValues ? value.filter((item) => checkedValues.has(item)) : value;
  })`),
    );
  }

  if (file === "internals/labelable-provider/LabelableProvider.native.tsx") {
    after(
      importFrom("./LabelableContext"),
      "\nimport { NativeLabelProvider } from './NativeLabelContext.native';",
    );
    wrapProviderChild("LabelableContext.Provider", "props.children", "NativeLabelProvider");
  }

  if (file === "field/root/FieldRoot.native.tsx") {
    after(
      importFrom("../../internals/form-context/FormContext"),
      "\nimport { NativeFieldFormProvider } from '../../internals/form-context/NativeFieldFormProvider.native';",
    );
    const inner = matching("<FieldRootInner {...componentProps} ref={forwardedRef} />");
    edits.push(inner.replace(`<NativeFieldFormProvider>${inner.text()}</NativeFieldFormProvider>`));
  }

  if (file === "internals/field-register-control/useFieldControlRegistration.native.ts") {
    const context = matching("const { formRef } = useFormContext();");
    after(context, "\n  const fieldKey = React.useId();");
    const idUsages = root.findAll({
      rule: {
        any: [
          { pattern: "formRef.current.fields.set(registration.id, $ENTRY)" },
          { pattern: "formRef.current.fields.delete(id)" },
          { pattern: "fields.delete(id)" },
          { pattern: "registeredFieldIdRef.current = registration.id" },
        ],
      },
    });
    if (idUsages.length !== 5) {
      throw new Error(`Native forms patch drift in ${file}: expected five registry key usages`);
    }
    for (const usage of idUsages) {
      const key = usage.is("assignment_expression")
        ? usage.field("right")
        : usage
            .field("arguments")
            .children()
            .find((child) => child.isNamed());
      if (!key) {
        throw new Error(`Native forms patch drift in ${file}: registry key is missing`);
      }
      edits.push(key.replace("fieldKey"));
    }
    for (const deps of [
      "[formRef, getValueForForm, invalid, name, setRegisteredFieldName, validate, validityData]",
      "[formRef]",
    ]) {
      const array = matching(deps);
      const openBracket = array.children().find((node) => node.is("["))!;
      after(openBracket, "fieldKey, ");
    }
  }

  if (
    file === "field/description/FieldDescription.native.tsx" ||
    file === "field/error/FieldError.native.tsx"
  ) {
    const isError = file.startsWith("field/error");
    after(
      importFrom("../../internals/labelable-provider/LabelableContext"),
      "\nimport { useNativeFieldMessage } from '../../internals/labelable-provider/NativeLabelContext.native';",
    );
    const element = valueOf("element", "useRenderElement");
    const declaration = element.parent()?.parent();
    if (!declaration?.is("lexical_declaration")) {
      throw new Error(`Native forms patch drift in ${file}: render declaration is missing`);
    }
    before(
      declaration,
      isError
        ? `const announcementProps = useNativeFieldMessage({
    render, children: elementProps.children ?? errorMessage, visible: rendered, announce: true,
  });
  `
        : "useNativeFieldMessage({ render, children: elementProps.children });\n  ",
    );
    if (isError) {
      const children = matching("rendered ? errorMessage : lastRenderedMessage");
      after(children.parent(), ",\n        ...announcementProps");
    }
  }

  if (file === "form/Form.native.tsx") {
    after(
      importFrom("../internals/useValueChanged"),
      `
import { NativeFormContext } from '../internals/form-context/NativeFormContext.native';
import { focusFirstInvalidNative, useNativeFormSubmit } from './useNativeFormSubmit.native';
import { resolveRenderedId } from '../internals/resolveRenderedId';`,
    );
    removeImportBinding("../internals/createBaseUIEventDetails", "createGenericEventDetails");
    edits.push(
      importFrom("../internals/reasons").replace(
        "import type { REASONS } from '../internals/reasons';",
      ),
    );

    const formBindings = one(
      root
        .findAll<"variable_declarator">({ rule: { kind: "variable_declarator" } })
        .filter(
          (node) =>
            node.field("name").is("object_pattern") &&
            node.field("value")?.text() === "componentProps",
        ),
      "Form prop bindings",
    ).field("name");
    const className = one(
      formBindings.children().filter((node) => node.text() === "className"),
      "className binding",
    );
    after(className, ", id");
    edits.push(
      valueOf("focusFirstInvalid", "useStableCallback").replace(
        "useStableCallback(() => focusFirstInvalidNative(formRef.current.fields))",
      ),
    );

    const element = valueOf("element", "useRenderElement");
    const declaration = element.parent()?.parent();
    if (!declaration?.is("lexical_declaration")) {
      throw new Error(`Native forms patch drift in ${file}: missing Form render declaration`);
    }
    const context = valueOf("contextValue", "React.useMemo").parent().parent();
    after(
      context,
      `
  const nativeContext = useNativeFormSubmit({
    id: resolveRenderedId(componentProps, id), context: contextValue,
    submittedRef, focusFirstInvalid, onSubmit, onFormSubmit, onKeyDown: elementProps.onKeyDown,
  });`,
    );
    edits.push(
      element.replace(`useRenderElement('form', componentProps, {
    ref: [forwardedRef, elementRef],
    props: [{ id }, elementProps],
  })`),
    );
    wrapProviderChild(
      "FormContext.Provider",
      "element",
      "NativeFormContext.Provider value={nativeContext}",
    );

    const obsolete = one(
      root
        .findAll<"function_declaration">({ rule: { kind: "function_declaration" } })
        .filter((node) => node.field("name").text() === "comesBeforeInSameTree"),
      "DOM ordering helper",
    );
    edits.push(obsolete.replace(""));
    const comment = obsolete.prev();
    if (comment?.is("comment") && comment.text().includes("eslint-disable no-bitwise")) {
      edits.push(comment.replace(""));
    }
  }

  if (edits.length > 0) {
    return root.commitEdits(edits);
  }
  return (
    patchSelects(root, file) ??
    patchComboboxes(root, file) ??
    patchCollections(root, file) ??
    patchRanges(root, file) ??
    patchOverlays(root, file) ??
    patchMenus(root, file)
  );
};

export default patch;
