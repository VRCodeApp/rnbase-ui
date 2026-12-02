import assert from "node:assert/strict";
import { test } from "node:test";
import { verificationScope } from "#projects";

const full = { components: true, docs: true, utilityLanes: ["jsdom", "chromium"] };

await test("full verification selects all projects with or without component receipts", () => {
  assert.deepEqual(verificationScope({}), full);
  assert.deepEqual(verificationScope({ references: "component-receipt.json" }), full);
});

await test("component-only replay explicitly omits docs and both utility lanes", () => {
  assert.deepEqual(
    verificationScope({ references: "component-receipt.json", "components-only": true }),
    { components: true, docs: false, utilityLanes: [] },
  );
});

await test("the projects-only command can select both or one of its runtime intervals", () => {
  const options = { "projects-only": true };
  assert.deepEqual(verificationScope(options), { ...full, components: false });
  assert.deepEqual(verificationScope({ ...options, "project-lanes": "nonbrowser" }), {
    components: false,
    docs: true,
    utilityLanes: ["jsdom"],
  });
  assert.deepEqual(verificationScope({ ...options, "project-lanes": "chromium" }), {
    components: false,
    docs: false,
    utilityLanes: ["chromium"],
  });
});

await test("conflicting scopes and an implicit partial full verification fail early", () => {
  assert.throws(
    () => verificationScope({ "projects-only": true, "components-only": true }),
    /Choose either projects-only or components-only/,
  );
  assert.throws(
    () => verificationScope({ "project-lanes": "nonbrowser" }),
    /--project-lanes requires --projects-only/,
  );
});
