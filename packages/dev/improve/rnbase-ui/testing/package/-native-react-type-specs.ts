import assert from "node:assert/strict";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript-js";
import { adaptNativeFixture } from "#native-react-type-platform";
import { command } from "#packed-consumer";

const reactSource = "packages/react/src/";
const publicSource = "test/public-types/";

export type ProjectedReactSpecs = ReturnType<typeof projectReactSpecs>;

export function projectReactSpecs(upstream: string, revision: string, consumer: string) {
  const entries = command("git", ["ls-tree", "-r", "--name-only", revision], upstream)
    .trim()
    .split("\n");
  const colocated = entries.filter(
    (file) => file.startsWith(reactSource) && /\.spec\.[cm]?tsx?$/.test(file),
  );
  const publicTypes = entries.filter(
    (file) => file.startsWith(publicSource) && /\.[cm]?tsx?$/.test(file),
  );
  assert.equal(colocated.length, 46);
  assert.equal(publicTypes.length, 8);
  const readPinned = (file: string) => command("git", ["show", `${revision}:${file}`], upstream);
  const declarations = realpathSync(
    join(consumer, "node_modules/@rnbase-ui/react/dist/types/native"),
  );
  const fixtures = join(consumer, "react-type-fixtures");
  mkdirSync(fixtures);
  const events = join(fixtures, "native-events.ts");
  copyFileSync(new URL("./-native-react-type-events.ts", import.meta.url), events);
  const helper = readPinned("packages/utils/src/testUtils.ts");
  const equality = helper.slice(helper.indexOf("export type IfEquals"));
  assert.ok(equality.startsWith("export type IfEquals"));
  assert.match(equality, /export function expectType/);
  const expectType = join(fixtures, "expect-type.ts");
  writeFileSync(expectType, equality);

  function fixtureImport(from: string, file: string, specifier: string, names: string) {
    if (specifier === "#test-utils") {
      assert.equal(names, "{ expectType }");
      return relativeModule(from, expectType.replace(/\.ts$/, ".js"));
    }
    if (specifier.startsWith("@base-ui/")) return specifier.replace("@base-ui/", "@rnbase-ui/");
    if (!specifier.startsWith(".") || specifier.endsWith(".js")) return specifier;
    if (file.startsWith(publicSource)) return specifier + ".js";

    const stem = resolve(declarations, dirname(file.slice(reactSource.length)), specifier);
    const publicPath = relative(declarations, stem);
    for (const entry of [
      "button",
      "merge-props",
      "use-render/useRender",
      "internals/reasons",
      "internals/createBaseUIEventDetails",
      "internals/useRenderElement",
      "internals/types",
    ]) {
      if (publicPath === entry)
        return "@rnbase-ui/react/" + entry.replace(/use-render\/useRender$/, "use-render");
    }
    // Private colocated contracts use the declarations included in the tarball.
    const target = [
      ...(publicPath === "utils/popups/store" ? [stem + ".native.d.ts"] : []),
      stem + ".d.ts",
      join(stem, "index.d.ts"),
    ].find(existsSync);
    assert.ok(target, `No packed declaration for ${file}: ${specifier}`);
    return relativeModule(from, target.replace(/\.d\.ts$/, ".js"));
  }

  const imports = new Set<string>();
  const negatives = new Map<string, number[]>();
  let adapted = 0;
  const files = [...colocated, ...publicTypes].map((file) => {
    const output = join(fixtures, file);
    const pinned = readPinned(file);
    let source = adaptNativeFixture(
      file,
      pinned,
      relativeModule(output, events.replace(/\.ts$/, ".js")),
    );
    if (source !== pinned) adapted += 1;
    const parsed = ts.createSourceFile(output, source, ts.ScriptTarget.Latest, true);
    function verifyHosts(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        assert.doesNotMatch(node.tagName.getText(parsed), /^[a-z][\w-]*$/, file);
      }
      node.forEachChild(verifyHosts);
    }
    verifyHosts(parsed);
    for (const statement of [...parsed.statements].reverse()) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
        continue;
      }
      const node = statement.moduleSpecifier;
      const target = fixtureImport(
        output,
        file,
        node.text,
        statement.importClause?.getText(parsed) ?? "",
      );
      if (target.startsWith("@rnbase-ui/")) imports.add(target);
      source =
        source.slice(0, node.getStart(parsed)) + JSON.stringify(target) + source.slice(node.end);
    }
    assert.equal(
      source.match(/@ts-expect-error/g)?.length ?? 0,
      pinned.match(/@ts-expect-error/g)?.length ?? 0,
      `Preserve the pinned compiler directives in ${file}`,
    );
    const lines = source.split("\n");
    const expectedErrors = lines.flatMap((line, index) => {
      if (!line.includes("@ts-expect-error")) return [];
      // TypeScript also accepts a continuation comment between the directive and its target.
      let target = index + 1;
      while (target < lines.length && /^\s*(?:\/\/|$)/.test(lines[target])) target += 1;
      assert.ok(target < lines.length, `Missing error target in ${file}:${index + 1}`);
      return [target + 1];
    });
    if (expectedErrors.length > 0) negatives.set(output, expectedErrors);
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, source);
    return output;
  });
  return {
    files,
    imports,
    adapted,
    negatives,
    expectType,
    colocated: colocated.length,
    public: publicTypes.length,
  };
}

export function withoutExpectedErrors(specs: ProjectedReactSpecs) {
  for (const file of specs.negatives.keys()) {
    const source = readFileSync(file, "utf8");
    writeFileSync(file, source.replaceAll("@ts-expect-error", "Expected error:"));
  }
}

function relativeModule(from: string, target: string) {
  const specifier = relative(dirname(from), target).replaceAll("\\", "/");
  return specifier.startsWith(".") ? specifier : "./" + specifier;
}
