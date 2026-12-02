import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

type Node = SgNode<TSX>;

export function patchCollections(root: Node, file: string) {
  const edits: Edit[] = [];

  function one(pattern: string) {
    const matches = root.findAll({ rule: { pattern } });
    if (matches.length !== 1) {
      throw new Error(
        `Native collection patch drift in ${file}: expected one ${pattern}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function remove(pattern: string) {
    edits.push(one(pattern).replace(""));
  }

  function importFrom(module: string) {
    const nodes = root
      .findAll<"import_statement">({ rule: { kind: "import_statement" } })
      .filter((node) => node.field("source").text().slice(1, -1) === module);
    if (nodes.length !== 1) {
      throw new Error(
        `Native collection patch drift in ${file}: expected one import from ${module}`,
      );
    }
    return nodes[0];
  }

  switch (file) {
    case "internals/composite/list/CompositeList.native.tsx": {
      edits.push(one("list.dirty").replace("list.dirty || list.hasNativeReorder()"));
      break;
    }
    case "internals/composite/list/CompositeListModel.native.ts": {
      const connectionChecks = root.findAll({ rule: { pattern: "!node.isConnected" } });
      if (connectionChecks.length !== 2) {
        throw new Error(
          `Native collection patch drift in ${file}: expected two connection predicates`,
        );
      }
      connectionChecks.forEach((check) => edits.push(check.replace("node.isConnected === false")));
      edits.push(
        one("a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1").replace(
          "compareNativeOrder(a, b)",
        ),
      );
      const anchor = importFrom("./CompositeListContext");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport { compareNativeOrder } from './compareNativeOrder.native';`,
        ),
      );
      edits.push(
        one("textRef?.current?.textContent ?? item.element.textContent").replace(
          "textRef?.current?.textContent ?? item.element.textContent ?? null",
        ),
      );
      const flushMethods = root
        .findAll<"method_definition">({
          rule: { kind: "method_definition" },
        })
        .filter((node) => node.field("name")?.text() === "flush");
      if (flushMethods.length !== 1) {
        throw new Error(`Native collection patch drift in ${file}: expected one flush method`);
      }
      const [flush] = flushMethods;
      edits.push({
        startPos: flush.range().start.index,
        endPos: flush.range().start.index,
        insertedText: `hasNativeReorder() {
    return !isInDocumentOrder(this.#observedNodes);
  }

  `,
      });
      break;
    }
    case "accordion/panel/AccordionPanel.native.tsx":
    case "collapsible/panel/CollapsiblePanel.native.tsx": {
      const accordion = file.startsWith("accordion/");
      const cssVars = accordion ? "AccordionPanelCssVars" : "CollapsiblePanelCssVars";
      edits.push(importFrom(`./${cssVars}`).replace(""));
      remove("const resolvedStyle = resolveStyle(style, $STATE);");
      edits.push(importFrom("../../utils/resolveStyle").replace(""));
      const cssPair = root
        .findAll({ rule: { kind: "pair" } })
        .find(
          (node) =>
            node.field("key").text() === "style" &&
            node.field("value").find({ rule: { pattern: `${cssVars}.$VAR` } }) !== null,
        );
      if (!cssPair) {
        throw new Error(`Native collection patch drift in ${file}: panel style property missing`);
      }
      if (accordion) {
        const comma = cssPair.next();
        edits.push({
          startPos: cssPair.range().start.index,
          endPos: comma?.is(",") ? comma.range().end.index : cssPair.range().end.index,
          insertedText: "",
        });
      } else {
        edits.push(cssPair.parent().replace("undefined"));
      }
      edits.push(one("resolvedStyle ? { style: resolvedStyle } : undefined").replace("undefined"));
      edits.push(
        one(
          "shouldPreventOpenAnimation ? { style: { animationName: 'none' } } : undefined",
        ).replace("undefined"),
      );
      const renderProps = one("{ ...componentProps, style: undefined }");
      edits.push(renderProps.replace("componentProps"));
      break;
    }
    case "collapsible/root/useCollapsibleRoot.native.ts": {
      const anchor = importFrom("../../internals/useBaseUiId");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport { useNativeCollapsibleTransition } from './useNativeCollapsibleTransition.native';`,
        ),
      );
      edits.push(
        one("useTransitionStatus(open, true, true)").replace(
          "useNativeCollapsibleTransition(open)",
        ),
      );
      break;
    }
    case "tabs/root/TabsRoot.native.tsx": {
      for (const name of ["old", "new"]) {
        edits.push(
          one(`${name}Tab.getBoundingClientRect()[positionProp]`).replace(
            `${name}Tab.getBoundingClientRect?.()[positionProp] ?? tabMap.get(${name}Tab)!.index`,
          ),
        );
      }
      break;
    }
    case "tabs/panel/TabsPanel.native.tsx": {
      edits.push(
        one("const id = useBaseUiId();").replace(
          "const id = resolveRenderedId(componentProps, useBaseUiId()) || undefined;",
        ),
      );
      const anchor = importFrom("../../internals/useBaseUiId");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';`,
        ),
      );
      const animationImport = importFrom("../../internals/useOpenChangeComplete");
      edits.push(animationImport.replace(""));
      edits.push(
        one("useOpenChangeComplete($PARAMS);").replace(
          "useIsoLayoutEffect(() => { if (!open && mounted) { setMounted(false); } }, [open, mounted, setMounted]);",
        ),
      );
      const inert = one("inertValue(!open)");
      edits.push(inert.parent().replace("'aria-hidden': !open || undefined"));
      edits.push(importFrom("@base-ui/utils/inertValue").replace(""));
      break;
    }
    case "toolbar/button/ToolbarButton.native.tsx": {
      const props = one("render ? { disabled } : EMPTY_OBJECT").parent();
      const getter = props.children().find((child) => child.text() === "getButtonProps");
      if (!getter) throw new Error("Native toolbar button patch is missing its props getter");
      edits.push(
        getter.replace(`(merged) => {
          const { role, ...buttonProps } = getButtonProps({
            ...merged,
            onKeyDown: disabled ? undefined : merged.onKeyDown,
          });
          const rendersComponent = React.isValidElement(render) && typeof render.type !== 'string';
          return {
            ...buttonProps,
            // The rendered control needs the logical state before it maps its own host props.
            ...(rendersComponent && disabled ? { disabled } : {}),
            ...(rendersComponent && merged.role === undefined ? {} : { role }),
          };
        }`),
      );
      break;
    }
    case "toolbar/input/ToolbarInput.native.tsx": {
      const anchor = importFrom("../../internals/composite/item/CompositeItem");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport { useToolbarInputNavigation } from './useToolbarInputNavigation.native';`,
        ),
      );
      const itemMetadata = one("const itemMetadata = React.useMemo($CALLBACK, $DEPS);");
      edits.push(
        itemMetadata.replace(`const { canNavigateFromInput, inputNavigationProps } = useToolbarInputNavigation(componentProps, disabled, orientation);
  const itemMetadata = React.useMemo(
    () => ({ disabled, focusableWhenDisabled, canNavigateFromInput }),
    [disabled, focusableWhenDisabled, canNavigateFromInput],
  );`),
      );
      edits.push(
        one("[defaultProps, elementProps, focusableWhenDisabledProps]").replace(
          "[inputNavigationProps, defaultProps, elementProps, focusableWhenDisabledProps]",
        ),
      );
      edits.push(
        one(
          "const { props: focusableWhenDisabledProps } = useFocusableWhenDisabled($PARAMS);",
        ).replace(
          "const { props: { onKeyDown: _preventDisabledTextKey, ...focusableWhenDisabledProps } } = useFocusableWhenDisabled(" +
            one("useFocusableWhenDisabled($PARAMS)").field("arguments").text().slice(1, -1) +
            ");",
        ),
      );
      break;
    }
    case "toast/action/ToastAction.native.tsx":
    case "toast/close/ToastClose.native.tsx": {
      const anchor = importFrom("../../internals/useRenderElement");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport { markToastControlTouch } from '../utils/ToastNativeParts.native';`,
        ),
      );
      if (file.includes("/action/")) {
        const props = one(
          "[elementProps, toast.actionProps, getButtonProps, { children: computedChildren }]",
        );
        edits.push(props.replace(`[{ onTouchStart: markToastControlTouch }, ...${props.text()}]`));
      } else {
        const hidden = one("!expanded && !hasFocus").parent();
        edits.push(hidden.replace("onTouchStart: markToastControlTouch"));
      }
      break;
    }
    case "toast/utils/useToastLabelPart.native.ts": {
      const anchor = importFrom("./isRenderableNode");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport { useToastNativeLabel } from './ToastNativeParts.native';`,
        ),
      );
      const shouldRender = one("const shouldRender = hasRenderableChildren(element);");
      edits.push(
        shouldRender.replace(
          `${shouldRender.text()}\n  useToastNativeLabel(element, id, shouldRender);`,
        ),
      );
      break;
    }
    case "toast/provider/ToastProvider.native.tsx": {
      const anchor = importFrom("../store");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport { ToastNativeLifecycle } from './ToastNativeLifecycle.native';`,
        ),
      );
      const synchronizer = one(
        "<ToastProviderPropsSynchronizer store={store} timeout={timeout} limit={limit} />",
      );
      edits.push(
        synchronizer.replace(
          `${synchronizer.text()}\n      <ToastNativeLifecycle store={store} />`,
        ),
      );
      break;
    }
    case "toast/store.native.ts": {
      const closing = one("closeAll || item.id === toastId");
      edits.push(closing.replace(`item.transitionStatus !== 'ending' && (${closing.text()})`));
      const focus = one("const activeEl = activeElement(ownerDocument(this.state.viewport));");
      edits.push(
        focus.replace(
          "if (!this.state.viewport?.ownerDocument?.activeElement) { return; }\n    const activeEl = activeElement(this.state.viewport.ownerDocument);",
        ),
      );
      break;
    }
    case "toast/useToastManager.native.ts": {
      const anchor = importFrom("./positioner/ToastPositioner");
      edits.push(
        anchor.replace(
          `${anchor.text()}\nimport type { NativeHostProps, NativeHostStyle } from '../rn-host';`,
        ),
      );
      const prop = root
        .findAll<"property_signature">({ rule: { kind: "property_signature" } })
        .find((node) => node.field("name").text() === "actionProps");
      if (!prop) {
        throw new Error(`Native collection patch drift in ${file}: toast action props missing`);
      }
      edits.push(
        prop
          .field("type")
          .replace(
            ": (Omit<React.ComponentPropsWithoutRef<'button'>, 'style'> & NativeHostProps<'button'> & { style?: NativeHostStyle }) | undefined",
          ),
      );
      break;
    }
  }

  return edits.length ? root.commitEdits(edits) : null;
}
