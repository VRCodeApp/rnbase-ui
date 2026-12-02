import { requireNode, definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";

import { createPatchEdits } from "@-/dev.improve.rnbase-ui.configs/edits";
export default definePatch({
  native: (root, file) => {
    const { edits, one, importFrom, removeImportBinding, valueOf, after, wrapProviderChild } =
      createPatchEdits(root, file);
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
    const context = requireNode(
      valueOf("contextValue", "React.useMemo").parent(),
      "parent",
    ).parent();
    after(
      requireNode(context, "context"),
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
    return root.commitEdits(edits);
  },
});
