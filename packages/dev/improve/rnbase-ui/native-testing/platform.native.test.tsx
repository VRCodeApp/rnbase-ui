interface PlatformFlags {
  os: {
    ios: boolean;
    android: boolean;
    apple: boolean;
    mac: boolean;
    windows: boolean;
    linux: boolean;
  };
  engine: {
    webkit: boolean;
    gecko: boolean;
    blink: boolean;
  };
  env: { jsdom: boolean };
  screenReader: { voiceOver: boolean };
  mediaQuery: { iOS: string };
}

it.each(["ios", "android"] as const)(
  "resolves Fabric %s platform flags without browser navigator properties",
  (os) => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const nativeNavigator = { product: "ReactNative" };
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: nativeNavigator,
    });
    try {
      jest.isolateModules(() => {
        jest.doMock("react-native", () => ({ Platform: { OS: os } }));
        // Resolve from the public native entry so Metro-style suffix selection is exercised.
        const { resolve } = require as typeof require & { resolve: (specifier: string) => string };
        const nativeOutput = resolve("@rnbase-ui/rn/select").replace(
          /[/\\]@exports[/\\]select[/\\]index\.js$/,
          "",
        );
        const entry = `${nativeOutput}/@base-ui-utils/platform/index.js`;
        const { platform } = jest.requireActual<{ platform: PlatformFlags }>(entry);
        const ios = os === "ios";
        expect(platform.os).toEqual({
          ios,
          android: !ios,
          mac: false,
          windows: false,
          linux: false,
          apple: ios,
        });
        expect(platform.engine).toEqual({ webkit: false, gecko: false, blink: false });
        expect(platform.env).toEqual({ jsdom: false });
        expect(platform.screenReader).toEqual({ voiceOver: ios });
        expect(platform.mediaQuery.iOS).toContain("-webkit-touch-callout");
      });
    } finally {
      jest.dontMock("react-native");
      if (original) {
        Object.defineProperty(globalThis, "navigator", original);
      } else {
        Reflect.deleteProperty(globalThis, "navigator");
      }
    }
  },
);
