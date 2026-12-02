import { join, resolve } from "node:path";
import MagicString from "magic-string";
import { upstreamRequire, webRequire } from "#stage";

const ts = upstreamRequire("typescript");
const delayedAvatarRoutes = [
  "/docs-components-avatar-demos-hero-css-modules/index.tsx",
  "/docs-components-avatar-demos-hero-tailwind/index.tsx",
];

function callNamed(node, name) {
  return node && ts.isCallExpression(node) && node.expression.getText() === name;
}

export function fixtureRunner(testFile, site, browser, directory, screenshotDirectory) {
  const trace = !screenshotDirectory && process.env.RNBASE_UI_E2E_TRACE === "1";
  return {
    name: "rnbase-ui-fixture-browser",
    enforce: "pre",
    transform(code, id) {
      if (resolve(id) !== testFile) return undefined;
      const source = ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true);
      const edited = new MagicString(code);
      // The task-owned CDP launcher was verified with the web harness driver.
      const driver = JSON.stringify(webRequire.resolve("playwright").replaceAll("\\", "/"));
      edited.prepend(`import fixtureDriver from ${driver};\n`);
      const expected = new Set(["url", "launch"]);
      if (screenshotDirectory) {
        expected.add("screenshots");
        expected.add("screenshot-readiness");
      }
      if (trace) {
        expected.add("trace-start");
        expected.add("trace-end");
      }

      function once(name) {
        if (!expected.delete(name)) throw new Error(`Unexpected ${name} node in ${testFile}.`);
      }

      function replace(name, node, value) {
        once(name);
        edited.overwrite(node.getStart(source), node.getEnd(), value);
      }

      function visit(node) {
        if (ts.isVariableDeclaration(node) && node.initializer) {
          const { initializer, name } = node;
          if (ts.isStringLiteral(initializer) && initializer.text === "http://localhost:5173") {
            replace("url", initializer, JSON.stringify(site.baseURL));
          }
          if (name.getText() === "screenshotDir" && callNamed(initializer, "path.resolve")) {
            replace("screenshots", initializer, JSON.stringify(screenshotDirectory));
          }
        }
        if (callNamed(node, "chromium.launch")) {
          replace(
            "launch",
            node,
            `fixtureDriver.chromium.connectOverCDP(${JSON.stringify(browser.wsEndpoint())}, { isLocal: true, noDefaults: true, timeout: 60_000 })`,
          );
        }
        if (
          screenshotDirectory &&
          ts.isExpressionStatement(node) &&
          ts.isAwaitExpression(node.expression) &&
          callNamed(node.expression.expression, "takeScreenshot")
        ) {
          // The upstream image route abort leaves this fixture's real 600 ms fallback pending.
          once("screenshot-readiness");
          edited.prependLeft(
            node.getStart(source),
            `if (${JSON.stringify(delayedAvatarRoutes)}.includes(route)) await testcase.locator(':scope > div > span').first().getByText('LT', { exact: true }).waitFor(); `,
          );
        }
        if (trace && ts.isExpressionStatement(node)) {
          const { expression } = node;
          if (
            ts.isBinaryExpression(expression) &&
            ts.isAwaitExpression(expression.right) &&
            callNamed(expression.right.expression, "browser.newPage")
          ) {
            once("trace-start");
            edited.appendRight(
              node.getEnd(),
              " await page.context().tracing.start({ screenshots: true, snapshots: true, sources: true });",
            );
          }
          if (
            ts.isAwaitExpression(expression) &&
            callNamed(expression.expression, "browser.close")
          ) {
            once("trace-end");
            const traceFile = JSON.stringify(join(directory, "e2e-trace.zip"));
            edited.prependLeft(
              node.getStart(source),
              `if (page) await page.context().tracing.stop({ path: ${traceFile} }); `,
            );
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
      if (expected.size) throw new Error(`Missing ${[...expected].join(", ")} in ${testFile}.`);
      return { code: edited.toString(), map: edited.generateMap({ hires: true }) };
    },
  };
}
