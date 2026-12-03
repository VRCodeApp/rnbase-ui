const assert = require("node:assert/strict");
const { realpathSync } = require("node:fs");
const { createRequire, registerHooks } = require("node:module");
const { dirname, extname, resolve, sep } = require("node:path");
const { pathToFileURL } = require("node:url");

const [major, subject] = process.argv.slice(2);
const expectedVersion = { 17: "17.0.2", 18: "18.3.1" }[major];
assert.ok(expectedVersion, `Unknown legacy React fixture ${major}`);
const manifestPath = require.resolve("@rnbase-ui/utils/package.json");
const packageRoot = dirname(manifestPath);
const manifest = require(manifestPath);
const nativeDirectory = pathToFileURL(resolve(packageRoot, "dist/native") + sep).href;

// The emitted Metro modules use extensionless relative imports. Keep the public
// entry on the standard react-native export condition and resolve only those
// private siblings to their emitted .js files, without transforming the code.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      context.parentURL?.startsWith(nativeDirectory) &&
      /^\.\.?\//.test(specifier) &&
      !extname(specifier)
    ) {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
});

const React = require("react");
const renderer = require.resolve("react-dom/server");
const { renderToStaticMarkup } = require(renderer);
assert.equal(React.version, expectedVersion);
assert.equal(require("react-dom/package.json").version, expectedVersion);
assert.equal(createRequire(renderer)("react"), React);

function utility(name) {
  const specifier = `@rnbase-ui/utils/${name}`;
  const target = manifest.exports[`./${name}`]["react-native"].default;
  const file = realpathSync(require.resolve(specifier));
  assert.equal(file, realpathSync(resolve(packageRoot, target)), `${specifier} native export`);
  assert.equal(createRequire(file)("react"), React);
  return require(specifier);
}

const { SafeReact } = utility("safeReact");
assert.equal(SafeReact.useState, React.useState);
assert.equal(SafeReact.useId, React.useId);
assert.equal(SafeReact.useSyncExternalStore, React.useSyncExternalStore);
const modern = major === "18";
assert.equal(typeof React.useId, modern ? "function" : "undefined");
assert.equal(typeof React.useSyncExternalStore, modern ? "function" : "undefined");
const { isReactVersionAtLeast } = utility("reactVersion");
assert.equal(isReactVersionAtLeast(18), modern);

function probe() {
  if (subject === "id") {
    const { useId } = utility("useId");
    let renderedId;
    function Id({ override }) {
      const id = useId(override);
      if (override === undefined) renderedId = id;
      return React.createElement("span", { id });
    }
    const markup = renderToStaticMarkup(React.createElement(Id));
    const override = renderToStaticMarkup(React.createElement(Id, { override: "some-id" }));
    assert.equal(override, '<span id="some-id"></span>');
    return { markup, renderedId, renderedIdType: typeof renderedId };
  }
  assert.ok(subject === "hydrated" || subject === "hydrating", `Unknown utility probe ${subject}`);
  const { useIsHydrated, useIsHydrating } = utility("hydration");
  const useProbe = subject === "hydrated" ? useIsHydrated : useIsHydrating;
  function Probe() {
    return useProbe() ? "yes" : "no";
  }
  return { markup: renderToStaticMarkup(React.createElement(Probe)) };
}

process.stdout.write(JSON.stringify(probe()));
