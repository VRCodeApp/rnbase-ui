const { readFileSync } = require("node:fs");
const { callName, fixtureName } = require("#upstream");
const { privateListApiImport } = require("#selection-private-list");

const publicExports = JSON.parse(
  readFileSync(require.resolve("@rnbase-ui/react/package.json"), "utf8"),
).exports;

function apiFixtureDisposition(file, source, node) {
  if (privateListApiImport(file, fixtureName(node, source), "./ListboxSeparator")) {
    return { status: "generated-api", coverageScope: "native-internal" };
  }
  if (
    file === "src/filter-dropdown/clear/FilterDropdownClear.test.tsx" &&
    fixtureName(node, source) === "FilterDropdown.Clear" &&
    publicExports["./menu"]?.["react-native"]
  ) {
    return {
      status: "generated-api",
      publicEntry: "@rnbase-ui/react/menu",
    };
  }
  if (callName(node.expression) === "describeConformance.skip") {
    return {
      status: "generated-api",
      upstreamRegistration: "skipped",
      nativeFixture:
        "The controlled NavigationMenu.Item uses the root's selected value so its Content mounts.",
    };
  }
  const [, family] = /^src\/([^/]+)\//.exec(file) ?? [];
  if (!publicExports[`./${family}`]?.["react-native"]) return { status: "internal" };

  return { status: "generated-api" };
}

module.exports = { apiFixtureDisposition };
