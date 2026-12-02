import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
type Node = SgNode<TSX>;

export function createPatchEdits(root: Node, file: string) {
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
        .filter((node) => node.field("source")?.text().slice(1, -1) === module),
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
                  ancestor.field("source")?.text().slice(1, -1) === module,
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
  return {
    edits,
    one,
    importFrom,
    removeImportBinding,
    valueOf,
    after,
    before,
    matching,
    wrapProviderChild,
  };
}
