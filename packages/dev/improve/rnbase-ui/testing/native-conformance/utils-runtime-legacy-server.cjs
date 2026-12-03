const { execFileSync } = require("node:child_process");
const { copyFileSync, mkdirSync, readdirSync, realpathSync, symlinkSync } = require("node:fs");
const { createRequire } = require("node:module");
const { dirname, join } = require("node:path");

const environmentKey = "RNBASE_UTILS_LEGACY_SERVER_ROOT";

function stageLegacyServers(directory) {
  const root = join(directory, "legacy-server");
  mkdirSync(root);
  const utilityPackage = dirname(require.resolve("@rnbase-ui/utils/package.json"));
  execFileSync("pnpm", ["pack", "--ignore-scripts", "--pack-destination", root], {
    cwd: utilityPackage,
    shell: process.platform === "win32",
  });
  const archives = readdirSync(root).filter((entry) => entry.endsWith(".tgz"));
  if (archives.length !== 1) throw new Error("Expected one packed native utility archive");
  const archive = join(root, archives[0]);

  for (const major of [17, 18]) {
    const fixture = join(root, String(major));
    const modules = join(fixture, "node_modules");
    const packed = join(modules, "@rnbase-ui", "utils");
    mkdirSync(packed, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "-C", packed, "--strip-components=1"]);
    const dependencies = createRequire(
      join(__dirname, "..", `legacy-server-react${major}`, "package.json"),
    );
    for (const name of ["react", "react-dom"]) {
      const installed = realpathSync(dirname(dependencies.resolve(`${name}/package.json`)));
      symlinkSync(installed, join(modules, name), "junction");
    }
    copyFileSync(join(__dirname, "utils-legacy-server-probe.cjs"), join(fixture, "probe.cjs"));
  }

  return { [environmentKey]: root };
}

function renderLegacyUtility(major, subject) {
  const root = process.env[environmentKey];
  if (!root) throw new Error("Run the versioned utility server fixtures through __run-utils.cjs");
  const fixture = join(root, String(major));
  return JSON.parse(
    execFileSync(
      process.execPath,
      ["--conditions=react-native", join(fixture, "probe.cjs"), String(major), subject],
      { encoding: "utf8", env: { ...process.env, NODE_ENV: "development" } },
    ),
  );
}

module.exports = { renderLegacyUtility, stageLegacyServers };
