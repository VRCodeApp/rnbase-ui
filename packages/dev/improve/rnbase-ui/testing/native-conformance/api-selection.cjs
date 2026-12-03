const { readFileSync } = require("node:fs");
const { fixtureName } = require("#upstream");
const { privateListApiImport } = require("#selection-private-list");

const publicExports = JSON.parse(
  readFileSync(require.resolve("@rnbase-ui/react/package.json"), "utf8"),
).exports;

const browserFixtures = new Map([
  [
    "NumberField.ScrubAreaCursor",
    "The custom cursor replaces a browser cursor during Pointer Lock, which React Native does not provide.",
  ],
]);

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
      observeClassName: true,
    };
  }
  const [, family] = /^src\/([^/]+)\//.exec(file) ?? [];
  if (!publicExports[`./${family}`]?.["react-native"]) return { status: "internal" };

  const reason = browserFixtures.get(fixtureName(node, source));
  if (reason) return { status: "browser-only", reason };
  return { status: "generated-api", observeClassName: true };
}

module.exports = { apiFixtureDisposition };
