import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "export * as os",
        `import { Platform } from "react-native";

const osName: string = Platform.OS;

const ios = osName === "ios";

const mac = osName === "macos";

export const os = {
  ios,
  android: osName === "android",
  mac,
  windows: osName === "windows",
  linux: osName === "linux",
  apple: ios || mac,
};

export const engine = { webkit: false, gecko: false, blink: false };

export const env = { jsdom: false };

export const screenReader = { voiceOver: os.apple };`,
      );
      module.remove("export * as engine", "export * as screenReader", "export * as env");
    });
  },
});
