import type { Transform, Edit } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

// Utility types ship in their own npm package. Resolve native refs inside that package
// and supply the animation frame callback signature for consumers without lib.dom.
const transform: Transform<TSX> = async (source, { params }) => {
  const file = source
    .filename()
    .replaceAll("\\", "/")
    .replace((params.dist + "/").replaceAll("\\", "/"), "");
  const root = source.root();
  const edits: Edit[] = [];
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const specifier = statement.field("source");
    if (!specifier || !/^(?:\.\.\/)+rn-host\.native\.js$/.test(specifier.text().slice(1, -1)))
      continue;
    const depth = file.replace(/^\.\//, "").split("/").length - 1;
    const relative = depth ? "../".repeat(depth) : "./";
    edits.push(specifier.replace(JSON.stringify(relative + "nativeHostTypes.js")));
  }
  if (
    file.endsWith(".native.d.ts") &&
    root.find({ rule: { kind: "type_identifier", regex: "^FrameRequestCallback$" } }) &&
    !root
      .findAll({ rule: { kind: "type_alias_declaration" } })
      .some((alias) => alias.field("name")?.text() === "FrameRequestCallback")
  ) {
    edits.push({
      startPos: 0,
      endPos: 0,
      insertedText: "type FrameRequestCallback = (time: number) => void;\n",
    });
  }
  return edits.length ? root.commitEdits(edits) : null;
};
export default transform;
