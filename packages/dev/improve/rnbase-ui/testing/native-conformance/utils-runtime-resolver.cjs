const { realpathSync } = require("node:fs");
const { dirname, resolve } = require("node:path");
const manifestPath = require.resolve("@rnbase-ui/utils/package.json");
const manifest = require(manifestPath);

function assertNativeExports(specifiers) {
  for (const specifier of specifiers) {
    const name = specifier.slice("@rnbase-ui/utils/".length);
    const target = manifest.exports[`./${name}`]["react-native"].default;
    const expected = realpathSync(resolve(dirname(manifestPath), target));
    expect(realpathSync(require.resolve(specifier))).toBe(expected);
  }
}

module.exports = { assertNativeExports };
