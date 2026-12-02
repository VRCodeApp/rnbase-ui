import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const fixture = fileURLToPath(new URL("./stylesheet-fixture.mjs", import.meta.url));

function runFixture(mode) {
  return execFileSync(process.execPath, [fixture, mode], { encoding: "utf8" });
}

await test("generated web hosts share an ID-free client stylesheet and coexist with stock RNW", () => {
  runFixture("client");
});

await test("generated web hosts hydrate against the stylesheet emitted by stock RNW on the server", () => {
  runFixture("hydrate");
});

await test("generated web hosts reuse an independently loaded stock RNW stylesheet", () => {
  runFixture("stock-first");
});
