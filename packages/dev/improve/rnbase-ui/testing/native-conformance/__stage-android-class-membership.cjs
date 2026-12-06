#!/usr/bin/env node
const { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } = require("node:fs");
const { basename, join, resolve } = require("node:path");
const { generateApiSuites } = require("#generate");
const fixtureDirectory = join(__dirname, "../device/shared-class-selectors-android");

// Use the same compiled upstream registrations as the packed Fabric renderer.
const app = resolve(process.argv[2]);
const folder = join(app, "class-fixtures");
mkdirSync(folder);
generateApiSuites(folder);
const imports = [];
for (const name of readdirSync(folder).sort()) {
  const file = join(folder, name);
  const source = readFileSync(file, "utf8");
  let adapted = source
    .replace(
      'import { renderFixture } from "#fixture";',
      'import { renderFixture, describe } from "../class-registry";',
    )
    .replace(
      'import { describeConformance } from "#api-fixture";',
      'import { describeConformance } from "../class-registry";',
    );
  if (adapted.includes('from "#') || !adapted.includes("renderFixture, describe"))
    throw new Error(name);
  if (name === "api--number-field--scrub-area-cursor--NumberFieldScrubAreaCursor.native.test.jsx") {
    const target = '<NumberField.ScrubArea testID="api-number-field-scrub"';
    if (adapted.split(target).length !== 2)
      throw new Error("Expected one cursor activation surface");
    adapted = adapted.replace(target, target + " style={{ width: 200, height: 100 }}");
  }
  writeFileSync(file, adapted);
  imports.push(`import "./${basename(folder)}/${name}";`);
}
writeFileSync(join(app, "class-fixtures.js"), imports.join("\n") + "\n");
cpSync(join(fixtureDirectory, "App.jsx.template"), join(app, "App.jsx"));
cpSync(join(fixtureDirectory, "registry.js.template"), join(app, "class-registry.js"));
