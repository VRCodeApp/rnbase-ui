const ts = require("typescript-js");
const { arrayLiteralOf, callName, exactParameterTitles } = require("#upstream");

const nativeFile = "anchored-touch-scroll-lock.native.test.tsx";

function sourceRows(family, lines, [wide, narrow]) {
  const suite = `<${family}.Root /> › when using $name › scroll locking › touch scroll lock`;
  return [wide, narrow].map((leaf, index) => ({
    line: lines[index],
    title: `${suite} › ${leaf}`,
    nativeTitle: `${suite} › ${leaf}`.replaceAll("$name", "%s"),
    parameterTitles(node) {
      const source = node.getSourceFile();
      const titles = exactParameterTitles(node, leaf, source);
      for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
        if (!ts.isCallExpression(ancestor) || callName(ancestor.expression) !== "describe.for") {
          continue;
        }
        if (ancestor.arguments[0]?.text !== "when using $name") continue;
        const table = arrayLiteralOf(ancestor.expression.arguments[0], source);
        if (!table?.elements.every(ts.isObjectLiteralExpression)) break;
        return table.elements.flatMap((entry) => {
          const name = entry.properties.find(
            (property) => property.name?.getText(source) === "name",
          );
          if (!name || !ts.isPropertyAssignment(name) || !ts.isStringLiteral(name.initializer)) {
            throw new Error(`Missing upstream trigger arrangement in ${source.fileName}`);
          }
          return titles.map(
            (title) => `${suite.replace("$name", name.initializer.text)} › ${title}`,
          );
        });
      }
      throw new Error(`Missing upstream trigger arrangement table in ${source.fileName}`);
    },
  }));
}

const menuFile = "menu/root/MenuRoot.test.tsx";
const popoverFile = "popover/root/PopoverRoot.test.tsx";
const menuRows = sourceRows(
  "Menu",
  [2367, 2400],
  [
    "should apply scroll lock when a touch-opened popup $name covers the viewport width",
    "should not apply scroll lock when a touch-opened popup $name is narrower than the viewport",
  ],
);
const popoverRows = sourceRows(
  "Popover",
  [2550, 2585],
  [
    "applies scroll lock when a touch-opened popup $name covers the viewport width",
    "does not apply scroll lock when a touch-opened popup $name is narrower than the viewport",
  ],
);

function residuals(file, rows) {
  return rows.map(({ title }) => ({
    file: `src/${file}`,
    title,
    remaining:
      "Stock Fabric delivers trigger contacts for each keepMounted setting. The iPhone confirms the trigger cutout route and measures the enclosing native ScrollView. The HTML document lock and CSS viewport assertions remain browser-specific.",
  }));
}

module.exports = { nativeFile, menuFile, menuRows, popoverFile, popoverRows, residuals };
