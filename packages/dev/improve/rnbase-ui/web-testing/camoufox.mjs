import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { firefox } from "playwright";

const bundledPython = join(homedir(), ".local/share/uv/tools/camoufox/bin/python");
const python =
  process.env.CAMOUFOX_PYTHON ?? (existsSync(bundledPython) ? bundledPython : "python3");
const browserOS = { darwin: "macos", win32: "windows" }[process.platform] ?? "linux";
// Keep desktop pointer/hover behavior while Firefox exposes Touch and TouchEvent.
export const camoufoxContextOptions = { timezoneId: "UTC", hasTouch: false };

export async function launchCamoufox({ enableLateImportMaps = false } = {}) {
  // Use the same Camoufox distribution as camoufox-browser. The provider needs
  // a Playwright endpoint to drive Vitest browser commands in the same context.
  const output = execFileSync(
    python,
    [
      "-I",
      "-c",
      "import json, sys; from camoufox.utils import launch_options; print(json.dumps(launch_options(headless=True, os=sys.argv[1], locale='en-US', canvas_noise=False)))",
      browserOS,
    ],
    { encoding: "utf8" },
  );
  const options = JSON.parse(output.trim().split("\n").at(-1));
  if (!options.executable_path || options.headless !== true) {
    throw new Error("Camoufox did not supply a headless browser executable");
  }
  return firefox.launchServer({
    executablePath: options.executable_path,
    firefoxUserPrefs: {
      ...options.firefox_user_prefs,
      "dom.w3c_touch_events.enabled": 1,
      ...(enableLateImportMaps ? { "dom.multiple_import_maps.enabled": true } : {}),
    },
    env: options.env,
    args: options.args,
    headless: true,
    host: "127.0.0.1",
  });
}
