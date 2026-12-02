import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, jest } from "@jest/globals";

const contextModule = join(
  dirname(require.resolve("@rnbase-ui/react/navigation-menu")),
  "../../navigation-menu/root/NavigationMenuRootContext.native.js",
);

describe("NavigationMenuRootContext", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function readDisplayName(mode: "development" | "production") {
    jest.replaceProperty(process, "env", { ...process.env, NODE_ENV: mode });
    let displayName: string | undefined;
    jest.isolateModules(() => {
      displayName = jest.requireActual<{
        NavigationMenuRootContext: { displayName?: string };
      }>(contextModule).NavigationMenuRootContext.displayName;
    });
    return displayName;
  }

  it("sets a development display name", () => {
    expect(readDisplayName("development")).toBe("NavigationMenuRootContext");
  });

  it("omits the display name in production", () => {
    expect(readDisplayName("production")).toBeUndefined();
  });
});
