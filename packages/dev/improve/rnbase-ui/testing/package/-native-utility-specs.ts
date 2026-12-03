import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript-js";
import { command } from "#packed-consumer";
import { pinnedUpstream } from "#verify-upstream-types";

const utils = "packages/utils/src/";
const specs = [
  "addEventListener.spec.ts",
  "store/ReactStore.spec.ts",
  "store/Store.spec.ts",
  "store/createSelector.spec.ts",
  "store/createSelectorMemoized.spec.ts",
  "useControlled.spec.ts",
];
const publicImports = new Map([
  ["./addEventListener", "@rnbase-ui/utils/addEventListener"],
  ["./createSelector", "@rnbase-ui/utils/store"],
  ["./createSelectorMemoized", "@rnbase-ui/utils/store"],
  ["./ReactStore", "@rnbase-ui/utils/store"],
  ["./Store", "@rnbase-ui/utils/store"],
  ["./useControlled", "@rnbase-ui/utils/useControlled"],
]);

function nativeEventSpec(source: string) {
  // Review the DOM-only assertions and the structural adaptation whenever this spec changes.
  assert.equal(
    createHash("sha256").update(source).digest("hex"),
    "3924a18e1fe948aff9cfe7dd54d719b3e1bba40430b67ba0add67a0bf9711f0a",
    "The pinned addEventListener spec changed. Review its native adaptation and documented DOM cases.",
  );
  const imports = source.slice(0, source.indexOf("\n\n"));
  const generic = source
    .slice(
      source.indexOf("const genericTarget"),
      source.indexOf("\n\nfunction handleKeyboardEvent"),
    )
    .replace(
      "const genericTarget = new EventTarget();",
      "declare const genericTarget: NativeTarget;",
    );

  return `${imports}

interface NativeEvent {
  detail: number;
}

type NativeListener =
  | ((this: NativeTarget, event: NativeEvent) => void)
  | { handleEvent(event: NativeEvent): void };

interface NativeTarget {
  readonly name: string;
  addEventListener(type: string, listener: NativeListener): void;
  removeEventListener(type: string, listener: NativeListener): void;
}

${generic}

const unsubscribeFromCallback = addEventListener(genericTarget, 'custom', function (event: NativeEvent) {
  expectType<NativeTarget, typeof this>(this);
  expectType<NativeEvent, typeof event>(event);
}, { capture: true, once: true, passive: false });
expectType<() => void, typeof unsubscribeFromCallback>(unsubscribeFromCallback);

const unsubscribeFromObject = addEventListener<NativeEvent, NativeTarget>(genericTarget, 'custom', {
  handleEvent(event) {
    expectType<NativeEvent, typeof event>(event);
  },
}, true);
expectType<() => void, typeof unsubscribeFromObject>(unsubscribeFromObject);

declare const addOnly: Pick<NativeTarget, 'addEventListener'>;
// @ts-expect-error A structural target must support removing the listener.
addEventListener(addOnly, 'custom', () => {});
// @ts-expect-error The callback event must match the structural target.
addEventListener(genericTarget, 'custom', (_event: string) => {});
// @ts-expect-error The object listener event must match the structural target.
addEventListener(genericTarget, 'custom', { handleEvent(_event: string) {} });
`;
}

function rewriteImports(fileName: string, source: string) {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  for (const statement of [...file.statements].reverse()) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue;
    }
    const path = statement.moduleSpecifier;
    if (!path.text.startsWith(".")) continue;
    const replacement =
      path.text === "./testUtils" || path.text === "../testUtils"
        ? `${path.text}.js`
        : publicImports.get(path.text);
    assert.ok(replacement, `Unmapped import ${path.text} in ${fileName}`);
    source =
      source.slice(0, path.getStart(file)) + JSON.stringify(replacement) + source.slice(path.end);
  }
  return source;
}

export function stageNativeUtilitySpecs(consumer: string) {
  const { source, revision } = pinnedUpstream();
  const paths = command("git", ["ls-tree", "-r", "--name-only", revision, utils], source)
    .trim()
    .split("\n")
    .filter((file) => /\.spec\.(?:ts|tsx|mts|cts)$/.test(file))
    .map((file) => file.slice(utils.length));
  assert.deepEqual(paths, specs, "Pinned utility type spec inventory changed");

  const root = join(consumer, "utility-specs");
  mkdirSync(root);
  const helper = command("git", ["show", `${revision}:${utils}testUtils.ts`], source);
  const helperFile = ts.createSourceFile("testUtils.ts", helper, ts.ScriptTarget.Latest, true);
  // Copy the pinned equality helper without the runtime JSDOM probe in the same module.
  const equality = helperFile.statements.find(
    (node) => ts.isTypeAliasDeclaration(node) && node.name.text === "IfEquals",
  );
  const expectType = helperFile.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "expectType",
  );
  assert.ok(equality && expectType, "Pinned expectType helper changed");
  writeFileSync(
    join(root, "testUtils.ts"),
    `${equality.getText(helperFile)}\n${expectType.getText(helperFile)}\n`,
  );

  return paths.map((name) => {
    const pinned = command("git", ["show", `${revision}:${utils}${name}`], source);
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      rewriteImports(file, name === "addEventListener.spec.ts" ? nativeEventSpec(pinned) : pinned),
    );
    return file;
  });
}

export function verifyUtilitySpecResolution(
  program: ts.Program,
  fixtures: readonly string[],
  entries: readonly { specifier: string; types: string }[],
) {
  const checker = program.getTypeChecker();
  const nativeTypes = new Map(entries.map(({ specifier, types }) => [specifier, types]));
  for (const fixture of fixtures) {
    const source = program.getSourceFile(fixture);
    assert.ok(source, `Included ${fixture}`);
    let checked = 0;
    for (const node of source.statements) {
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue;
      const specifier = node.moduleSpecifier.text;
      if (!specifier.startsWith("@rnbase-ui/utils/")) continue;
      const entry = nativeTypes.get(specifier);
      assert.ok(entry, `Installed utils exports ${specifier} for React Native`);
      const resolved = checker
        .getSymbolAtLocation(node.moduleSpecifier)
        ?.declarations?.[0]?.getSourceFile();
      assert.ok(resolved?.isDeclarationFile, `${fixture} resolves declarations for ${specifier}`);
      assert.equal(resolved.fileName, entry, `${fixture} resolves native types for ${specifier}`);
      checked++;
    }
    assert.ok(checked, `${fixture} imports an installed utility`);
  }
}
