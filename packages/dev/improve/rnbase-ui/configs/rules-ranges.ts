import { requireNode } from "#patch";
import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#rules/property-name";
type Node = SgNode<TSX>;

export function createRangesEdits(root: Node, file: string) {
  const edits: Edit[] = [];
  function one(pattern: string, kind?: string) {
    const matches = root
      .findAll({ rule: { pattern } })
      .filter((node) => !kind || node.kind() === kind);
    if (matches.length !== 1) {
      throw new Error(
        `Native range patch drift in ${file}: expected one ${pattern}, found ${matches.length}`,
      );
    }
    return matches[0];
  }

  function replace(pattern: string, text = "", kind?: string) {
    edits.push(one(pattern, kind).replace(text));
  }

  function prop(name: string, replacement: string | ((property: string) => string)) {
    const matches = root
      .findAll<"pair">({ rule: { kind: "pair" } })
      .filter((node) => propertyName(node.field("key")) === name);
    if (matches.length !== 1) {
      throw new Error(
        `Native range patch drift in ${file}: expected one property ${name}, found ${matches.length}`,
      );
    }
    const [property] = matches;
    edits.push(
      property.replace(
        typeof replacement === "string" ? replacement : replacement(property.text()),
      ),
    );
  }

  function inputProps(spread = "") {
    const declaration = root
      .findAll<"variable_declarator">({ rule: { kind: "variable_declarator" } })
      .find((node) => node.field("name").text() === "inputProps");
    if (!declaration) throw new Error(`Native range patch drift in ${file}: missing inputProps`);
    edits.push(requireNode(declaration.field("type"), "type").replace(""));
    const start = requireNode(declaration.field("value"), "value").range().start.index + 1;
    if (spread) edits.push({ startPos: start, endPos: start, insertedText: ` ${spread},` });
  }

  function nativeRenderProps(host: "TextInput" | "View") {
    const generic = root
      .findAll<"generic_type">({ rule: { kind: "generic_type" } })
      .find((node) => node.field("name").text() === "BaseUIComponentProps");
    if (!generic)
      throw new Error(`Native range patch drift in ${file}: missing BaseUIComponentProps`);
    const argumentsList = generic
      .field("type_arguments")
      .children()
      .filter((node) => node.isNamed());
    const nativeProps = `React.ComponentPropsWithRef<typeof import('react-native').${host}>`;
    if (argumentsList.length === 3) {
      edits.push(argumentsList[2].replace(nativeProps));
    } else if (argumentsList.length === 2) {
      const state = argumentsList[1];
      edits.push(state.replace(`${state.text()}, ${nativeProps}`));
    } else {
      throw new Error(
        `Native range patch drift in ${file}: unexpected BaseUIComponentProps arguments`,
      );
    }
  }

  function importAfter(source: string, text: string) {
    const anchors = root
      .findAll<"import_statement">({ rule: { kind: "import_statement" } })
      .filter((node) => node.field("source")?.text().slice(1, -1) === source);
    if (anchors.length === 0) {
      throw new Error(`Native range patch drift in ${file}: expected import from ${source}`);
    }
    edits.push(anchors[0].replace(`${anchors[0].text()}\n${text}`));
  }

  function findMethod(name: string) {
    const methods = root
      .findAll<"method_definition">({ rule: { kind: "method_definition" } })
      .filter((node) => node.field("name").text() === name);
    if (methods.length !== 1) {
      throw new Error(
        `Native range patch drift in ${file}: expected one method ${name}, found ${methods.length}`,
      );
    }
    return methods[0];
  }

  function method(name: string, text: string) {
    edits.push(findMethod(name).replace(text));
  }

  function hiddenField() {
    const inputs = root
      .findAll<"jsx_self_closing_element">({ rule: { kind: "jsx_self_closing_element" } })
      .filter((node) => node.field("name")?.text() === "input");
    if (inputs.length !== 1) {
      throw new Error(`Native range patch drift in ${file}: expected one hidden input`);
    }
    return inputs[0];
  }
  return {
    edits,
    one,
    replace,
    prop,
    inputProps,
    nativeRenderProps,
    importAfter,
    findMethod,
    method,
    hiddenField,
  };
}
