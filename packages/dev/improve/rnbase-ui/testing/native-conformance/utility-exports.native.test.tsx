import { readFileSync } from "node:fs";
import { join } from "node:path";
import { jest } from "@jest/globals";
import * as BaseUI from "@rnbase-ui/react";
import { serializeValue } from "@rnbase-ui/react/internals/serializeValue";

const { upstreamReact } = jest.requireActual<{ upstreamReact: string }>("#upstream");
const { exports: pinnedExports }: { exports: Record<string, unknown> } = JSON.parse(
  readFileSync(join(upstreamReact, "package.json"), "utf8"),
);

describe("@base-ui/react", () => {
  it("should resolve internals and auxiliary exports", () => {
    const internalKeys = Object.keys(pinnedExports).filter((key) => key.startsWith("./internals/"));

    for (const subpath of internalKeys) {
      expect(jest.requireActual(`@rnbase-ui/react/${subpath.slice(2)}`)).toBeDefined();
    }
  });

  it("should have the correct root exports", () => {
    const publicKeys = Object.keys(pinnedExports).filter(
      (key) =>
        ![".", "./utils", "./types"].includes(key) &&
        !key.startsWith("./unstable-") &&
        !key.startsWith("./internals/"),
    );

    for (const subpath of publicKeys) {
      const module = jest.requireActual<object>(`@rnbase-ui/react/${subpath.slice(2)}`);
      for (const key of Object.keys(module)) {
        expect((BaseUI as Record<string, unknown>)[key]).not.toBeUndefined();
      }
    }
  });
});

describe("serializeValue", () => {
  it("preserves strings, serializes values, and falls back for circular objects", () => {
    const circular: { self?: object } = {};
    circular.self = circular;

    expect(serializeValue("can")).toBe("can");
    expect(serializeValue(null)).toBe("");
    expect(serializeValue(undefined)).toBe("");
    expect(serializeValue(0)).toBe("0");
    expect(serializeValue(false)).toBe("false");
    expect(serializeValue(["can", { value: "fr" }])).toBe('["can",{"value":"fr"}]');
    expect(serializeValue(circular)).toBe("[object Object]");
  });
});
