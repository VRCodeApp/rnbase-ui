import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

type Node = SgNode<TSX>;

const selectTrigger = "select/trigger/SelectTrigger.tsx";

const prepareTypeahead = (flush: string) => `onKeyDown(event) {
        if (
          timeoutFocus.isStarted() &&
          !store.state.mounted &&
          !store.state.forceMounted &&
          !disabled &&
          !readOnly &&
          !store.state.multiple &&
          event.key.length === 1 &&
          event.key !== ' ' &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          timeoutFocus.clear();
          ${flush}(() => store.set('forceMounted', true));
        }
      }`;

export function patchSelectTriggerFocus(
  root: Node,
  file: string,
  edits: Edit[],
  uniqueName: (name: string) => string,
) {
  if (file !== selectTrigger) return undefined;

  const [timer, duplicate] = root.findAll({
    rule: { pattern: "timeoutFocus.start(0, () => { store.set('forceMounted', true); })" },
  });
  const focus = timer?.parent()?.parent()?.parent();
  if (!focus?.is("method_definition") || focus.field("name")?.text() !== "onFocus" || duplicate) {
    throw new Error(
      `Select trigger typeahead patch drift in ${file}: expected the focus mount timer`,
    );
  }

  const [keydown, extraKeydown] =
    focus
      .parent()
      ?.children()
      .filter(
        (node) => node.is("method_definition") && node.field("name")?.text() === "onKeyDown",
      ) ?? [];
  if (keydown) {
    if (
      !extraKeydown &&
      keydown.matches({
        rule: {
          pattern: {
            context: `({ ${prepareTypeahead("$FLUSH")} })`,
            selector: "method_definition",
          },
        },
        constraints: { FLUSH: { regex: "^flushSync(_[0-9]+)?$" } },
      })
    ) {
      return undefined;
    }
    throw new Error(`Select trigger typeahead patch drift in ${file}: unexpected keydown handler`);
  }

  // Preserve deferred registration on pointer focus. If a character arrives first, commit
  // the options before mergeProps calls the root's typeahead handler for that same key.
  const flush = uniqueName("flushSync");
  const end = focus.range().end.index;
  edits.push({ startPos: end, endPos: end, insertedText: `,\n      ${prepareTypeahead(flush)}` });
  const specifier = flush === "flushSync" ? flush : `flushSync as ${flush}`;
  return `import { ${specifier} } from "../../rn-react-dom";`;
}
