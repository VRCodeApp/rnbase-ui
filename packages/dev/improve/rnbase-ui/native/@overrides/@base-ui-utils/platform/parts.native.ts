import { Platform } from "react-native";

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

// Fabric does not implement the browser engine or DOM quirks these flags identify.
export const engine = { webkit: false, gecko: false, blink: false };
export const env = { jsdom: false };
export const screenReader = { voiceOver: os.apple };

export * as mediaQuery from "./media-query";
