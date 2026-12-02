import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const revision = "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601";
const patchSha256 = "27272e7b7b04db56a795b4a3459dc6a95e182339270c5c8db207f63792f4cce3";
const fixtureDigests = {
  "packages/react/src/combobox/root/ComboboxRoot.test.tsx": [
    "3487799d048581e151af89bcfae0f9d0c2e09bf1a545261e455f622640624006",
    "e6e3d21dd1808eeecb801f9087bc38b933141033014777e40a8b63216ddb8edb",
  ],
  "packages/react/src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx": [
    "4b1db9e17ce360160743b3e8060b2c3e8286295162439a9762bc3706a96f328f",
    "24e30926d33ace65822e4029419055b4bba99b770955a385e0dae9da3d156c37",
  ],
  "packages/react/src/navigation-menu/trigger/NavigationMenuTrigger.test.tsx": [
    "ff315645e6c446b75c7c5a40abc3fa8079100862fa23574a8301059729501e9f",
    "daa80a748267e350705d6a4dbf0c528b973a506da147e81699dc8b964d791700",
  ],
};

export function expectedFirefoxFixtures(upstreamRevision, mode) {
  if (upstreamRevision !== revision || (mode !== "corrected" && mode !== "untouched")) {
    return undefined;
  }
  const index = mode === "corrected" ? 1 : 0;
  return {
    mode,
    patchSha256: mode === "corrected" ? patchSha256 : null,
    files: Object.fromEntries(
      Object.entries(fixtureDigests).map(([file, digests]) => [file, digests[index]]),
    ),
  };
}

function verifiedBytes(path, expected) {
  const bytes = readFileSync(path);
  const actual = sha256(bytes);
  if (actual !== expected) {
    throw new Error(
      `Firefox fixture content drift in ${path}. Expected ${expected}, observed ${actual}.`,
    );
  }
  return bytes;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function prepareFirefoxFixtures(upstream, upstreamRevision, runDirectory, baseConfig) {
  const mode = process.env.RNBASE_UI_FIREFOX_FIXTURES ?? "corrected";
  const expected = expectedFirefoxFixtures(upstreamRevision, mode);
  const original = expectedFirefoxFixtures(upstreamRevision, "untouched");
  if (!expected || !original) {
    throw new Error(
      `Unsupported Firefox fixture mode or upstream revision: ${mode} at ${upstreamRevision}. Use corrected or untouched.`,
    );
  }

  const directory = join(runDirectory, "firefox-fixtures");
  const reads = join(runDirectory, "firefox-fixture-loads.txt");
  const config = join(runDirectory, "firefox.config.mjs");
  for (const [file, digest] of Object.entries(original.files)) {
    const destination = join(directory, file);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, verifiedBytes(join(upstream, file), digest));
  }
  if (mode === "corrected") {
    const patch = verifiedBytes(new URL("./firefox-fixtures.patch", import.meta.url), patchSha256);
    execFileSync("git", ["apply", "--no-index", "--whitespace=error-all", "-"], {
      cwd: directory,
      env: { ...process.env, GIT_CEILING_DIRECTORIES: runDirectory },
      input: patch,
    });
  }

  const files = Object.fromEntries(
    Object.entries(expected.files).map(([file, digest]) => [
      file,
      sha256(verifiedBytes(join(directory, file), digest)),
    ]),
  );
  const receipt = { ...expected, files, loadedFiles: [] };

  // Wrap the selected frozen config so existing dependency installations use the same overlay.
  const module = fileURLToPath(import.meta.url).replaceAll("\\", "/");
  writeFileSync(
    config,
    `import base from ${JSON.stringify(baseConfig.replaceAll("\\", "/"))};
import { firefoxFixtureOverlay } from ${JSON.stringify(module)};
const options = await base;
export default {
  ...options,
  plugins: [firefoxFixtureOverlay(${JSON.stringify({ upstream, directory, files, reads })}), ...options.plugins],
};
`,
  );

  return {
    config,
    receipt,
    verify(selectedFiles) {
      for (const [file, digest] of Object.entries(files)) {
        verifiedBytes(join(directory, file), digest);
      }
      const loaded = existsSync(reads) ? readFileSync(reads, "utf8").trim().split("\n") : [];
      receipt.loadedFiles = [...new Set(loaded)].sort();
      const selected = new Set(selectedFiles);
      for (const file of Object.keys(files)) {
        if (selected.has(join(upstream, file)) && !receipt.loadedFiles.includes(file)) {
          throw new Error(`Firefox fixture was not served by the overlay: ${file}`);
        }
      }
    },
  };
}

export function firefoxFixtureOverlay({ upstream, directory, files, reads }) {
  const originals = new Map(Object.keys(files).map((file) => [join(upstream, file), file]));
  const loaded = new Set();
  return {
    name: "rnbase-firefox-fixtures",
    enforce: "pre",
    load(id) {
      const file = originals.get(normalize(id.split("?", 1)[0]));
      if (!file) return;
      const bytes = verifiedBytes(join(directory, file), files[file]);
      if (!loaded.has(file)) {
        appendFileSync(reads, file + "\n");
        loaded.add(file);
      }
      return bytes.toString("utf8");
    },
  };
}
