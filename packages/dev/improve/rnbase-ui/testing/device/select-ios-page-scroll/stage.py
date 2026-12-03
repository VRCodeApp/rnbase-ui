import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile


FIXTURE = Path(__file__).resolve().parents[2] / "native-conformance/select-ios-page-scroll-fixture.tsx"
METRO_CONFIG = '''const { appendFileSync } = require("node:fs");
const { join, sep } = require("node:path");
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const recorded = new Set();
module.exports = mergeConfig(getDefaultConfig(__dirname), {
  maxWorkers: 2,
  resolver: {
    useWatchman: false,
    resolveRequest(context, name, platform) {
      const result = context.resolveRequest(context, name, platform);
      const match = /^@rnbase-ui\\/(react|utils)(?:\\/|$)/.exec(name);
      if (!match) return result;
      const native = join(__dirname, "node_modules", "@rnbase-ui", match[1], "dist", "native") + sep;
      if (result.type !== "sourceFile" || !result.filePath.startsWith(native)) {
        throw new Error(`Expected a packed native export for ${name}: ${JSON.stringify(result)}`);
      }
      if (!recorded.has(name)) {
        recorded.add(name);
        appendFileSync(join(__dirname, "resolution.ndjson"), JSON.stringify({
          name, platform, path: result.filePath,
        }) + "\\n");
      }
      return result;
    },
  },
});
'''


def stage(deps, archives, app, fixture=FIXTURE):
    # Use a standalone consumer's local dependency tree, so Metro has no workspace aliases.
    app.mkdir()
    subprocess.run(["cp", "-cR", str(deps), str(app / "node_modules")], check=True)
    for name in ("react", "utils"):
        archive_path, = archives.glob(f"rnbase-ui-{name}-*.tgz")
        destination = app / "node_modules/@rnbase-ui" / name
        if destination.is_symlink():
            destination.unlink()
        elif destination.exists():
            shutil.rmtree(destination)
        destination.mkdir(parents=True)
        with tarfile.open(archive_path) as archive:
            for member in archive:
                if member.isfile():
                    member.name = member.name.removeprefix("package/")
                    archive.extract(member, destination, filter="data")

    manifest = {"name": "rnbase-select-page-scroll", "private": True,
                "scripts": {"start": "react-native start"},
                "dependencies": {"react": "19.3.1", "react-native": "0.88.1"}}
    (app / "package.json").write_text(json.dumps(manifest) + "\n")
    (app / "index.js").write_text(
        "import { AppRegistry } from 'react-native';\n"
        "import App from './App';\n"
        "AppRegistry.registerComponent('HelloWorld', () => App);\n"
    )
    (app / "babel.config.js").write_text("module.exports = {presets: ['module:@react-native/babel-preset']};\n")
    (app / "metro.config.js").write_text(METRO_CONFIG)
    shutil.copyfile(fixture, app / "App.tsx")


if __name__ == "__main__":
    stage(*(Path(value).resolve() for value in sys.argv[1:]))
