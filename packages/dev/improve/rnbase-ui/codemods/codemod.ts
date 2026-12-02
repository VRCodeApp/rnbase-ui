import type { Edit, SgNode, Transform } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

type Node = SgNode<TSX>;

function relativeImport(file: string, target: string) {
  const from = file.split("/").slice(0, -1);
  const to = target.split("/");
  while (from.length && to.length && from[0] === to[0]) {
    from.shift();
    to.shift();
  }
  const relative = "../".repeat(from.length) + to.join("/");
  return relative.startsWith(".") ? relative : `./${relative}`;
}

function moduleTarget(source: string, reactExports: Record<string, string>) {
  if (source.startsWith("@base-ui/utils/")) {
    return `@base-ui-utils/${source.slice("@base-ui/utils/".length)}`;
  }
  if (source === "@base-ui/react" || source.startsWith("@base-ui/react/")) {
    const target = reactExports[source.replace("@base-ui/react", ".")];
    if (!target) {
      throw new Error(`Unmapped Base UI export: ${source}`);
    }
    return target.replace(/^\.\/src\//, "").replace(/\.tsx?$/, "");
  }
  switch (source) {
    case "react-dom":
      return "rn-react-dom";
    case "#formatErrorMessage":
      return "@base-ui-utils/formatErrorMessage";
    case "#prehydration/slider/thumb":
      return "slider/thumb/prehydrationScript.min";
    case "#prehydration/tabs/indicator":
      return "tabs/indicator/prehydrationScript.min";
    default:
      return undefined;
  }
}

function aliasInsertionPoint(root: Node) {
  // Imports can follow a directive such as 'use client'. Keep both before the aliases.
  let position = 0;
  for (const statement of root.children()) {
    if (statement.kind() === "comment") {
      continue;
    }
    if (
      statement.kind() !== "hash_bang_line" &&
      statement.kind() !== "import_statement" &&
      (statement.kind() !== "expression_statement" || statement.children()[0]?.kind() !== "string")
    ) {
      break;
    }
    position = statement.range().end.index;
  }
  return position;
}

const transform: Transform<TSX> = async (source, { params, targetDir, language }) => {
  const filename = source.filename().replaceAll("\\", "/");
  const dist = (params.dist ?? targetDir).replaceAll("\\", "/").replace(/\/$/, "");
  const file = filename.startsWith(`${dist}/`)
    ? filename.slice(dist.length + 1)
    : filename.replace(/^\.\//, "");
  const { default: plan } = await import(params.registry);
  const standalone: string[] = plan.preserveHostImports ?? [];
  if (standalone.includes(file)) return null;
  const root = source.root();
  const edits: Edit[] = [];
  const imports: string[] = [];
  const aliases = new Map<string, string>();
  const usedNames = new Set(root.findAll({ rule: { kind: "identifier" } }).map((id) => id.text()));
  const reactExports: Record<string, string> = plan.reactExports;

  for (const kind of ["import_statement", "export_statement"] as const) {
    for (const statement of root.findAll({ rule: { kind } })) {
      const specifier = statement.field("source");
      if (!specifier) {
        continue;
      }
      const target = moduleTarget(specifier.text().slice(1, -1), reactExports);
      if (target) {
        edits.push(specifier.replace(JSON.stringify(relativeImport(file, target))));
      }
    }
  }

  function uniqueName(base: string) {
    let name = base;
    for (let suffix = 2; usedNames.has(name); suffix += 1) {
      name = `${base}_${suffix}`;
    }
    usedNames.add(name);
    return name;
  }

  const host = uniqueName("host");
  // Host adapters create the platform's real elements and cannot import themselves.
  if (language.toLowerCase() === "tsx" && file !== "rn-host.tsx" && file !== "rn-host.native.tsx") {
    for (const kind of [
      "jsx_opening_element",
      "jsx_closing_element",
      "jsx_self_closing_element",
    ] as const) {
      for (const node of root.findAll({ rule: { kind } })) {
        const name = node.field("name");
        if (name?.kind() !== "identifier" || !/^[a-z][\w$-]*$/.test(name.text())) {
          continue;
        }
        const tag = name.text();
        let alias = aliases.get(tag);
        if (!alias) {
          alias = uniqueName(`RNHost_${tag.replaceAll("-", "_")}`);
          aliases.set(tag, alias);
        }
        edits.push(name.replace(alias));
      }
    }
  }

  const mergeStyleCalls = root.findAll({
    rule: {
      kind: "call_expression",
      any: [
        { pattern: "mergeObjects(outProps.style, style)" },
        {
          pattern:
            "mergeObjects(mergedProps.style as React.CSSProperties | undefined, externalPropValue as React.CSSProperties | undefined)",
        },
      ],
    },
  });
  for (const call of mergeStyleCalls) {
    const args = call.field("arguments");
    if (!args) {
      throw new Error(`Could not read the style merge arguments in ${file}`);
    }
    edits.push(call.replace(`mergeHostStyles${args.text()}`));
  }

  const declarations: string[] = [];
  const context = {
    edits,
    imports,
    host,
    uniqueName,
    declarations,
    usesDynamicHost: false,
    adaptsRender: false,
  };
  const shared: Record<string, string> = plan.shared;
  if (Object.hasOwn(shared, file)) {
    const { default: patch } = await import(shared[file]);
    patch.shared?.(root, file, context);
  }
  if (mergeStyleCalls.length) imports.push("mergeHostStyles");
  const { usesDynamicHost, adaptsRender } = context;
  if (usesDynamicHost || aliases.size || adaptsRender) {
    const hostImports: string[] = [];
    if (usesDynamicHost || aliases.size) {
      hostImports.push(host === "host" ? "host" : `host as ${host}`);
    }
    if (adaptsRender) {
      hostImports.push("adaptHostRender");
    }
    declarations.push(
      `import { ${hostImports.join(", ")} } from "${relativeImport(file, "rn-host")}";`,
    );
  }
  if (imports.length) {
    declarations.push(
      `import { ${imports.join(", ")} } from "${relativeImport(file, "rn-platform")}";`,
    );
  }
  for (const [tag, alias] of aliases) {
    declarations.push(`const ${alias} = ${host}(${JSON.stringify(tag)});`);
  }
  if (declarations.length) {
    const position = aliasInsertionPoint(root);
    edits.push({
      startPos: position,
      endPos: position,
      insertedText: `\n${declarations.join("\n")}\n`,
    });
  }
  return edits.length ? root.commitEdits(edits) : null;
};

export default transform;
