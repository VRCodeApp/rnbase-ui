const ts = require("typescript-js");
const {
  callName,
  conformanceCalls,
  conformanceOptions,
  findAll,
  fixtureName,
} = require("#upstream");

// Private provider stubs in upstream fixtures have public equivalents. Keep the existing
// fixture children and introduce the same initial state through those public props.
const publicProviders = new Map([
  ["CheckboxRootContext.Provider", ["Checkbox.Root checked", "Checkbox.Root"]],
  ["SwitchRootContext.Provider", ["Switch.Root", "Switch.Root"]],
  ["MenuGroupContext.Provider", ["Menu.Group", "Menu.Group"]],
  ["MenuRadioGroupContext.Provider", ['Menu.RadioGroup defaultValue="0"', "Menu.RadioGroup"]],
  ["ToolbarRootContext.Provider", ['Toolbar.Root orientation="horizontal"', "Toolbar.Root"]],
  ["CompositeRootContext.Provider", ["", ""]],
  ["NumberFieldScrubAreaContext.Provider", ["", ""]],
]);

function adaptApiFixtureSource(source) {
  const edits = [];
  for (const node of conformanceCalls(source)) {
    const { render } = conformanceOptions(node);
    if (
      fixtureName(node, source) === "NavigationMenu.Content" &&
      callName(node.expression) === "describeConformance.skip"
    ) {
      const opening = (tag) =>
        findAll(render, (part) => ts.isJsxOpeningElement(part) && callName(part.tagName) === tag);
      const [root] = opening("NavigationMenu.Root");
      const items = opening("NavigationMenu.Item");
      const value = root?.attributes.properties.find((prop) => prop.name?.text === "value");
      if (
        !value ||
        !ts.isJsxAttribute(value) ||
        !value.initializer ||
        !ts.isStringLiteral(value.initializer) ||
        items.length !== 1 ||
        items[0].attributes.properties.length
      ) {
        throw new Error(
          "Expected the skipped controlled NavigationMenu.Content fixture with one unnamed item",
        );
      }
      // The pinned root has a fixed value and the item generates its own ID. Select
      // that item so the content host is mounted before running the API assertions.
      edits.push([items[0], `<NavigationMenu.Item value=${value.initializer.getText(source)}>`]);
    }
    if (fixtureName(node, source) === "FilterDropdown.Clear") {
      const module = source.statements.find(
        (statement) =>
          ts.isImportDeclaration(statement) &&
          statement.moduleSpecifier.text === "../../../test/filterDropdown",
      );
      const fixture = findAll(
        render,
        (part) =>
          ts.isJsxElement(part) &&
          callName(part.openingElement.tagName) === "ControlledFilterDropdownRoot",
      );
      const popup = fixture[0]?.children.find(ts.isJsxElement);
      const input = popup?.children.find(ts.isJsxSelfClosingElement);
      const field = popup?.children.find(ts.isJsxExpression);
      if (!module || fixture.length !== 1 || !input || !field?.expression) {
        throw new Error(`Review the upstream FilterDropdown.Clear fixture in ${source.fileName}`);
      }
      edits.push(
        [
          module,
          `
          import { Menu } from "@base-ui/react/menu";
          import { PortalHost } from "@base-ui/react/host";
          const FilterDropdown = { Clear: Menu.Clear };
        `,
        ],
        [
          fixture[0],
          `
          <PortalHost>
            <Menu.FilterProvider defaultValue="can">
              <Menu.Root defaultOpen>
                <Menu.Trigger>Actions</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Input ${input.attributes.getText(source)} />
                      ${field.getText(source)}
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </Menu.FilterProvider>
          </PortalHost>
        `,
        ],
      );
    }
    for (const element of findAll(render, ts.isJsxElement)) {
      const { openingElement, closingElement } = element;
      const provider = publicProviders.get(openingElement.tagName.getText(source));
      if (provider) {
        const [opening, closing] = provider;
        edits.push(
          [openingElement, opening && `<${opening}>`],
          [closingElement, closing && `</${closing}>`],
        );
      }
    }
    if (fixtureName(node, source) === "ScrollArea.Corner") {
      const metrics = findAll(
        render,
        (part) => ts.isJsxAttribute(part) && part.getText(source) === "ref={mockViewportMetrics}",
      );
      if (metrics.length !== 1) {
        throw new Error(`Expected a single viewport metrics adapter in ${source.fileName}`);
      }
      edits.push([metrics[0], 'testID="api-scroll-area-viewport"']);
    }
    if (fixtureName(node, source) === "NumberField.ScrubAreaCursor") {
      const scrubArea = findAll(
        render,
        (part) =>
          ts.isJsxOpeningElement(part) && callName(part.tagName) === "NumberField.ScrubArea",
      );
      if (scrubArea.length !== 1 || scrubArea[0].attributes.properties.length) {
        throw new Error(`Expected one public NumberField.ScrubArea fixture in ${source.fileName}`);
      }
      edits.push([scrubArea[0], '<NumberField.ScrubArea testID="api-number-field-scrub">']);
    }
  }
  if (!edits.length) return source;

  let code = source.text;
  for (const [node, replacement] of edits.sort(([a], [b]) => b.pos - a.pos)) {
    code = code.slice(0, node.getStart(source)) + replacement + code.slice(node.end);
  }
  return ts.createSourceFile(source.fileName, code, ts.ScriptTarget.Latest, true);
}

module.exports = { adaptApiFixtureSource };
