const { join, posix } = require("node:path");
const ts = require("typescript-js");
const { callName, findAll, readSource, testName, upstreamReact } = require("#upstream");

function overlaySourceEdits(source, path, wanted) {
  const edits = [];
  const fixtureImports = new Set();
  for (const test of wanted) {
    if (
      path === "drawer/popup/DrawerPopup.test.tsx" &&
      test.arguments[0].text === "applies a negative snap point offset to upward drawers"
    ) {
      fixtureImports.add("nativeLayout");
      const refs = findAll(
        test,
        (node) => ts.isJsxAttribute(node) && node.name.getText() === "ref",
      );
      if (refs.length !== 2) throw new Error("The upstream Drawer layout fixture changed");
      edits.push([refs[0].getStart(), refs[0].getEnd(), 'testID="viewport"']);
      edits.push([refs[1].getStart(), refs[1].getEnd(), ""]);
      const wait = findAll(
        test,
        (node) =>
          ts.isAwaitExpression(node) &&
          ts.isCallExpression(node.expression) &&
          callName(node.expression.expression) === "waitFor",
      )[0];
      edits.push([
        wait.getStart(),
        wait.getEnd(),
        `await nativeLayout(screen.getByTestId("viewport"), 320, 400);
         await nativeLayout(screen.getByTestId("popup"), 320, 300);
         await waitFor(() => {
           expect(nativeStyle(screen.getByTestId("popup"), "transform")).toContainEqual({ translateY: -200 });
         })`,
      ]);
    }
    if (path === "dialog/popup/DialogPopup.test.tsx") {
      for (const node of findAll(
        test,
        (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "input",
      )) {
        edits.push([node.tagName.getStart(), node.tagName.getEnd(), "TextInput"]);
      }
    }
    if (
      path === "dialog/popup/DialogPopup.test.tsx" ||
      path === "drawer/popup/DrawerPopup.test.tsx"
    ) {
      for (const property of findAll(test, ts.isPropertyAccessExpression)) {
        if (property.getText() === "popup.id") {
          edits.push([property.getStart(), property.getEnd(), "nativeHostId(popup)"]);
        }
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      if (name === "expect.toBeTypeOf") {
        const [target] = node.expression.expression.arguments;
        edits.push([
          node.getStart(),
          node.getEnd(),
          `expect(typeof ${target.getText()}).toBe(${node.arguments[0].getText()})`,
        ]);
      }
      if (name === "expect.toHaveFocus" || name === "expect.not.toHaveFocus") {
        const negated = name === "expect.not.toHaveFocus";
        const call = negated ? node.expression.expression.expression : node.expression.expression;
        const target =
          path === "popover/root/PopoverRoot.test.tsx" &&
          test.arguments[0].text ===
            "keeps the popover open when Escape closes a nested dialog after a backdrop press"
            ? 'screen.getByTestId("dialog")'
            : call.arguments[0].getText();
        fixtureImports.add("nativeFocusObserved");
        edits.push([
          node.getStart(),
          node.getEnd(),
          `expect(nativeFocusObserved(${target})).toBe(${!negated})`,
        ]);
      }
      if (path === "dialog/popup/DialogPopup.test.tsx" && name === "fireEvent.pointerDown") {
        edits.push([node.parent.getStart(), node.parent.getEnd(), ""]);
      }
      if (path === "dialog/popup/DialogPopup.test.tsx" && name === "fireEvent.click") {
        edits.push([
          node.getStart(),
          node.getEnd(),
          `await nativePress(${node.arguments[0].getText()})`,
        ]);
      }
      if (name === "expect.toBeInaccessible") {
        const [target] = node.expression.expression.arguments;
        fixtureImports.add("isHiddenFromAccessibility");
        edits.push([
          node.getStart(),
          node.getEnd(),
          `expect(isHiddenFromAccessibility(${target.getText()})).toBe(true)`,
        ]);
      }
      if (
        name === "expect.toContain" &&
        /(?:viewport|getByTestId\(['"]viewport['"]\))/.test(
          node.expression.expression.arguments[0].getText(),
        )
      ) {
        const matcher = node.expression.name;
        edits.push([matcher.getStart(), matcher.getEnd(), "toContainElement"]);
      }
      if (
        name === "screen.getByRole" &&
        node.arguments[0].text === "presentation" &&
        node.arguments[1]?.getText() === "{ hidden: true }"
      ) {
        fixtureImports.add("dialogBackdrop");
        edits.push([node.getStart(), node.getEnd(), "dialogBackdrop()"]);
      }
      if (
        path === "dialog/popup/DialogPopup.test.tsx" &&
        name === "screen.findByRole" &&
        node.arguments[0].getText() === "role"
      ) {
        edits.push([node.getStart(), node.getEnd(), 'queryNativeRole("findByRole", role)']);
      }
      if (
        name === "screen.getByRole" &&
        node.arguments[0].text === "dialog" &&
        ts.isCallExpression(node.parent) &&
        callName(node.parent.expression) === "within"
      ) {
        edits.push([node.getStart(), node.getEnd(), 'queryNativeRole("getByRole", "dialog")']);
      }
      if (
        name === "screen.getByText" &&
        ((path === "dialog/close/DialogClose.test.tsx" && node.arguments[0].text === "Close") ||
          (path === "alert-dialog/root/AlertDialogRoot.test.tsx" &&
            node.arguments[0].text === "Open"))
      ) {
        edits.push([
          node.getStart(),
          node.getEnd(),
          `screen.getByRole("button", { name: ${node.arguments[0].getText()} })`,
        ]);
      }
      if (
        path === "dialog/close/DialogClose.test.tsx" &&
        name === "expect.not.toHaveAttribute" &&
        node.arguments[0].text === "disabled"
      ) {
        const [target] = node.expression.expression.expression.arguments;
        // A custom native host carries accessibilityState without a native disabled prop.
        edits.push([
          node.getStart(),
          node.getEnd(),
          `expect(${target.getText()}.props.disabled).toBeUndefined()`,
        ]);
      }
    }
  }
  if (fixtureImports.size) {
    edits.push([
      source.end,
      source.end,
      `\nimport { ${[...fixtureImports].join(", ")} } from "#overlay-fixture";\n`,
    ]);
  }
  if (path === "dialog/viewport/DialogViewport.test.tsx") {
    edits.push([
      source.end,
      source.end,
      '\nimport { flushOverlayCloseFocus } from "#overlay-fixture";\nafterAll(flushOverlayCloseFocus);\n',
    ]);
  }
  return edits;
}

function dialogRootSourceEdits(source, path, wanted) {
  const edits = overlaySourceEdits(source, path, wanted);
  const pTags = findAll(
    source,
    (node) =>
      (ts.isJsxOpeningElement(node) || ts.isJsxClosingElement(node)) &&
      node.tagName.getText() === "p",
  );
  for (const { tagName } of pTags) {
    edits.push([tagName.getStart(), tagName.getEnd(), "Text"]);
  }
  const siblingIds = ["c", "b", "a"];
  const siblingTest = [...wanted].find(
    (test) =>
      test.arguments[0].text ===
      "closes one sibling dialog per Escape press when several open together",
  );
  if (siblingTest) {
    const calls = findAll(
      siblingTest,
      (node) => ts.isCallExpression(node) && callName(node.expression) === "user.keyboard",
    );
    if (calls.length !== siblingIds.length)
      throw new Error("The upstream sibling dialog sequence changed");
    for (const [index, node] of calls.entries()) {
      edits.push([
        node.getStart(),
        node.getEnd(),
        `nativeEscape(screen.getByTestId("${siblingIds[index]}"))`,
      ]);
    }
  }
  edits.push([
    source.end,
    source.end,
    '\nimport { flushOverlayCloseFocus, nativeEscape } from "#overlay-fixture";\nafterAll(flushOverlayCloseFocus);\n',
  ]);
  return edits;
}

function dialogPopoverDismissalSourceEdits(source, path, wanted) {
  const edits = [];
  const imports = new Set();
  const dialog = path.startsWith("dialog/");
  for (const test of wanted) {
    const title = test.arguments[0].text;
    const reopen = title === "rewires dismiss interactions after closing and reopening";
    const nonmodalReason =
      title ===
      "calls onOpenChange with the reason for change when user clicks outside while the non-modal dialog is open";
    const disablePointerDismissal = title.startsWith("$outcome the dialog when clicking outside");
    const siblings = title === "dismisses non-nested dialogs one by one";
    const nestedBackdropVeto =
      title === "keeps the popover open when Escape closes a nested dialog after a backdrop press";
    const nestedSelect =
      title === "should not dismiss the dialog when dismissing outside a nested select popup";
    const nestedMenu =
      title === "should not dismiss the dialog when dismissing outside a nested modal menu";
    const intentionalBackdrop = title.startsWith("uses intentional outside press with ");
    const internalBackdrop = intentionalBackdrop && title.includes("internal backdrop");
    const globalEscape =
      nestedBackdropVeto ||
      title ===
        "closes the newest sibling dialog on Escape after an older one remounts its popup" ||
      title ===
        "closes a popover opened during a nested dialog, not the parent, on Escape after the nested dialog closes";
    const closedNested = title.startsWith("closes on Escape and on an outside press while");
    const escapeFromParent =
      title ===
        "closes on Escape after a nested popover closes once its portal unmounted while open" ||
      title ===
        "closes only a kept-mounted nested popover on Escape from the parent while it is open, then the parent";
    const escapeCommit =
      dialog &&
      (title === "emits a single internal openchange when closing on Escape" ||
        title === "does not emit internal openchange when an Escape close is canceled");
    const hoverOnPopup =
      !dialog &&
      [
        "does not close after hovering out of a popup opened externally",
        "closes after hovering out of a popup opened by its trigger",
        "does not close after hovering out of a popup opened without trigger hover",
      ].includes(title);
    if (globalEscape) {
      imports.add("observeNativeBack as observePopupBack");
      const bodyStart = test.arguments[1].body.getStart() + 1;
      edits.push([bodyStart, bodyStart, "\nconst popupBack = observePopupBack();"]);
    }
    if (escapeFromParent) {
      imports.add("placeNestedFixturePopover");
      for (const element of findAll(test, ts.isJsxElement)) {
        if (element.openingElement.tagName.getText() !== "Popover.Positioner") continue;
        const popup = element.children.find(
          (child) =>
            ts.isJsxElement(child) && child.openingElement.tagName.getText() === "Popover.Popup",
        );
        const id = popup?.openingElement.attributes.properties.find(
          (attr) => attr.name?.getText() === "data-testid",
        )?.initializer.text;
        if (id) {
          const tail = element.openingElement.tagName.end;
          edits.push([tail, tail, ` testID="${id}-positioner"`]);
        }
      }
      const opening = findAll(test, ts.isVariableStatement).find((statement) =>
        statement.getText().startsWith("const { user, setProps } = await render"),
      );
      const childPress = findAll(test, ts.isExpressionStatement).find((statement) =>
        statement
          .getText()
          .includes("await user.click(screen.getByRole('button', { name: 'Child' }))"),
      );
      const place =
        'await placeNestedFixturePopover("Parent", "parent");\nawait placeNestedFixturePopover("Child", "child");';
      if (!opening && !childPress) throw new Error("The upstream nested popover fixture changed");
      const checkpoint = (opening ?? childPress).end;
      edits.push([checkpoint, checkpoint, `\n${place}`]);
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      const name = callName(call.expression);
      const target = call.arguments[0]?.getText();
      if (
        name === "render" &&
        (reopen ||
          nonmodalReason ||
          disablePointerDismissal ||
          siblings ||
          closedNested ||
          globalEscape ||
          nestedSelect ||
          nestedMenu ||
          intentionalBackdrop)
      ) {
        imports.add("renderUnderPortalHost as renderPopupUnderHost");
        edits.push([call.expression.getStart(), call.expression.end, "renderPopupUnderHost"]);
        if (reopen || nonmodalReason) {
          edits.push([
            call.arguments[0].getStart(),
            call.arguments[0].getStart(),
            '<React.Fragment><View testID="outside-popup" />',
          ]);
          edits.push([call.arguments[0].end, call.arguments[0].end, "</React.Fragment>"]);
        }
      }
      if (
        (((reopen || nonmodalReason) && target === "document.body") ||
          (disablePointerDismissal && target === "outside") ||
          (closedNested && target === "screen.getByRole('button', { name: 'Outside' })")) &&
        ["fireEvent.click", "user.click"].includes(name)
      ) {
        imports.add("nativeOutsidePress as pressOutsidePopup");
        const prefix = ts.isAwaitExpression(call.parent) ? "" : "await ";
        const outside =
          disablePointerDismissal || closedNested ? target : 'screen.getByTestId("outside-popup")';
        edits.push([call.getStart(), call.end, `${prefix}pressOutsidePopup(${outside})`]);
      }
      if (
        globalEscape &&
        name === "expect.toBe" &&
        call.arguments[0]?.getText() === "document.body"
      ) {
        edits.push([call.parent.getStart(), call.parent.end, ""]);
      }
      if (globalEscape && name === "user.keyboard") {
        edits.push([call.getStart(), call.end, "popupBack.request(popupBack.registeredRequest())"]);
      }
      if (nestedSelect && name === "screen.queryByRole" && target === "'listbox'") {
        edits.push([call.getStart(), call.end, 'queryNativeRole("queryByRole", "list")']);
      }
      if (
        ((nestedSelect && target === "selectTrigger") ||
          (nestedMenu && target === "menuTrigger")) &&
        name === "user.click"
      ) {
        imports.add("measureNestedFixtureAnchor");
        imports.add("nativeLayout");
        const press = call.parent.parent;
        const positioner = nestedSelect ? "select-positioner" : "menu-positioner";
        edits.push([
          press.getStart(),
          press.getStart(),
          `measureNestedFixtureAnchor(${target});\n`,
        ]);
        edits.push([
          press.end,
          press.end,
          `\nawait nativeLayout(screen.getByTestId("${positioner}"), 160, 64);`,
        ]);
      }
      if (
        (nestedBackdropVeto ||
          intentionalBackdrop ||
          title === "detects clicks on user backdrop") &&
        name === "screen.getByTestId" &&
        target === "'backdrop'"
      ) {
        edits.push([
          call.getStart(),
          call.end,
          'screen.getByTestId("backdrop", { includeHiddenElements: true })',
        ]);
      }
      if (intentionalBackdrop && name === "fireEvent.mouseDown") {
        imports.add("nativePointer as backdropPointer");
        edits.push([
          call.getStart(),
          call.end,
          `await backdropPointer(${target}, "pointerDown", { pointerType: "mouse" })`,
        ]);
      }
      if (
        intentionalBackdrop &&
        !dialog &&
        name === "screen.queryByRole" &&
        target === "'dialog'"
      ) {
        edits.push([
          call.getStart(),
          call.end,
          'screen.queryByTestId("popover-popup", { includeHiddenElements: true })',
        ]);
      }
      if (disablePointerDismissal && name === "fireEvent.mouseDown" && target === "outside") {
        edits.push([call.parent.getStart(), call.parent.end, ""]);
      }
      if (
        (reopen || escapeCommit || closedNested || escapeFromParent) &&
        name === "user.keyboard"
      ) {
        imports.add("nativeEscape as dispatchPopupEscape");
        const origin = escapeFromParent
          ? 'screen.getByRole("button", { name: "Inside parent" })'
          : closedNested
            ? 'screen.getByTestId("parent")'
            : 'screen.getByRole("dialog")';
        edits.push([call.getStart(), call.end, `dispatchPopupEscape(${origin})`]);
      }
      if (escapeFromParent && name === "act" && /(?:inside|insideParent)\.focus\(\)/.test(target)) {
        // Escape is delivered to the same control, whose real OS focus is outside the renderer.
        edits.push([call.parent.getStart(), call.parent.end, ""]);
      }
      if (hoverOnPopup && name === "screen.getByTestId" && target === "'positioner'") {
        // Native handles popup hover on the Popup view rather than its layout wrapper.
        edits.push([call.getStart(), call.end, 'screen.getByRole("dialog")']);
      }
      if (hoverOnPopup && name === "fireEvent.mouseLeave" && target === "positioner") {
        // Native popup hover dismissal checks a zero-delay timer after pointer leave.
        edits.push([
          call.parent.end,
          call.parent.end,
          "\nawait act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });",
        ]);
      }
      if (siblings && name === "document.querySelectorAll") {
        edits.push([
          call.getStart(),
          call.end,
          'screen.container.queryAll(node => node.type === "View" && node.props.role === "presentation" && node.props.accessibilityElementsHidden === true, { includeHidden: true })',
        ]);
      }
      if (siblings && name === "fireEvent.click") {
        edits.push([call.getStart(), call.end, `await fireEvent.press(${target})`]);
      }
    }
    if (nestedSelect || nestedMenu || internalBackdrop) {
      imports.add("internalBackdropPressTarget");
      for (const declaration of findAll(test, ts.isVariableDeclaration)) {
        const names = {
          selectInternalBackdrop: "selectPositioner",
          menuInternalBackdrop: "menuPositioner",
          dialogInternalBackdrop: "dialogPopup",
          internalBackdrop: dialog
            ? 'screen.getByTestId("dialog-popup")'
            : 'screen.getByTestId("positioner", { includeHiddenElements: true })',
        };
        const popup = names[declaration.name.getText()];
        if (!popup) continue;
        edits.push([
          declaration.initializer.getStart(),
          declaration.initializer.end,
          `internalBackdropPressTarget(${popup})`,
        ]);
      }
    }
  }
  if (imports.size) {
    edits.push([
      source.end,
      source.end,
      `\nimport { ${[...imports].join(", ")} } from "#overlay-fixture";\n`,
    ]);
  }
  return edits;
}

function drawerSwipeSourceEdits(source) {
  const swipe = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "swipe",
  );
  if (!swipe) throw new Error("The upstream Drawer swipe fixture is missing");
  return [
    [swipe.getStart(), swipe.getEnd(), 'import { drawerSwipe as swipe } from "#overlay-fixture";'],
  ];
}

function drawerProviderSourceEdits(source) {
  return findAll(
    source,
    (node) =>
      ts.isJsxText(node) &&
      ts.isJsxElement(node.parent) &&
      node.parent.openingElement.tagName.getText() === "Drawer.Root" &&
      node.text.trim(),
  ).map((node) => [node.getStart(), node.getEnd(), `<Text>${node.getText()}</Text>`]);
}

function anchoredSourceEdits(source, path, wanted, { nativePointerEvents = false } = {}) {
  const edits = [];
  if (path === "tooltip/provider/TooltipProvider.test.tsx") {
    edits.push([
      source.end,
      source.end,
      '\nimport { nativeClock as clock } from "#overlay-fixture";\n',
    ]);
  }
  for (const node of source.statements.filter(ts.isImportDeclaration)) {
    if (node.moduleSpecifier.text === "@base-ui/utils/useRefWithInit") {
      edits.push([
        node.getStart(),
        node.getEnd(),
        `import { useRefWithInit, nativeClock as clock${nativePointerEvents ? "" : ", pointerHover"} } from "#overlay-fixture";`,
      ]);
    }
    if (node.moduleSpecifier.text === "../utils/constants") {
      const constants = readSource(
        join(upstreamReact, "src", path.split("/")[0], "utils/constants.ts"),
      );
      edits.push([node.getStart(), node.getEnd(), constants.text.replace(/^export /gm, "")]);
    }
  }
  for (const node of findAll(source, ts.isCallExpression)) {
    if (callName(node.expression) === "advanceReactClock") {
      edits.push([node.getStart(), node.getEnd(), "clock.tickAsync(ms)"]);
    }
    if (
      path === "tooltip/provider/TooltipProvider.test.tsx" &&
      callName(node.expression) === "clock.withFakeTimers"
    ) {
      // Keep native queued work outside Sinon 10's timer loop, which can run a timer
      // after a fake microtask has already cleared it.
      edits.push([
        node.getStart(),
        node.getEnd(),
        'clock.withFakeTimers({ doNotFake: ["queueMicrotask"] })',
      ]);
    }
  }
  for (const test of wanted) {
    for (const button of findAll(
      test,
      (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "button",
    )) {
      const click = button.attributes.properties.find(
        (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === "onClick",
      );
      if (click) edits.push([click.name.getStart(), click.name.getEnd(), "onPress"]);
    }
    for (const property of findAll(test, ts.isPropertyAccessExpression)) {
      if (property.getText() === "eventDetails.trigger?.id") {
        edits.push([property.name.getStart(), property.name.getEnd(), "props?.nativeID"]);
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      if (
        !nativePointerEvents &&
        ["fireEvent.mouseEnter", "fireEvent.mouseLeave", "user.hover", "user.unhover"].includes(
          name,
        )
      ) {
        const entering = name.endsWith("mouseEnter") || name === "user.hover";
        const prefix = ts.isAwaitExpression(node.parent) ? "" : "await ";
        const target = node.arguments[0].getText();
        const nativeTarget =
          path === "preview-card/root/PreviewCardRoot.test.tsx" && target === "positioner"
            ? 'screen.getByTestId("popup")'
            : target;
        edits.push([
          node.getStart(),
          node.getEnd(),
          `${prefix}pointerHover(${nativeTarget}, ${entering})`,
        ]);
      }
      if (
        !nativePointerEvents &&
        ["fireEvent.mouseMove", "fireEvent.pointerDown"].includes(name) &&
        ts.isExpressionStatement(node.parent)
      ) {
        // Native pointer enter is already the hover start. These web-only setup events
        // precede it in the selected tests and do not represent an independent interaction.
        edits.push([node.parent.getStart(), node.parent.getEnd(), ""]);
      }
    }
  }
  return edits;
}

function toastSourceEdits(source, path, wanted) {
  const fixture = readSource(join(upstreamReact, "src/toast/utils/test-utils.tsx"));
  const fixtures = new Map(
    fixture.statements
      .filter(ts.isFunctionDeclaration)
      .map((node) => [node.name.text, node.getText(fixture)]),
  );

  const edits = [];
  const heldExitTitle = "replaces a closing toast when adding again with the same id";
  const holdExit =
    path === "toast/useToastManager.test.tsx" &&
    [...wanted].some((test) => test.arguments[0].text === heldExitTitle);
  for (const node of source.statements.filter(ts.isImportDeclaration)) {
    if (
      ["./utils/test-utils", "../utils/test-utils", "./test-utils"].includes(
        node.moduleSpecifier.text,
      )
    ) {
      const names = node.importClause.namedBindings.elements.map((binding) => binding.name.text);
      if (names.some((name) => !fixtures.has(name)))
        throw new Error("Missing upstream Toast fixture");
      const clock =
        path.startsWith("toast/") && !path.slice("toast/".length).includes("/")
          ? 'import { toastClock as clock } from "#overlay-fixture";\n'
          : "";
      const declarations = names.map((name) => {
        const code = fixtures.get(name);
        return holdExit && name === "List"
          ? code
              .replace("function List()", "function List({ holdExit = false } = {})")
              .replace(
                "toast={toastItem}",
                "toast={toastItem} onExit={holdExit ? () => {} : undefined}",
              )
          : code;
      });
      edits.push([node.getStart(), node.getEnd(), clock + declarations.join("\n")]);
    }
    if (node.moduleSpecifier.text === "./useToastManager" && !node.importClause.isTypeOnly) {
      edits.push([node.getStart(), node.getEnd(), "const { useToastManager } = Toast;"]);
    }
  }
  for (const node of findAll(source, ts.isCallExpression)) {
    const name = callName(node.expression);
    if (name === "clock.tick") {
      edits.push([node.getStart(), node.expression.getEnd(), "await clock.tickAsync"]);
    }
  }
  const waitForNativePress = new Set([
    "useToast › promise › passes data when success is a function",
    "useToast › promise › accepts a function that returns full options for the success state",
    "useToast › promise › passes data when error is a function",
    "useToast › promise › supports custom options",
  ]);
  for (const test of wanted) {
    if (holdExit && test.arguments[0].text === heldExitTitle) {
      for (const node of findAll(test, ts.isJsxSelfClosingElement)) {
        if (node.tagName.getText() === "List") {
          edits.push([node.tagName.getEnd(), node.tagName.getEnd(), " holdExit"]);
        }
      }
    }
    for (const node of findAll(
      test,
      (node) => ts.isJsxElement(node) && node.openingElement.tagName.getText() === "div",
    )) {
      const testId = node.openingElement.attributes.properties.find(
        (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText() === "data-testid",
      );
      if (!["title-value", "transition-status", "update-key"].includes(testId?.initializer?.text))
        continue;
      for (const { tagName } of [node.openingElement, node.closingElement]) {
        edits.push([tagName.getStart(), tagName.getEnd(), "Text"]);
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      if (callName(node.expression) !== "fireEvent.click") continue;
      const block = node.parent.parent;
      if (
        ts.isBlock(block) &&
        ts.isArrowFunction(block.parent) &&
        ts.isCallExpression(block.parent.parent) &&
        callName(block.parent.parent.expression) === "Array.from.forEach"
      ) {
        const loop = block.parent.parent;
        const entries = loop.expression.expression.getText();
        edits.push([
          loop.getStart(),
          loop.getEnd(),
          `for (const _ of ${entries}) { await fireEvent.press(${node.arguments[0].getText()}); }`,
        ]);
        continue;
      }
      // A complete native press with no implicit clock advancement.
      const prefix = ts.isAwaitExpression(node.parent) ? "" : "await ";
      edits.push([node.getStart(), node.expression.getEnd(), `${prefix}fireEvent.press`]);
      if (
        holdExit &&
        test.arguments[0].text === heldExitTitle &&
        node.arguments[0].getText() === "screen.getByRole('button', { name: 'close' })"
      ) {
        edits.push([
          node.parent.getEnd(),
          node.parent.getEnd(),
          "\nexpect(screen.getByTestId('root')).toHaveAttribute('data-ending-style');",
        ]);
      }
    }
    if (!waitForNativePress.has(testName(test))) continue;
    for (const promise of findAll(test, ts.isNewExpression)) {
      if (callName(promise.expression) !== "Promise") continue;
      const executor = promise.arguments[0];
      const [settle] = executor.body.statements;
      let handler = promise.parent;
      while (!ts.isArrowFunction(handler)) handler = handler.parent;
      const body = handler.body;
      // RN awaits the press commit. Settle at the original test's first clock checkpoint so
      // the loading assertion still observes a pending promise and the timeout starts there.
      edits.push([
        body.getStart(),
        body.getEnd(),
        `{ void ${body.getText().replace(settle.getText(), `setTimeout(() => { ${settle.getText()} }, 1000);`)}; }`,
      ]);
    }
  }
  return edits;
}

function toastSwipeSourceEdits(source, path, wanted) {
  const swipe = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "simulateSwipe",
  );
  if (!swipe) throw new Error("The upstream Toast swipe fixture is missing");
  const edits = [...toastSourceEdits(source, path, wanted), [swipe.getStart(), swipe.getEnd(), ""]];
  return [...edits, ...toastNativeSourceEdits(source, path, wanted, { swipe: true })];
}

function toastLabelSourceEdits(source, path, wanted) {
  const edits = toastSourceEdits(source, path, wanted);
  for (const test of wanted) {
    if (!/wires \$attribute|removes the id/.test(testName(test))) continue;
    for (const opening of findAll(test, ts.isJsxOpeningElement)) {
      if (opening.tagName.getText() === "div") {
        edits.push([
          opening.tagName.getEnd(),
          opening.tagName.getEnd(),
          ' data-testid="label-part-host"',
        ]);
      }
    }
    for (const query of findAll(
      test,
      (node) => ts.isCallExpression(node) && callName(node.expression) === "screen.getByText",
    )) {
      edits.push([query.getStart(), query.getEnd(), 'screen.getByTestId("label-part-host")']);
    }
  }
  return edits;
}

function toastNativeSourceEdits(source, path, wanted, { swipe = false } = {}) {
  const fixture =
    "nativeLayout, nativePositionerRect, measureNativeFixture, renderToastProbe, toastFixtureValue, toastPointer, toastNativeTransform, toastNativeTranslation, toastTouchSequence, toastNativeContactCenter, toastClock as clock, toastSwipe as simulateSwipe";
  const edits = [[0, 0, `import { ${fixture} } from "#overlay-fixture";\n`]];
  const holdExitCases =
    /re-adding an ending|re-adding a swipe-dismissed|retained root is reused|keeps the DOM index/;
  const rootTests = path === "toast/root/ToastRoot.test.tsx";
  const positioner = path === "toast/positioner/ToastPositioner.test.tsx";
  const styleProbeCases =
    /recalculates height|registers an active toast|re-adding an ending|object identity|keeps the DOM index/;
  const pointerPhases = new Map([
    ["fireEvent.pointerDown", "start"],
    ["fireEvent.pointerMove", "move"],
    ["fireEvent.pointerUp", "end"],
    ["fireEvent.pointerCancel", "cancel"],
  ]);

  function addProbe(component, props) {
    edits.push([component.tagName.getEnd(), component.tagName.getEnd(), ` ${props}`]);
  }

  for (const test of wanted) {
    const title = testName(test);
    const reversed = /cancels a (vertical|horizontal) swipe/.test(title);
    for (const statement of findAll(test, ts.isVariableStatement)) {
      const declaration = statement.declarationList.declarations[0];
      const name = declaration.name.getText();
      if (name === "animationsDisabled") {
        edits.push([statement.getStart(), statement.getEnd(), ""]);
      } else if (title.includes("recalculates height") && name === "toastRoot") {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          "\nawait nativeLayout(toastRoot, 30, 36);",
        ]);
      } else if (title.includes("re-adding an ending") && name === "toastRoot") {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          "\nawait nativeLayout(toastRoot, 180, 36);",
        ]);
      } else if (
        title.includes("registers an active toast") &&
        ["initialRoot", "remountedRoot"].includes(name)
      ) {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          `\nawait nativeLayout(${name}, 30, ${name === "initialRoot" ? 36 : 72});`,
        ]);
      } else if (title.includes("when toast is anchored") && name === "anchor") {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          "const anchor = { getBoundingClientRect: () => ({ x: 20, y: 50, width: 80, height: 32 }) };",
        ]);
      } else if (title.includes("positions an anchored toast") && name === "anchor") {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          "\nmeasureNativeFixture(anchor, () => ({ x: 100, y: 200, width: 80, height: 20 }));",
        ]);
      } else if (title.includes("positions an anchored toast") && name === "positioner") {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          "\nawait nativeLayout(positioner, 80, 36);",
        ]);
      }
    }
    for (const statement of findAll(test, ts.isExpressionStatement)) {
      if (
        /^(?:globalThis\.BASE_UI_ANIMATIONS_DISABLED|document\.body\.(?:appendChild|removeChild))/.test(
          statement.getText(),
        )
      ) {
        edits.push([statement.getStart(), statement.getEnd(), ""]);
      } else if (
        title.includes("recalculates height") &&
        /fireEvent\.click.*'update'/.test(statement.getText())
      ) {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          "\nexpect(screen.getByText('Success')).toBeVisible();\nexpect(screen.getByText('This content is longer than before and should cause the height to increase')).toBeVisible();\nawait nativeLayout(toastRoot, 30, 88);",
        ]);
      } else if (
        title.includes("keeps stacking intact") &&
        /user\.click.*'add-2'/.test(statement.getText())
      ) {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          "\nawait nativeLayout(screen.getByTestId('toast-t1'), 180, 36);",
        ]);
      } else if (
        title.includes("re-adding an ending toast") &&
        /getPropertyValue\('--toast-height'\)\)\.toBe\(''\)/.test(statement.getText())
      ) {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          '\nawait nativeLayout(toastRoot, 180, 0);\nexpect(toastFixtureValue(toastRoot, "height")).toBe("");',
        ]);
      } else if (
        title.includes("registers an active toast") &&
        /user\.keyboard/.test(statement.getText())
      ) {
        edits.push([statement.getStart(), statement.getEnd(), ""]);
      } else if (
        title.includes("registers an active toast") &&
        /expect\(remountedRoot\)\.toHaveFocus/.test(statement.getText())
      ) {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          "expect(remountedRoot).toHaveTextContent('This title is much longer than before');",
        ]);
      } else if (
        reversed &&
        /expect\(toastElement\)\.toHaveAttribute\('data-swipe-direction'/.test(statement.getText())
      ) {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          'const armedDirection = toastElement.props["data-swipe-direction"];',
        ]);
      } else if (
        reversed &&
        /expect\(screen.queryByTestId\('toast-root'\)\)\.not\.toBe/.test(statement.getText())
      ) {
        const direction = title.includes("vertical") ? "up" : "right";
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          `\nexpect(armedDirection).toBe("${direction}");`,
        ]);
      } else if (
        title.endsWith("applies [data-swiping] attribute when swiping") &&
        /expect\(toastElement.getAttribute\('data-swiping'/.test(statement.getText())
      ) {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          '\nawait toastPointer(toastElement, "end", { clientX: 100, clientY: 80 });',
        ]);
      }
    }
    for (const jsx of findAll(test, ts.isJsxElement)) {
      const tag = jsx.openingElement.tagName.getText();
      if (tag === "style") edits.push([jsx.getStart(), jsx.getEnd(), ""]);
      if (tag === "Toast.Root" && holdExitCases.test(title)) {
        addProbe(
          jsx.openingElement,
          styleProbeCases.test(title)
            ? "onExit={() => {}} render={renderToastProbe}"
            : "onExit={() => {}}",
        );
      } else if (tag === "Toast.Root" && rootTests && styleProbeCases.test(title)) {
        addProbe(jsx.openingElement, "render={renderToastProbe}");
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      const args = node.arguments.map((argument) => argument.getText());
      const phase = pointerPhases.get(name);
      if (swipe && phase) {
        const target = args[0] === "document" ? "toastElement" : args[0];
        const nativeActivation =
          title.endsWith("applies [data-swiping] attribute when swiping") && phase === "start"
            ? `;\nexpect(${target}).not.toHaveAttribute("data-swiping");\nawait toastPointer(${target}, "move", { clientX: 100, clientY: 99 });\nawait toastPointer(${target}, "move", { clientX: 100, clientY: 80 });`
            : "";
        edits.push([
          node.getStart(),
          node.getEnd(),
          `await toastPointer(${target}, "${phase}", ${args[1]})${nativeActivation}`,
        ]);
      } else if (swipe && name === "simulateSwipe") {
        edits.push([
          node.getStart(),
          node.getEnd(),
          `await simulateSwipe(${args.slice(0, 5).join(", ")})`,
        ]);
      } else if (swipe && name === "Object.defineProperty" && /PointerCapture/.test(args[1])) {
        edits.push([node.parent.getStart(), node.parent.getEnd(), ""]);
      } else if (swipe && name === "user.pointer") {
        edits.push([node.expression.getStart(), node.expression.getEnd(), "toastTouchSequence"]);
      } else if (name?.endsWith(".style.getPropertyValue")) {
        const receiver = node.expression.expression.expression.getText();
        const property = node.arguments[0].text;
        const match = /^--toast-(index|height)$/.exec(property);
        const axis = property === "--toast-swipe-movement-x" ? "translateX" : "translateY";
        const replacement = match
          ? `toastFixtureValue(${receiver}, "${match[1]}")`
          : `String(toastNativeTranslation(${receiver}, "${axis}")) + "px"`;
        edits.push([node.getStart(), node.getEnd(), `(${replacement})`]);
      } else if (name?.endsWith(".getBoundingClientRect")) {
        const receiver = node.expression.expression.getText();
        const replacement = positioner
          ? receiver === "anchor"
            ? "{ bottom: 220 }"
            : `nativePositionerRect(${receiver})`
          : `toastNativeContactCenter(${receiver})`;
        edits.push([node.getStart(), node.getEnd(), `(${replacement})`]);
      } else if (
        name === "expect.toBe" &&
        args[0] === "true" &&
        title.endsWith("correctly calculates indices for multiple toasts with recreated objects")
      ) {
        edits.push([
          node.parent.getEnd(),
          node.parent.getEnd(),
          "\nexpect(toastIndexes).toEqual([0, 1, 2]);",
        ]);
      }
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (positioner && node.getText() === "positioner.getBoundingClientRect().top") {
        edits.push([node.name.getStart(), node.name.getEnd(), "y"]);
      } else if (node.getText() === "toastElement.style.transform") {
        edits.push([node.getStart(), node.getEnd(), '(toastNativeTransform(toastElement) ?? "")']);
      } else if (node.getText() === "toastElement.style.transition") {
        // Native has no inline CSS transition property.
        edits.push([node.parent.parent.parent.getStart(), node.parent.parent.parent.getEnd(), ""]);
      }
    }
  }
  if (positioner && [...wanted].some((test) => holdExitCases.test(testName(test)))) {
    const list = findAll(
      source,
      (node) => ts.isFunctionDeclaration(node) && node.name?.text === "AnchoredList",
    )[0];
    for (const component of findAll(list, ts.isJsxOpeningElement)) {
      if (component.tagName.getText() === "Toast.Positioner")
        addProbe(component, "render={renderToastProbe}");
      if (component.tagName.getText() === "Toast.Root") addProbe(component, "onExit={() => {}}");
    }
  }
  return edits;
}

function generatedNativeModule(module) {
  if (module.startsWith("@rnbase-ui/utils/")) return module;
  return `../../../../../../../npm/@rnbase-ui/react/dist/native/${module}`;
}

const overlayInternalModules = new Map([
  ["@base-ui-utils/platform", "@rnbase-ui/utils/platform"],
  ["@base-ui-utils/useTimeout", "@rnbase-ui/utils/useTimeout"],
  ["dialog/root/DialogRootContext", "dialog/root/DialogRootContext.js"],
  ["dialog/root/useDialogRoot", "dialog/root/useDialogRoot.native.js"],
  ["dialog/store/DialogStore", "dialog/store/DialogStore.native.js"],
  ["drawer/provider/DrawerProviderContext", "drawer/provider/DrawerProviderContext.js"],
  ["drawer/root/DrawerRootContext", "drawer/root/DrawerRootContext.js"],
  ["drawer/root/useDrawerSnapPoints", "drawer/root/useDrawerSnapPoints.native.js"],
  ["internals/constants", "internals/constants.js"],
  ["internals/createBaseUIEventDetails", "internals/createBaseUIEventDetails.js"],
  ["navigation-menu/utils/constants", "navigation-menu/utils/constants.js"],
  ["popover/root/PopoverRootContext", "popover/root/PopoverRootContext.js"],
  ["toast/provider/ToastProviderContext", "toast/provider/ToastProviderContext.js"],
  ["toast/root/ToastRoot", "toast/root/ToastRoot.native.js"],
  ["toast/store", "toast/store.native.js"],
  ["toast/utils/isRenderableNode", "toast/utils/isRenderableNode.js"],
]);

function overlayFixtureSourceEdits(source, path, wanted, { nativePointerEvents = true } = {}) {
  const edits = [];
  const fixtureImports = new Set();
  const existingAnchored = [
    "dialog/root/DialogRoot.test.tsx",
    "popover/root/PopoverRoot.test.tsx",
    "preview-card/root/PreviewCardRoot.test.tsx",
    "tooltip/provider/TooltipProvider.test.tsx",
    "tooltip/root/TooltipRoot.test.tsx",
  ].includes(path);
  const existingToast =
    /^toast\/(?:action|close|root|createToastManager|useToastManager)\b/.test(path) &&
    path !== "toast/store.test.ts";
  for (const node of source.statements.filter(ts.isImportDeclaration)) {
    const specifier = node.moduleSpecifier.text;
    if (node.importClause?.isTypeOnly) continue;
    const internal = specifier.startsWith(".")
      ? posix.join(posix.dirname(path), specifier)
      : specifier.replace(/^@base-ui\/utils\//, "@base-ui-utils/");
    const nativeModule = overlayInternalModules.get(internal);
    if (!nativeModule) {
      if (
        specifier.startsWith("react-dom") &&
        path === "tooltip/root/TooltipRoot.detached-triggers.test.tsx"
      ) {
        edits.push([node.getStart(), node.getEnd(), ""]);
      }
      continue;
    }
    // The generated test sits one directory below this harness. Use the same native modules
    // that the public entries load for context probes and internal algorithm tests.
    const importPath = generatedNativeModule(nativeModule);
    edits.push([
      node.moduleSpecifier.getStart(),
      node.moduleSpecifier.getEnd(),
      JSON.stringify(importPath),
    ]);
  }
  for (const node of findAll(
    source,
    (node) =>
      (ts.isJsxOpeningElement(node) ||
        ts.isJsxClosingElement(node) ||
        ts.isJsxSelfClosingElement(node)) &&
      ["output", "input", "p"].includes(node.tagName.getText()),
  )) {
    const tag = node.tagName.getText();
    if (path === "dialog/popup/DialogPopup.test.tsx" && tag === "input") continue;
    if (path === "dialog/root/DialogRoot.test.tsx" && tag === "p") continue;
    edits.push([
      node.tagName.getStart(),
      node.tagName.getEnd(),
      tag === "input" ? "TextInput" : "Text",
    ]);
  }
  const textProbeIds = new Set([
    "active-snap",
    "context-active-snap-point",
    "nested-swipe-progress",
    "toast-count",
  ]);
  for (const node of findAll(source, ts.isJsxElement)) {
    const { openingElement, closingElement } = node;
    if (openingElement.tagName.getText() !== "div") continue;
    const id = openingElement.attributes.properties.find(
      (attr) => ts.isJsxAttribute(attr) && attr.name.getText() === "data-testid",
    );
    if (!textProbeIds.has(id?.initializer?.text)) continue;
    for (const { tagName } of [openingElement, closingElement]) {
      edits.push([tagName.getStart(), tagName.getEnd(), "Text"]);
    }
  }
  for (const prop of findAll(
    source,
    (node) => ts.isPropertyAssignment(node) && node.name.text === "data-testid",
  )) {
    edits.push([prop.name.getStart(), prop.name.getEnd(), "testID"]);
  }
  if (path === "alert-dialog/root/AlertDialogRoot.test.tsx") {
    for (const attr of findAll(
      source,
      (node) =>
        ts.isJsxAttribute(node) &&
        ["data-modal", "data-disable-pointer-dismissal"].includes(node.name.text),
    )) {
      const value = attr.initializer.expression;
      edits.push([value.getStart(), value.getEnd(), `String(${value.getText()})`]);
    }
  }
  for (const node of findAll(source, ts.isCallExpression)) {
    const name = callName(node.expression);
    if (name === "clock.withFakeTimers" && !existingAnchored && !existingToast) {
      fixtureImports.add("nativeClock as clock");
    }
    if (name === "advanceReactClock" && !existingAnchored) {
      fixtureImports.add("nativeClock as clock");
      edits.push([
        node.getStart(),
        node.getEnd(),
        `clock.tickAsync(${node.arguments[1].getText()})`,
      ]);
    }
    if (name === "describe.skipIf" && node.arguments[0]?.getText() === "isJSDOM || multiTrigger") {
      edits.push([node.getStart(), node.getEnd(), "describe"]);
    }
  }
  for (const test of wanted) {
    let removedSkip = false;
    if (path === "toast/content/ToastContent.test.tsx") {
      fixtureImports.add("flushOverlayCloseFocus");
      const end = test.arguments[1].body.getEnd() - 1;
      edits.push([end, end, "\nawait flushOverlayCloseFocus();\n"]);
    }
    for (const node of findAll(test, ts.isIfStatement)) {
      const expression = node.expression.getText();
      if (
        ["isJSDOM", "!isJSDOM"].includes(expression) &&
        /^\{?\s*(?:\/\/[^\n]*\n\s*)?(?:skip\(\)|return);?\s*\}?$/.test(
          node.thenStatement.getText(),
        ) &&
        !node.elseStatement
      ) {
        edits.push([node.getStart(), node.getEnd(), ""]);
        removedSkip ||= node.thenStatement.getText().includes("skip()");
      }
    }
    const [context] = test.arguments[1].parameters ?? [];
    if (removedSkip && context?.getText() === "{ skip }") {
      edits.push([context.getStart(), context.getEnd(), ""]);
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      const name = node.name.text;
      if (
        path === "dialog/popup/DialogPopup.test.tsx" ||
        path === "drawer/popup/DrawerPopup.test.tsx"
      ) {
        if (node.getText() === "popup.id") continue;
      }
      if (
        name === "id" &&
        /^(?:screen\.getByTestId\(|(?:popup|title|description|trigger|triggerA|triggerB|tooltip|close)\.)/.test(
          node.getText(),
        )
      ) {
        edits.push([node.getStart(), node.getEnd(), `nativeHostId(${node.expression.getText()})`]);
      }
      if (
        name === "id" &&
        /^document\.querySelector\(['"](?:h2|p)['"]\)\?\.id$/.test(node.getText()) &&
        /^popover\/(?:title|description)\//.test(path)
      ) {
        edits.push([
          node.getStart(),
          node.getEnd(),
          'nativeHostId(screen.getByText("Title"), true)',
        ]);
      }
      if (name === "pointerEvents" && node.expression.name?.text === "style") {
        const target = node.expression.expression;
        edits.push([node.getStart(), node.getEnd(), `${target.getText()}.props.pointerEvents`]);
      }
      if (
        name === "previousElementSibling" &&
        test.arguments[0].text.includes("render an internal backdrop") &&
        /^(?:popup|positioner)(?:\.previousElementSibling)?$/.test(node.expression.getText()) &&
        node.parent.name?.text !== "previousElementSibling"
      ) {
        fixtureImports.add("internalBackdropBeside");
        edits.push([
          node.getStart(),
          node.getEnd(),
          `internalBackdropBeside(${node.expression.getText().split(".")[0]})`,
        ]);
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      const name = callName(node.expression);
      const prefix = ts.isAwaitExpression(node.parent) ? "" : "await ";
      if (name === "clock.tick" && !existingToast) {
        if (!existingAnchored) fixtureImports.add("nativeClock as clock");
        edits.push([node.getStart(), node.expression.getEnd(), `${prefix}clock.tickAsync`]);
      }
      if (
        path === "navigation-menu/content/NavigationMenuContent.test.tsx" &&
        name === "user.keyboard" &&
        node.arguments[0]?.text === "{Escape}"
      ) {
        fixtureImports.add("nativeEscape");
        edits.push([node.getStart(), node.getEnd(), `${prefix}nativeEscape(viewport)`]);
      }
      if (path === "navigation-menu/root/NavigationMenuRoot.test.tsx") {
        const target = node.arguments[0]?.getText();
        if (name === "user.hover" || name === "user.unhover") {
          fixtureImports.add("moveOverlayMouse");
          edits.push([
            node.getStart(),
            node.getEnd(),
            `${prefix}moveOverlayMouse(user, ${name === "user.hover" ? target : "null"})`,
          ]);
          continue;
        }
        if (name === "user.click" && target === "dialogTrigger") {
          // A mouse click re-enters the dialog trigger after leaving its parent popup.
          fixtureImports.add("pressWithOverlayMouse");
          edits.push([
            node.getStart(),
            node.getEnd(),
            `${prefix}pressWithOverlayMouse(user, ${target})`,
          ]);
          continue;
        }
      }
      if (
        name === "fireEvent.keyDown" &&
        node.arguments[1]?.getText().match(/^\{\s*key:\s*['"]Escape['"]\s*\}$/)
      ) {
        if (path !== "dialog/root/DialogRoot.test.tsx") fixtureImports.add("nativeEscape");
        edits.push([
          node.getStart(),
          node.getEnd(),
          `${prefix}nativeEscape(${node.arguments[0].getText()})`,
        ]);
      }
      if (
        [
          "fireEvent.pointerEnter",
          "fireEvent.pointerLeave",
          "fireEvent.pointerMove",
          "fireEvent.pointerUp",
          "fireEvent.pointerDown",
          "fireEvent.mouseEnter",
          "fireEvent.mouseLeave",
          "fireEvent.mouseMove",
          "fireEvent.mouseOut",
          "fireEvent.mouseOver",
          "user.hover",
          "user.unhover",
        ].includes(name)
      ) {
        if (
          path === "dialog/popup/DialogPopup.test.tsx" ||
          (!nativePointerEvents &&
            existingAnchored &&
            [
              "fireEvent.mouseEnter",
              "fireEvent.mouseLeave",
              "fireEvent.mouseMove",
              "fireEvent.pointerDown",
              "user.hover",
              "user.unhover",
            ].includes(name))
        ) {
          continue;
        }
        const type =
          { "user.hover": "pointerEnter", "user.unhover": "pointerLeave" }[name] ??
          name.split(".")[1];
        const target = node.arguments[0].getText();
        const nativeTarget =
          path === "preview-card/root/PreviewCardRoot.test.tsx" && target === "positioner"
            ? 'screen.getByTestId("popup")'
            : target;
        fixtureImports.add("nativePointer");
        edits.push([
          node.getStart(),
          node.getEnd(),
          `${prefix}nativePointer(${nativeTarget}, "${type}"${node.arguments[1] ? `, ${node.arguments[1].getText()}` : ""})`,
        ]);
      }
      if (
        name === "user.pointer" &&
        node.arguments[0].getText().includes("'[TouchA]'") &&
        ts.isObjectLiteralExpression(node.arguments[0])
      ) {
        const target = node.arguments[0].properties.find(
          (prop) => prop.name?.getText() === "target",
        );
        if (target) {
          fixtureImports.add("nativeTouchPress");
          edits.push([
            node.getStart(),
            node.getEnd(),
            `${prefix}nativeTouchPress(${target.initializer.getText()})`,
          ]);
        }
      }
      if (
        name === "expect.toBe" &&
        /(?:\.trigger|\.target)$/.test(node.expression.expression.arguments[0].getText()) &&
        /^(?:trigger[A-Z]?|screen\.getBy(?:TestId|Role)\()/.test(node.arguments[0]?.getText())
      ) {
        fixtureImports.add("nativePublicHost");
        const value = node.arguments[0];
        const [actual] = node.expression.expression.arguments;
        edits.push([
          node.getStart(),
          node.getEnd(),
          `expect(${actual.getText()} === nativePublicHost(${value.getText()})).toBe(true)`,
        ]);
      }
      if (
        name === "expect.toBe" &&
        path === "popover/close/PopoverClose.test.tsx" &&
        node.expression.expression.arguments[0].getText().endsWith(".trigger?.id")
      ) {
        fixtureImports.add("nativePublicHost");
        const [actual] = node.expression.expression.arguments;
        const trigger = 'screen.getByRole("button", { name: "Trigger" })';
        edits.push([
          node.getStart(),
          node.getEnd(),
          `expect(nativeHostId(${trigger})).toBe(${node.arguments[0].getText()});
           expect(${actual.expression.getText()} === nativePublicHost(${trigger})).toBe(true)`,
        ]);
      }
      if (name === "expect.toBe" && /^(true|false)$/.test(node.arguments[0]?.getText())) {
        const [contained] = node.expression.expression.arguments;
        if (ts.isCallExpression(contained) && contained.expression.name?.text === "contains") {
          const parent = contained.expression.expression.getText();
          const child = contained.arguments[0].getText();
          const negated = node.arguments[0].getText() === "false" ? ".not" : "";
          edits.push([
            node.getStart(),
            node.getEnd(),
            `expect(${parent})${negated}.toContainElement(${child})`,
          ]);
        }
      }
    }
  }
  if (fixtureImports.size) {
    edits.push([
      source.end,
      source.end,
      `\nimport { ${[...fixtureImports].join(", ")} } from "#overlay-fixture";\n`,
    ]);
  }
  return edits;
}

function drawerRootNativeSourceEdits(source, path, wanted) {
  const edits = overlayFixtureSourceEdits(source, path, wanted);
  const timedSwipe = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "simulateTimedSwipe",
  );
  const setup = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "setupSwipeTestEnv",
  );
  if (!timedSwipe || !setup) throw new Error("The upstream timed Drawer fixtures changed");
  edits.push(
    [timedSwipe.getStart(), timedSwipe.getEnd(), ""],
    [
      setup.getStart(),
      setup.getEnd(),
      'import { layoutDrawer, nativeDrawerSteps as simulateTimedSwipe, nativeDrawerTranslation, nativeLayout } from "#overlay-fixture";',
    ],
  );
  const backCases = [...wanted].filter((test) =>
    testName(test).startsWith("<Drawer.Root /> › CloseWatcher › "),
  );
  if (backCases.length) edits.push(...drawerBackSourceEdits(source, backCases));
  for (const test of wanted) {
    const title = test.arguments[0].text;
    const overshoot =
      title === "damps active snap point overshoot after the swipe direction is established";
    const canceled =
      title === "clears swipe-dismiss styles when swipe close is canceled" ||
      title === "restores snap point and swipe offsets when swipe close is canceled";
    const pointerSteps = [];
    for (const node of findAll(test, ts.isStatement)) {
      const code = node.getText();
      if (code === "const env = setupSwipeTestEnv();") {
        edits.push([node.getStart(), node.getEnd(), ""]);
      }
      if (
        ts.isTryStatement(node) &&
        node.finallyBlock?.statements.length === 1 &&
        node.finallyBlock.statements[0].getText() === "env.cleanup();"
      ) {
        edits.push([node.getStart(), node.tryBlock.getStart(), ""]);
        edits.push([node.tryBlock.getEnd(), node.getEnd(), ""]);
      }
      if (overshoot && /^expect\(popup.style.transform\)/.test(code)) {
        edits.push([node.getStart(), node.getEnd(), ""]);
      }
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      const name = callName(call.expression);
      if (name === "env.pointAt") {
        edits.push([call.getStart(), call.expression.getEnd(), "await layoutDrawer"]);
        if (canceled) {
          edits.push([
            call.parent.getEnd(),
            call.parent.getEnd(),
            "\nconst restingTranslation = nativeDrawerTranslation(popup);",
          ]);
        }
      }
      if (name === "Object.defineProperty" && call.arguments[1].text === "offsetHeight") {
        const height = call.arguments[2].properties.find(
          (prop) => prop.name?.getText() === "value",
        );
        if (!height) throw new Error("The upstream Drawer height fixture changed");
        edits.push([
          call.getStart(),
          call.getEnd(),
          `await nativeLayout(${call.arguments[0].getText()}, 320, ${height.initializer.getText()})`,
        ]);
      }
      if (name === "waitSingleFrame") {
        edits.push([call.getStart(), call.getEnd(), "new Promise(requestAnimationFrame)"]);
      }
      if (overshoot && ["fireEvent.pointerDown", "fireEvent.pointerMove"].includes(name)) {
        const props = call.arguments[1].properties;
        const axis = (key) =>
          props.find((prop) => prop.name.getText() === key).initializer.getText();
        pointerSteps.push({
          type: name.endsWith("Down") ? "down" : "move",
          x: axis("clientX"),
          y: axis("clientY"),
          time: 1 + pointerSteps.length * 16,
        });
        if (pointerSteps.length > 1) edits.push([call.parent.getStart(), call.parent.getEnd(), ""]);
      }
      if (
        overshoot &&
        name === "Number.parseFloat" &&
        call.getText().includes("--drawer-swipe-movement-y")
      ) {
        edits.push([call.getStart(), call.getEnd(), "nativeDrawerTranslation(popup)"]);
      }
      if (
        canceled &&
        name === "expect.toBe" &&
        call.getText().includes("--drawer-swipe-movement-y")
      ) {
        edits.push([
          call.getStart(),
          call.getEnd(),
          "expect(nativeDrawerTranslation(popup)).toBe(restingTranslation)",
        ]);
      }
    }
    if (pointerSteps.length) {
      const start = findAll(test, ts.isCallExpression).find(
        (call) => callName(call.expression) === "fireEvent.pointerDown",
      );
      edits.push([
        start.parent.getStart(),
        start.parent.getEnd(),
        `await simulateTimedSwipe(viewport, [${pointerSteps
          .map(({ type, x, y, time }) => `{ type: "${type}", x: ${x}, y: ${y}, time: ${time} }`)
          .join(", ")}]);`,
      ]);
    }
    for (const expression of findAll(test, ts.isBinaryExpression)) {
      const { left, right } = expression;
      if (left.getText() === "popup.style.width" && right.text === "200px") {
        edits.push([
          expression.getStart(),
          expression.getEnd(),
          "await nativeLayout(viewport, 200, 400)",
        ]);
      }
    }
  }
  return edits;
}

function drawerBackSourceEdits(source, wanted) {
  const edits = [];
  const suite = wanted[0].parent.parent;
  if (!ts.isBlock(suite) || !suite.getText().includes("class CloseWatcherStub")) {
    throw new Error("The upstream Drawer CloseWatcher fixture changed");
  }
  const testDrawer = suite.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "TestDrawer",
  );
  const currentWatcher = suite.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "currentWatcher",
  );
  const requestClose = suite.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "requestClose",
  );
  edits.push(
    [
      suite.statements[0].getStart(),
      testDrawer.getStart(),
      "let back; beforeEach(() => { back = observeNativeBack(); });\n",
    ],
    [currentWatcher.getStart(), requestClose.getEnd(), ""],
    [source.end, source.end, '\nimport { observeNativeBack } from "#overlay-fixture";\n'],
  );
  for (const test of wanted) {
    const title = test.arguments[0].text;
    const stepped = title.startsWith("steps through content");
    const teardown = title === "destroys the watcher on unmount";
    const keeps = title.startsWith("keeps the same watcher");
    const body = test.arguments[1].body;
    const firstRequest = body.statements.find(
      (statement) => statement.getText() === "await requestClose();",
    );
    edits.push([
      firstRequest.getStart(),
      firstRequest.getStart(),
      [
        `const listener = back.${stepped || teardown ? "registeredRequest" : "modalRequest"}();`,
        "const removed = back.observeRemoval();",
      ].join("\n") + "\n",
    ]);
    for (const statement of body.statements) {
      const original = statement.getText();
      if (
        /^const (?:watcher|instanceCount) =|^expect\(CloseWatcherStub.instances\)/.test(original)
      ) {
        edits.push([statement.getStart(), statement.getEnd(), ""]);
      }
      if (original === "await requestClose();") {
        const request =
          stepped || teardown
            ? "expect(await back.request(listener)).toBe(true);"
            : "await back.request(listener);";
        edits.push([statement.getStart(), statement.getEnd(), request]);
      }
      if (original === "expect(watcher.active).toBe(true);") {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          "expect(removed).not.toHaveBeenCalled();",
        ]);
      }
      if (/^expect\((?:currentWatcher\(\)|watcher)\.active\).toBe\(false\)/.test(original)) {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          "expect(removed).toHaveBeenCalledTimes(1);",
        ]);
      }
      if (stepped && original === "await requestClose(false);") {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          `expect(await back.request(listener)).toBe(true);
           expect(screen.getByRole("dialog")).toHaveTextContent("step 0");
           expect(await back.request(listener)).toBe(true);`,
        ]);
      }
      if (keeps && original === "expect(handleOpenChange).toHaveBeenCalledTimes(2);") {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          `\nconst [canceled, accepted] = handleOpenChange.mock.calls;
           expect(canceled).toEqual([false, expect.objectContaining({ reason: REASONS.escapeKey, isCanceled: true })]);
           expect(accepted).toEqual([false, expect.objectContaining({ reason: REASONS.escapeKey, isCanceled: false })]);`,
        ]);
      }
      if (teardown && original === "unmount();") {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          `\nexpect(await back.request(listener)).toBe(false);
           expect(handleOpenChange).toHaveBeenCalledExactlyOnceWith(
             false, expect.objectContaining({ reason: REASONS.escapeKey, isCanceled: true }),
           );`,
        ]);
      }
    }
    for (const node of findAll(test, ts.isJsxOpeningElement).concat(
      findAll(test, ts.isJsxSelfClosingElement),
    )) {
      if ((stepped || teardown) && node.tagName.getText() === "TestDrawer") {
        edits.push([node.tagName.getEnd(), node.tagName.getEnd(), " modal={false}"]);
      }
    }
    for (const node of findAll(test, ts.isBinaryExpression)) {
      if (node.getText() === "step > 0 && details.event.cancelable") {
        edits.push([node.getStart(), node.getEnd(), "step > 0"]);
      }
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (node.getText() === "REASONS.closeWatcher") {
        edits.push([node.getStart(), node.getEnd(), "REASONS.escapeKey"]);
      }
    }
  }
  return edits;
}

function drawerSnapPointSourceEdits(source, path, wanted) {
  const edits = overlayFixtureSourceEdits(source, path, wanted);
  for (const node of findAll(source, ts.isFunctionDeclaration)) {
    if (node.name?.text === "SnapPointProbe") {
      const start = node.name.end;
      edits.push([start, start + 2, "({ viewportHeight })"]);
    }
  }
  for (const node of findAll(source, ts.isJsxSelfClosingElement)) {
    if (node.tagName.getText() === "SnapPointProbe") {
      edits.push([
        node.getStart(),
        node.getEnd(),
        "<SnapPointProbe viewportHeight={viewportHeight} />",
      ]);
    }
  }
  for (const ref of findAll(
    source,
    (node) => ts.isJsxAttribute(node) && node.name.getText() === "ref",
  )) {
    const viewport = ref.parent.parent.tagName.getText() === "Drawer.Viewport";
    edits.push([ref.getStart(), ref.getEnd(), viewport ? 'testID="viewport"' : ""]);
  }
  for (const node of findAll(source, ts.isCallExpression)) {
    const callee = callName(node.expression);
    if (callee === "useDrawerSnapPoints") {
      edits.push([node.getStart(), node.getEnd(), "useDrawerSnapPoints(viewportHeight)"]);
    }
    if (callee === "createRenderer") {
      edits.push([
        node.parent.parent.parent.getStart(),
        node.parent.parent.parent.getEnd(),
        "const render = renderDrawerSnapPoints;",
      ]);
    }
    if (
      callee === "screen.getByTestId.style.getPropertyValue" &&
      node.arguments[0]?.text === "--drawer-snap-point-offset"
    ) {
      edits.push([
        node.getStart(),
        node.getEnd(),
        `nativeStyle(${node.expression.expression.expression.getText()}, "transform")[0].translateY`,
      ]);
      const expected = node.parent.parent.parent.arguments[0];
      edits.push([expected.getStart(), expected.getEnd(), expected.text.replace("px", "")]);
    }
  }
  for (const node of findAll(source, ts.isStatement)) {
    if (node.getText() === "const previousFontSize = document.documentElement.style.fontSize;") {
      edits.push([node.getStart(), node.getEnd(), "const restoreFont = setDrawerFontSize(20);"]);
    }
    if (node.getText() === "document.documentElement.style.fontSize = '20px';") {
      edits.push([node.getStart(), node.getEnd(), ""]);
    }
    if (node.getText() === "document.documentElement.style.fontSize = previousFontSize;") {
      edits.push([node.getStart(), node.getEnd(), "restoreFont();"]);
    }
  }
  edits.push([
    source.end,
    source.end,
    '\nimport { renderDrawerSnapPoints, setDrawerFontSize } from "#overlay-fixture";\n',
  ]);
  return edits;
}

function drawerPopupNativeSourceEdits(source, path, wanted) {
  const edits = [
    ...overlayFixtureSourceEdits(source, path, wanted),
    ...overlaySourceEdits(source, path, wanted),
  ];
  const safeReact = source.statements.find(
    (node) =>
      ts.isImportDeclaration(node) && node.moduleSpecifier.text === "@base-ui/utils/safeReact",
  );
  if (!safeReact) throw new Error("The upstream Drawer development diagnostic fixture changed");
  edits.push([
    safeReact.getStart(),
    safeReact.getEnd(),
    'import { SafeReact } from "@rnbase-ui/utils/safeReact";',
  ]);
  let usesCounts = false;
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (title === "ignores a queued measurement after the popup unmounts") {
      const [body] = test.arguments.slice(1).map((fn) => fn.body);
      for (const statement of body.statements) {
        if (
          /^(?:const resizeCallbacks|const OriginalResizeObserver|globalThis.ResizeObserver)/.test(
            statement.getText(),
          )
        ) {
          edits.push([statement.getStart(), statement.getEnd(), ""]);
        }
      }
      for (const statement of findAll(test, ts.isStatement)) {
        if (statement.getText() === "const callbacks = resizeCallbacks.slice();") {
          edits.push([
            statement.getStart(),
            statement.getEnd(),
            `const onLayout = screen.getByTestId("popup").props.onLayout;
             expect(typeof onLayout).toBe("function");`,
          ]);
        }
        if (
          statement.getText() ===
          "callbacks.forEach((callback) => callback([], {} as ResizeObserver));"
        ) {
          edits.push([
            statement.getStart(),
            statement.getEnd(),
            "onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 200 } } });",
          ]);
        }
        if (statement.getText() === "globalThis.ResizeObserver = OriginalResizeObserver;") {
          edits.push([statement.getStart(), statement.getEnd(), ""]);
        }
      }
      const [attempt] = body.statements.filter(ts.isTryStatement);
      edits.push([attempt.getStart(), attempt.tryBlock.getStart(), ""]);
      edits.push([attempt.tryBlock.getEnd(), attempt.getEnd(), ""]);
    }
    if (
      ![
        "keeps the parent nested state when a closed handle-backed nested drawer mounts",
        "does not treat dialogs inside nested drawers as nested drawers",
        "does not treat alert dialogs inside nested drawers as nested drawers",
        "clears parent nested drawer state as soon as a nested drawer closes",
      ].includes(title)
    )
      continue;
    usesCounts = true;
    const trackChanges = title.startsWith("does not treat");
    for (const node of findAll(test, ts.isJsxOpeningElement)) {
      if (node.tagName.getText() !== "Drawer.Popup") continue;
      const id = node.attributes.properties.find(
        (attr) => ts.isJsxAttribute(attr) && attr.name.getText() === "data-testid",
      )?.initializer?.text;
      if (!["parent-popup", "child-popup"].includes(id)) continue;
      const record =
        trackChanges && id === "parent-popup" ? " record={observedNestedDrawerCounts}" : "";
      edits.push([
        node.getEnd(),
        node.getEnd(),
        `<DrawerCountProbe testID="${id}-nested-count"${record} />`,
      ]);
    }
    if (trackChanges) {
      const body = test.arguments[1].body;
      edits.push([
        body.getStart() + 1,
        body.getStart() + 1,
        "\nconst observedNestedDrawerCounts = [];",
      ]);
      for (const statement of body.statements) {
        if (
          /^(?:const observedNestedDrawerCounts|const observer = new MutationObserver|observer\.observe|observer\.disconnect)/.test(
            statement.getText(),
          )
        ) {
          edits.push([statement.getStart(), statement.getEnd(), ""]);
        }
      }
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      if (call.arguments[0]?.text !== "--nested-drawers") continue;
      const parent = call.expression.expression.expression.getText();
      const id = parent === "parentPopup" ? "parent-popup" : "child-popup";
      edits.push([
        call.getStart(),
        call.getEnd(),
        `nativeText(screen.getByTestId("${id}-nested-count"))`,
      ]);
    }
  }
  if (usesCounts) {
    edits.push([
      source.end,
      source.end,
      `\nfunction DrawerCountProbe({ testID, record }) {
        const count = useDialogRootContext().useState("nestedOpenDrawerCount");
        React.useLayoutEffect(() => { record?.push(String(count)); }, [count, record]);
        return <Text testID={testID}>{String(count)}</Text>;
      }\n`,
    ]);
  }
  return edits;
}

function anchoredOverlayNativeSourceEdits(source, path, wanted) {
  const edits = [
    ...overlayFixtureSourceEdits(source, path, wanted),
    ...anchoredSourceEdits(source, path, wanted, { nativePointerEvents: true }),
    ...overlaySourceEdits(source, path, wanted),
  ];
  let placesPopup = false;
  let pressesOutside = false;
  if (path === "preview-card/root/PreviewCardRoot.detached-triggers.test.tsx") {
    for (const query of findAll(source, ts.isCallExpression)) {
      if (
        callName(query.expression) === "screen.getByText" &&
        /^Trigger [12]$/.test(query.arguments[0]?.text)
      ) {
        edits.push([
          query.getStart(),
          query.getEnd(),
          `screen.getByRole("link", { name: ${query.arguments[0].getText()} })`,
        ]);
      }
      if (callName(query.expression) === "randomStringValue") {
        edits.push([query.getStart(), query.getEnd(), '"preview-card-popup"']);
      }
    }
  }
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (
      path.startsWith("preview-card/") &&
      title === "unmounts the preview card when the `unmount` method is called"
    ) {
      const unhover = findAll(test, ts.isExpressionStatement).find((statement) =>
        statement.getText().startsWith("await user.unhover"),
      );
      edits.push([
        unhover.getEnd(),
        unhover.getEnd(),
        '\nawait waitFor(() => expect(screen.getByTestId("popup")).toHaveAttribute("data-closed"));',
      ]);
    }
    if (
      path === "preview-card/root/PreviewCardRoot.detached-triggers.test.tsx" &&
      title === "should open the preview card immediately when hovering another trigger"
    ) {
      for (const call of findAll(test, ts.isCallExpression)) {
        if (callName(call.expression) === "user.hover") {
          placesPopup = true;
          edits.push([
            call.parent.parent.getEnd(),
            call.parent.parent.getEnd(),
            `\nawait placeFixturePopup(${call.arguments[0].getText()}, screen.getByTestId("positioner"), screen.getByTestId(popupId));`,
          ]);
        }
      }
      for (const tag of findAll(test, ts.isJsxOpeningElement)) {
        if (tag.tagName.getText() === "PreviewCard.Positioner") {
          edits.push([tag.tagName.getEnd(), tag.tagName.getEnd(), ' testID="positioner"']);
        }
      }
    }
    if (
      /^(?:tooltip|preview-card)\/root\/[^.]+\.test\.tsx$/.test(path) &&
      [
        "should open when the trigger is focused",
        "should open when the trigger is hovered",
        "should close when the trigger is blurred",
      ].includes(title)
    ) {
      const checkpoint = test.arguments[1].body.statements.find((stmt) =>
        title.endsWith("blurred")
          ? stmt.getText().includes("trigger.blur()")
          : stmt.getText().startsWith("expect(screen.getByText('Content'))"),
      );
      if (!checkpoint) throw new Error(`Missing visible checkpoint for ${path} › ${title}`);
      placesPopup = true;
      edits.push([
        checkpoint.getStart(),
        checkpoint.getStart(),
        `await placeFixturePopup(
          screen.getByTestId("trigger"), screen.getByTestId("positioner"), screen.getByTestId("popup")
        );\n`,
      ]);
    }
    if (
      path === "popover/root/PopoverRoot.test.tsx" &&
      [
        "should close child popover when clicking parent popover",
        "reports the active trigger for an outside press close",
      ].includes(title)
    ) {
      pressesOutside = true;
      for (const call of findAll(test, ts.isCallExpression)) {
        const name = callName(call.expression);
        if (name === "render") {
          edits.push([call.getStart(), call.expression.getEnd(), "renderUnderPortalHost"]);
        }
        if (
          ["user.click", "fireEvent.click"].includes(name) &&
          /^(?:parentPopup|screen\.getByRole\('button', \{ name: 'Outside' \}\))$/.test(
            call.arguments[0].getText(),
          )
        ) {
          const prefix = ts.isAwaitExpression(call.parent) ? "" : "await ";
          edits.push([call.getStart(), call.expression.getEnd(), `${prefix}nativeOutsidePress`]);
        }
      }
    }
  }
  if (placesPopup)
    edits.push([
      source.end,
      source.end,
      '\nimport { placeFixturePopup } from "#overlay-fixture";\n',
    ]);
  if (pressesOutside)
    edits.push([
      source.end,
      source.end,
      '\nimport { renderUnderPortalHost, nativeOutsidePress } from "#overlay-fixture";\n',
    ]);
  return edits;
}

function popoverDetachedSourceEdits(source, path, wanted) {
  const edits = anchoredOverlayNativeSourceEdits(source, path, wanted);
  const imports = new Set();
  for (const test of wanted) {
    const title = test.arguments[0].text;
    for (const statement of findAll(test, ts.isStatement)) {
      if (
        title === "when the popup moves to another trigger" &&
        /^expect\(trigger2?\.(?:previous|next)ElementSibling\)/.test(statement.getText())
      ) {
        edits.push([statement.getStart(), statement.getEnd(), ""]);
      }
      if (statement.getText() === "expect(initialTrigger.isConnected).toBe(false);") {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          "expect(initialTrigger).not.toBeOnTheScreen();",
        ]);
      }
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      const name = callName(call.expression);
      if (
        name === "expect.toBe" &&
        /(?:\.getById\('trigger'\)|\.activeTriggerElement)$/.test(
          call.expression.expression.arguments[0].getText(),
        )
      ) {
        imports.add("nativePublicHost");
        const [actual] = call.expression.expression.arguments;
        edits.push([
          call.getStart(),
          call.getEnd(),
          `expect(${actual.getText()} === nativePublicHost(${call.arguments[0].getText()})).toBe(true)`,
        ]);
      }
      if (
        name === "expect.toEqual" &&
        call.expression.expression.arguments[0].getText() === "refCalls"
      ) {
        imports.add("nativePublicHost");
        const [argument] = call.arguments[0].elements;
        edits.push([
          call.getStart(),
          call.getEnd(),
          `expect(refCalls).toHaveLength(1);
           expect(refCalls[0] === nativePublicHost(${argument.getText()})).toBe(true)`,
        ]);
      }
    }
    if (
      title ===
      "keeps registration on the attached store when a stale-ref component swaps its host node"
    ) {
      imports.add("placeFixturePopup");
      const staleButton = findAll(source, ts.isJsxSelfClosingElement).find(
        (node) => node.getText() === "<button key={nodeKey} {...props} ref={staleRef} />",
      );
      if (!staleButton) throw new Error("The upstream stale-ref button fixture changed");
      edits.push([
        staleButton.getStart(),
        staleButton.getEnd(),
        "<Pressable key={nodeKey} {...props} ref={staleRef}><Text>{props.children}</Text></Pressable>",
      ]);
      const positioner = findAll(
        test,
        (node) => ts.isJsxOpeningElement(node) && node.tagName.getText() === "Popover.Positioner",
      )[0];
      edits.push([
        positioner.tagName.getEnd(),
        positioner.tagName.getEnd(),
        ' testID="positioner"',
      ]);
      const check = test.arguments[1].body.statements.find((statement) =>
        statement.getText().startsWith("await waitFor"),
      );
      edits.push([
        check.getStart(),
        check.getStart(),
        `await placeFixturePopup(swappedTrigger, screen.getByTestId("positioner"), screen.getByTestId("popup"));\n`,
      ]);
    }
  }
  if (imports.size)
    edits.push([
      source.end,
      source.end,
      `\nimport { ${[...imports].join(", ")} } from "#overlay-fixture";\n`,
    ]);
  return edits;
}

function tooltipNativeSourceEdits(source, path, wanted) {
  const edits = anchoredOverlayNativeSourceEdits(source, path, wanted);
  const nestedTests = [...wanted].filter((test) => testName(test).startsWith("nested tooltips › "));
  if (nestedTests.length) {
    edits.push([
      source.end,
      source.end,
      '\nimport { nativeTooltipFocus, nativeTooltipPointer } from "#overlay-fixture";\n',
    ]);
  }
  for (const test of nestedTests) {
    const title = test.arguments[0].text;
    if (title === "should not reopen the outer tooltip when hovering the nested tooltip popup") {
      const render = findAll(test, ts.isCallExpression).find(
        (call) => callName(call.expression) === "render",
      );
      edits.push([
        render.expression.getStart(),
        render.expression.getEnd(),
        "renderUnderPortalHost",
      ]);
      edits.push([
        source.end,
        source.end,
        '\nimport { renderUnderPortalHost } from "#overlay-fixture";\n',
      ]);
    }
    for (const edit of edits) {
      if (edit[0] < test.getStart() || edit[1] > test.getEnd()) continue;
      edit[2] = edit[2]
        .replace("nativePointer(", "nativeTooltipPointer(")
        .replace("relatedTarget: document.body", "relatedTarget: null");
      if (title.includes("for touch pointers") && edit[2].includes('"mouseOver"')) {
        edit[2] = edit[2].replace('"mouseOver")', '"mouseOver", { pointerType: "touch" })');
      }
    }
    for (const statement of test.arguments[1].body.statements) {
      const code = statement.getText();
      const focus = /await act\(async \(\) => \{\s*(\w+)\.focus\(\);\s*\}\);/.exec(code);
      if (focus) {
        const target = focus[1];
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          `await nativeTooltipFocus(${target}${target === "after" ? ", innerTrigger" : ""});`,
        ]);
      }
      if (
        title === "should not re-announce an open outer tooltip when the pending reopen fires" &&
        code === "fireEvent.click(screen.getByTestId('open-outer'));"
      ) {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          'await fireEvent.press(screen.getByTestId("open-outer"));',
        ]);
      }
      if (title === "falls back to the event target when the composed path is empty") {
        if (/^(?:const mouseOverEvent|Object.defineProperty\(mouseOverEvent)/.test(code)) {
          edits.push([statement.getStart(), statement.getEnd(), ""]);
        }
        if (code === "innerTrigger.dispatchEvent(mouseOverEvent);") {
          edits.push([
            statement.getStart(),
            statement.getEnd(),
            'await nativeTooltipPointer(innerTrigger, "mouseOver");',
          ]);
        }
      }
    }
  }
  for (const test of wanted) {
    if (
      test.arguments[0].text ===
      "toggles instant animations for adjacent tooltips only while opening"
    ) {
      const roots = findAll(
        test,
        (node) => ts.isJsxOpeningElement(node) && node.tagName.getText() === "Tooltip.Root",
      );
      if (roots.length !== 2) throw new Error("The upstream adjacent tooltip fixture changed");
      edits.push([
        roots[1].tagName.getEnd(),
        roots[1].tagName.getEnd(),
        " onOpenChange={(open, details) => { if (!open) details.preventUnmountOnClose(); }}",
      ]);
      for (const statement of test.arguments[1].body.statements) {
        if (
          /^(?:const style =|globalThis.BASE_UI_ANIMATIONS_DISABLED =|expect\(secondPopup.getAnimations\(\))/.test(
            statement.getText(),
          )
        ) {
          edits.push([statement.getStart(), statement.getEnd(), ""]);
        }
      }
      for (const element of findAll(test, ts.isJsxSelfClosingElement)) {
        if (element.tagName.getText() === "style")
          edits.push([element.getStart(), element.getEnd(), "{null}"]);
      }
      for (const prop of findAll(test, ts.isPropertyAccessExpression)) {
        if (prop.expression.getText().endsWith(".dataset")) {
          const node = prop.expression.expression;
          edits.push([
            prop.getStart(),
            prop.getEnd(),
            `${node.getText()}.props["${prop.name.text === "instant" ? "data-instant" : "data-ending-style"}"]`,
          ]);
        }
      }
    }
    const propagation =
      test.arguments[0].text ===
      "allowPropagation() prevents stopPropagation on Escape while still closing";
    if (propagation || test.arguments[0].text === "should close when Escape is pressed") {
      for (const edit of edits) {
        if (edit[0] < test.getStart() || edit[1] > test.getEnd()) continue;
        if (edit[2].includes("nativeEscape(document.body)")) {
          edit[2] = edit[2].replace(
            "nativeEscape(document.body)",
            `nativeEscape(screen.getByTestId("popup")${propagation ? ", stopPropagationSpy" : ""})`,
          );
        }
      }
    }
    if (propagation) {
      for (const call of findAll(test, ts.isCallExpression)) {
        if (callName(call.expression) === "vi.spyOn") {
          edits.push([call.getStart(), call.getEnd(), "vi.fn()"]);
        }
        if (callName(call.expression) === "stopPropagationSpy.mockRestore") {
          edits.push([call.parent.getStart(), call.parent.getEnd(), ""]);
        }
      }
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      if (
        callName(call.expression) === "expect.toBe" &&
        call.expression.expression.arguments[0].getText().endsWith(".style.pointerEvents") &&
        call.arguments[0]?.text === ""
      ) {
        edits.push([call.arguments[0].getStart(), call.arguments[0].getEnd(), '"box-none"']);
      }
    }
  }
  const hoverCases = [...wanted].filter((test) => testName(test).includes(" › hoverable popup › "));
  if (!hoverCases.length) return edits;

  const hover = findAll(source, ts.isFunctionDeclaration).find(
    (node) => node.name?.text === "openByHover",
  );
  const center = findAll(source, ts.isFunctionDeclaration).find(
    (node) => node.name?.text === "center" && node.parent === hover.parent,
  );
  if (!hover || !center) throw new Error("The upstream Tooltip hoverable popup fixture changed");
  edits.push(
    [
      hover.getStart(),
      hover.getEnd(),
      `async function openByHover() {
        const trigger = screen.getByRole("button", { name: "Trigger" });
        await nativePointer(trigger, "pointerDown", { pointerType: "mouse" });
        await nativePointer(trigger, "mouseEnter");
        await nativePointer(trigger, "mouseMove");
        const popup = await screen.findByTestId("popup");
        const positioner = screen.getByTestId("positioner");
        const measured = await measureFixturePlacement(trigger, positioner, popup);
        measureNativeFixture(positioner, () => measured.positioner);
        return { trigger, popup, popupCenter: {
          clientX: (measured.positioner.left + measured.positioner.right) / 2,
          clientY: (measured.positioner.top + measured.positioner.bottom) / 2,
        } };
      }`,
    ],
    [center.getStart(), center.getEnd(), ""],
    [
      source.end,
      source.end,
      '\nimport { measureFixturePlacement, measureNativeFixture } from "#overlay-fixture";\n',
    ],
  );
  for (const test of hoverCases) {
    const binding = findAll(test, ts.isObjectBindingPattern).find(
      (node) => node.getText() === "{ trigger, popup }",
    );
    edits.push([binding.getStart(), binding.getEnd(), "{ trigger, popup, popupCenter }"]);
    for (const edit of edits) {
      if (edit[0] < test.getStart() || edit[1] > test.getEnd()) continue;
      edit[2] = edit[2]
        .replace("center(popup)", "popupCenter")
        .replace(
          "relatedTarget: document.body,",
          'relatedTarget: screen.getByRole("button", { name: "Outside" }),',
        )
        .replace("...center(screen.getByRole('button', { name: 'Outside' })),", "")
        .replace(
          'await nativePointer(popup, "mouseEnter")',
          'if (screen.queryByTestId("popup")) await nativePointer(popup, "mouseEnter")',
        );
    }
  }
  return edits;
}

function tooltipDisabledHostSourceEdits(source, path, wanted) {
  const edits = anchoredOverlayNativeSourceEdits(source, path, wanted);
  for (const test of wanted) {
    if (
      test.arguments[0].text ===
      "does not request an open when its previously active trigger is hovered while the tooltip is open without a trigger"
    ) {
      for (const call of findAll(test, ts.isCallExpression)) {
        if (callName(call.expression) === "wait") {
          edits.push([
            call.getStart(),
            call.getEnd(),
            `act(() => new Promise((resolve) => setTimeout(resolve, ${call.arguments[0].getText()})))`,
          ]);
        }
      }
    }
    if (
      ![
        "should switch to a rendered disabled button trigger when trigger hover is enabled",
        "opens on delayed hover when rendered as a disabled toolbar button",
      ].includes(test.arguments[0].text)
    )
      continue;
    for (const edit of edits) {
      if (edit[0] < test.getStart() || edit[1] > test.getEnd()) continue;
      edit[2] = edit[2]
        .replace(
          'nativePointer(trigger2, "mouseEnter")',
          'nativePointer(trigger2, "mouseEnter", { direct: true })',
        )
        .replace(
          'nativePointer(trigger, "pointerEnter")',
          'nativePointer(trigger, "pointerEnter", { direct: true })',
        );
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      if (
        callName(call.expression) === "expect.not.toHaveAttribute" &&
        call.arguments[0]?.text === "disabled"
      ) {
        edits.push([
          call.getStart(),
          call.getEnd(),
          "expect(trigger.props.disabled).toBeUndefined()",
        ]);
      }
    }
  }
  return edits;
}

function detachedDialogSourceEdits(source, path, wanted) {
  const edits = [
    ...overlayFixtureSourceEdits(source, path, wanted),
    ...overlaySourceEdits(source, path, wanted),
  ];
  let dispatchesEscape = false;
  for (const test of wanted) {
    for (const call of findAll(test, ts.isCallExpression)) {
      if (call.arguments[0]?.text === "--nested-dialogs") {
        const host = call.expression.expression.expression.getText();
        const id = host === "parent" ? "parent" : "help";
        edits.push([
          call.getStart(),
          call.getEnd(),
          `nativeText(screen.getByTestId("${id}-nested-count"))`,
        ]);
      }
      if (
        test.arguments[0].text === "when the popup opens and closes" &&
        callName(call.expression) === "user.keyboard"
      ) {
        dispatchesEscape = true;
        edits.push([
          call.getStart(),
          call.getEnd(),
          'escapeDetachedDialog(screen.getByTestId("popup"))',
        ]);
      }
      if (
        test.arguments[0].text.startsWith("keeps the parent nested state") &&
        call.getText() === "expect(screen.getByTestId('parent')).toBeVisible()"
      ) {
        edits.push([
          call.getStart(),
          call.getEnd(),
          `expect(screen.getByTestId("parent")).toHaveAttribute("data-open");
           expect(nativeStyle(screen.getByTestId("parent"), "display")).not.toBe("none")`,
        ]);
      }
    }
    if (!test.getText().includes("--nested-dialogs")) continue;
    for (const node of findAll(test, ts.isJsxOpeningElement)) {
      const id = node.attributes.properties.find(
        (attr) => ts.isJsxAttribute(attr) && attr.name.text === "data-testid",
      )?.initializer?.text;
      if (node.tagName.getText() === "Dialog.Popup" && ["parent", "help"].includes(id)) {
        edits.push([
          node.tagName.end,
          node.tagName.end,
          ` render={(props, state) => (
            <View {...props}>
              <Text testID="${id}-nested-count">{String(state.nestedOpenDialogCount)}</Text>
              {props.children}
            </View>
          )}`,
        ]);
      }
    }
  }
  if (dispatchesEscape) {
    edits.push([
      source.end,
      source.end,
      '\nimport { nativeEscape as escapeDetachedDialog } from "#overlay-fixture";\n',
    ]);
  }
  return edits;
}

function popoverPositionerSourceEdits(source, path, wanted) {
  const edits = overlayFixtureSourceEdits(source, path, wanted);
  let measured = false;
  let measuredCollision = false;
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (testName(test).includes(" › transform origin › ")) {
      measuredCollision = true;
      const body = test.arguments[1].body;
      for (const node of findAll(test, ts.isJsxOpeningElement)) {
        if (["Trigger", "Popover.Popup"].includes(node.tagName.getText())) {
          const id = node.tagName.getText() === "Trigger" ? "trigger" : "popup";
          edits.push([node.tagName.getEnd(), node.tagName.getEnd(), ` testID="${id}"`]);
        }
      }
      for (const statement of body.statements) {
        const code = statement.getText();
        if (code.startsWith("const positioner = screen.getByTestId")) {
          edits.push([
            statement.getEnd(),
            statement.getEnd(),
            '\nconst measured = await measureFixturePlacement(screen.getByTestId("trigger"), positioner, screen.getByTestId("popup"));',
          ]);
        }
        if (code.startsWith("expect(getTransformOrigin())")) {
          edits.push([statement.getStart(), statement.getEnd(), ""]);
        }
      }
      for (const call of findAll(test, ts.isCallExpression)) {
        const replacement = {
          "positioner.getBoundingClientRect": "measured.positioner",
          "trigger.getBoundingClientRect": "measured.anchor",
        }[callName(call.expression)];
        if (replacement) edits.push([call.getStart(), call.getEnd(), replacement]);
      }
      continue;
    }
    if (!title.startsWith("remains anchored if keepMounted=")) continue;
    measured = true;
    const body = test.arguments[1].body;
    edits.push(
      [
        body.getStart() + 1,
        body.getStart() + 1,
        '\njest.useFakeTimers({ doNotFake: ["queueMicrotask", "setImmediate"] });\ntry {\n',
      ],
      [body.getEnd() - 1, body.getEnd() - 1, "\n} finally {\n  jest.useRealTimers();\n}\n"],
    );
    const trigger = findAll(
      test,
      (node) => ts.isJsxOpeningElement(node) && node.tagName.getText() === "Trigger",
    )[0];
    edits.push([trigger.tagName.getEnd(), trigger.tagName.getEnd(), ' testID="trigger"']);
    for (const statement of body.statements) {
      if (statement.getText().startsWith("const positioner =")) {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          `\nlet top = 0;
          const measureAnchor = measureNativeFixture(screen.getByTestId("trigger"), () => ({ x: 5, y: top, width: 100, height: 100 }));
          await nativeLayout(positioner, 100, 100);`,
        ]);
      }
      if (
        statement.getText() === "expect(positioner.getBoundingClientRect()).toMatchObject(initial);"
      ) {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          "await waitFor(() => expect(nativePositionerRect(positioner)).toMatchObject(initial));",
        ]);
      }
      if (statement.getText() === "await setPropsAsync({ top: 100 });") {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          `measureAnchor.mockClear();
          top = 100;
          await setProps({ top });`,
        ]);
      }
      if (
        statement.getText().startsWith("await waitFor(") &&
        statement.getText().includes("getBoundingClientRect()).not.toMatchObject(initial)")
      ) {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          `// Drive the native anchor tracking interval and flush its position update.
          await nativeClock.tickAsync(64);
          expect(measureAnchor).toHaveBeenCalled();
          expect(nativePositionerRect(positioner)).not.toMatchObject(initial);`,
        ]);
      }
    }
    for (const node of findAll(test, ts.isBindingElement)) {
      if (node.name.getText() === "setPropsAsync") {
        edits.push([node.getStart(), node.getEnd(), "setProps"]);
      }
    }
    for (const node of findAll(test, ts.isCallExpression)) {
      if (node.getText() === "expect(positioner.getBoundingClientRect()).toMatchObject(final)") {
        edits.push([
          node.getStart(),
          node.getEnd(),
          "expect(nativePositionerRect(positioner)).toMatchObject(final)",
        ]);
      }
    }
  }
  if (measured) {
    edits.push([
      source.end,
      source.end,
      '\nimport { measureNativeFixture, nativeClock, nativeLayout, nativePositionerRect } from "#overlay-fixture";\n',
    ]);
  }
  if (measuredCollision) {
    edits.push([
      source.end,
      source.end,
      '\nimport { measureFixturePlacement } from "#overlay-fixture";\n',
    ]);
  }
  return edits;
}

function toastProviderSourceEdits(source, path, wanted) {
  return [
    ...overlayFixtureSourceEdits(source, path, wanted).map(([start, end, replacement]) => [
      start,
      end,
      replacement.replace("nativeClock as clock", "toastClock as clock"),
    ]),
    ...findAll(source, ts.isCallExpression)
      .filter(
        (call) =>
          callName(call.expression) === "describe.skipIf" &&
          call.arguments[0]?.getText() === "reactMajor < 19",
      )
      .map((call) => [call.getStart(), call.getEnd(), "describe"]),
  ];
}

function toastViewportSourceEdits(source, path, wanted) {
  const edits = [
    ...overlayFixtureSourceEdits(source, path, wanted).map(([start, end, replacement]) => [
      start,
      end,
      replacement.replace("nativeClock as clock", "toastClock as clock"),
    ]),
    ...toastSourceEdits(source, path, wanted).filter(
      (edit) => !edit[2].startsWith("await clock.tickAsync"),
    ),
  ];
  const windowEvent = findAll(
    source,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "dispatchWindowEvent",
  )[0];
  if (!windowEvent) throw new Error("The upstream Toast window event fixture changed");
  edits.push([
    windowEvent.getStart(),
    windowEvent.getEnd(),
    `let changeAppState;
     beforeEach(() => { changeAppState = observeToastAppState(); });
     const dispatchWindowEvent = (type) => changeAppState(type === "blur" ? "background" : "active");`,
  ]);
  for (const test of wanted) {
    const observesViewportHover = [
      "removes expanded on mouseleave when focus-visible not inside",
      "pauses timers when hovering",
      "resumes timers when not hovering",
      "stays expanded on a touch inside the viewport",
    ].includes(test.arguments[0].text);
    if (observesViewportHover) {
      for (const tag of findAll(test, ts.isJsxOpeningElement)) {
        if (tag.getText() === "<Toast.Viewport>") {
          edits.push([tag.tagName.getEnd(), tag.tagName.getEnd(), ' testID="viewport"']);
        }
      }
      for (const edit of edits) {
        if (edit[0] < test.getStart() || edit[1] > test.getEnd()) continue;
        if (edit[2].startsWith("await nativePointer")) {
          edit[2] = edit[2].replace(
            /^await nativePointer\(.+, ("mouseEnter"|"mouseLeave")\)$/,
            'await nativePointer(screen.getByTestId("viewport"), $1)',
          );
        }
      }
      for (const call of findAll(test, ts.isCallExpression)) {
        if (
          callName(call.expression) === "fireEvent.pointerDown" &&
          call.arguments[0].getText() === "viewport"
        ) {
          const converted = edits.find(
            ([start, end]) => start === call.getStart() && end === call.getEnd(),
          );
          converted[2] = `await fireEvent(viewport, "touchStart", {
             nativeEvent: { touches: [{ identifier: 1, pageX: 20, pageY: 20 }] },
           });
           await nativePointer(viewport, "mouseLeave")`;
        }
      }
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      if (
        callName(call.expression) === "dispatchWindowEvent" &&
        !ts.isAwaitExpression(call.parent)
      ) {
        edits.push([call.getStart(), call.expression.getEnd(), "await dispatchWindowEvent"]);
      }
    }
  }
  edits.push([
    source.end,
    source.end,
    '\nimport { observeToastAppState } from "#overlay-fixture";\n',
  ]);
  return edits;
}

function dialogPortalSourceEdits(source, path, wanted) {
  const edits = overlayFixtureSourceEdits(source, path, wanted);
  for (const attr of findAll(
    source,
    (node) => ts.isJsxAttribute(node) && node.name.text === "fallback",
  )) {
    edits.push([attr.getStart(), attr.getEnd(), "fallback={<Text>Loading…</Text>}"]);
  }
  return edits;
}

function popoverHoverFocusSourceEdits(source, _path, wanted) {
  const edits = [];
  const titles = [
    "does not move focus to the popover when opened with hover",
    "does not change focus when opened with hover and closed",
  ];
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (!titles.includes(title)) continue;
    const closes = title === titles[1];
    for (const statement of test.arguments[1].body.statements) {
      const code = statement.getText();
      if (code.startsWith("const style =")) {
        edits.push([statement.getStart(), statement.getEnd(), ""]);
      }
      if (/^await user.hover\(toggle\)/.test(code)) {
        edits.push([
          statement.getEnd(),
          statement.getEnd(),
          `\nawait placeFixturePopup(
            toggle, screen.getByTestId("positioner"), screen.getByTestId("popover-popup")
          );`,
        ]);
      }
      if (code.startsWith("await user.hover(firstInput)")) {
        edits.push([
          statement.getStart(),
          statement.getStart(),
          'await nativePointer(toggle, "mouseLeave", { relatedTarget: firstInput });\n',
        ]);
      }
      if (code.includes(closes ? "lastInput.focus()" : "toggle.focus()")) {
        edits.push([
          statement.getStart(),
          statement.getEnd(),
          closes
            ? `const blurInput = await focusFixtureInput(lastInput);
               try {
                 expect(nativeFocusObserved(lastInput)).toBe(true);`
            : "await act(() => nativePublicHost(toggle).focus());",
        ]);
      }
      if (code === "expect(lastInput).toHaveFocus();") {
        edits.push([statement.getEnd(), statement.getEnd(), "\n} finally { await blurInput(); }"]);
      }
    }
    for (const tag of findAll(test, ts.isJsxSelfClosingElement)) {
      if (tag.tagName.getText() === "style") edits.push([tag.getStart(), tag.getEnd(), "{null}"]);
    }
    for (const attribute of findAll(test, ts.isPropertyAssignment)) {
      if (attribute.name.getText() === "className") {
        edits.push([attribute.getStart(), attribute.getEnd() + 1, ""]);
      }
    }
  }
  if (edits.length) {
    edits.push([
      source.end,
      source.end,
      '\nimport { focusFixtureInput, nativePublicHost, placeFixturePopup } from "#overlay-fixture";\n',
    ]);
  }
  return edits;
}

function popoverTriggerSourceEdits(source, path, wanted) {
  const edits = overlayFixtureSourceEdits(source, path, wanted);
  for (const test of wanted) {
    for (const call of findAll(test, ts.isCallExpression)) {
      if (["trigger.click", "fireEvent.click"].includes(callName(call.expression))) {
        const wrapped = callName(call.expression) === "trigger.click";
        if (wrapped) {
          const action = call.parent.parent.parent.parent;
          edits.push([
            action.getStart(),
            action.getEnd(),
            'fireEvent.press(trigger, { nativeEvent: { pointerType: "mouse" } })',
          ]);
        } else {
          edits.push([
            call.getStart(),
            call.getEnd(),
            'await fireEvent.press(trigger, { nativeEvent: { pointerType: "mouse" } })',
          ]);
        }
      }
    }
  }
  return edits;
}

function drawerGestureSourceEdits(source, _path, wanted) {
  const edits = [];
  for (const test of wanted) {
    for (const node of findAll(test, ts.isStatement)) {
      const code = node.getText();
      if (
        code === "const originalElementFromPoint = document.elementFromPoint;" ||
        code === "document.elementFromPoint = originalElementFromPoint;"
      ) {
        edits.push([node.getStart(), node.getEnd(), ""]);
      }
      if (/^document\.elementFromPoint = \(\) => (?:popup|viewport);$/.test(code)) {
        const [, origin] = code.match(/=> (\w+);$/);
        edits.push([node.getStart(), node.getEnd(), `await layoutDrawer(${origin}, viewport);`]);
      }
      if (
        ts.isTryStatement(node) &&
        node.finallyBlock?.statements.length === 1 &&
        node.finallyBlock.statements[0].getText() ===
          "document.elementFromPoint = originalElementFromPoint;"
      ) {
        edits.push([node.getStart(), node.tryBlock.getStart(), ""]);
        edits.push([node.tryBlock.getEnd(), node.getEnd(), ""]);
      }
    }
    for (const call of findAll(test, ts.isCallExpression)) {
      const name = callName(call.expression);
      const type = {
        "fireEvent.pointerDown": "down",
        "fireEvent.pointerMove": "move",
        "fireEvent.pointerUp": "up",
        "fireEvent.pointerCancel": "cancel",
        "firePointer.down": "down",
        "firePointer.move": "move",
        "firePointer.up": "up",
      }[name];
      const [target, init] = call.arguments;
      if (type && init) {
        const compat = init.getText().includes("pointerType: 'touch'");
        const pointerEvent = `pointer${type[0].toUpperCase()}${type.slice(1)}`;
        edits.push([
          call.getStart(),
          call.getEnd(),
          compat
            ? `await nativePointer(${target.getText()}, "${pointerEvent}", ${init.getText()})`
            : `await nativeDrawerPointer(${target.getText()}, "${type}", ${init.getText()})`,
        ]);
      }
      if (name === "fireEvent.touchStart" && init.getText() === "{ touches: [] }") {
        edits.push([
          call.getStart(),
          call.getEnd(),
          `await fireEvent(${target.getText()}, "touchStart", { nativeEvent: { touches: [] } })`,
        ]);
      }
    }
  }
  edits.push([
    source.end,
    source.end,
    '\nimport { layoutDrawer, nativeDrawerPointer, nativePointer } from "#overlay-fixture";\n',
  ]);
  return edits;
}

function drawerViewportSourceEdits(source, path, wanted) {
  const edits = drawerGestureSourceEdits(source, path, wanted);
  let importsLayout = false;
  for (const test of wanted) {
    const title = test.arguments[0].text;
    if (title === "publishes resting snap progress before descendant layout effects") {
      importsLayout = true;
      edits.push(...drawerRestingProgressEdits(test));
      edits.push([
        source.end,
        source.end,
        `\nimport { useDialogRootContext as useDrawerDialogContext } from "${generatedNativeModule("dialog/root/DialogRootContext.js")}";
         import { getNativeDrawerBackdropState } from "${generatedNativeModule("drawer/viewport/nativeDrawerBackdropState.native.js")}";\n`,
      ]);
    }
    if (title === "cleans up when the popup unmounts during an active swipe") {
      const assertions = findAll(test, ts.isExpressionStatement).filter(
        (node) =>
          node.getText() ===
          "expect(screen.getByTestId('backdrop')).toHaveAttribute('data-swiping', '');",
      );
      if (assertions.length !== 2)
        throw new Error("The upstream Drawer swipe unmount fixture changed");
      const [, afterUnmount] = assertions;
      edits.push([
        afterUnmount.getStart(),
        afterUnmount.getEnd(),
        "expect(screen.getByTestId('backdrop')).not.toHaveAttribute('data-swiping');",
      ]);
    }
    if (title !== "publishes and clears swipe progress through Drawer.Provider") continue;
    importsLayout = true;
    const ref = findAll(test, (node) => ts.isJsxAttribute(node) && node.name.text === "ref")[0];
    if (!ref.initializer.getText().includes("value: 100")) {
      throw new Error("The upstream Drawer provider progress fixture changed");
    }
    edits.push([ref.getStart(), ref.getEnd(), ""]);
    const indent = findAll(
      test,
      (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "Drawer.Indent",
    )[0];
    edits.push([
      indent.tagName.getEnd(),
      indent.tagName.getEnd(),
      " style={({ swipeProgress, frontmostHeight }) => ({ opacity: swipeProgress, height: frontmostHeight || undefined })}",
    ]);
    const pointAt = findAll(test, ts.isStatement).find(
      (stmt) => stmt.getText() === "document.elementFromPoint = () => popup;",
    );
    edits.push([pointAt.getEnd(), pointAt.getEnd(), "\nawait nativeLayout(popup, 320, 100);"]);
    for (const call of findAll(test, ts.isCallExpression)) {
      const name = callName(call.expression);
      if (name !== "expect.toBe" && name !== "expect.toBeCloseTo") continue;
      const value = call.expression.expression.arguments[0].getText();
      if (value.includes("--drawer-swipe-progress")) {
        edits.push([
          call.getStart(),
          call.getEnd(),
          `expect(nativeStyle(indent, "opacity")).${name.endsWith("CloseTo") ? "toBeCloseTo(0.4)" : "toBe(0)"}`,
        ]);
      }
      if (value.includes("--drawer-height")) {
        edits.push([
          call.getStart(),
          call.getEnd(),
          `expect(nativeStyle(indent, "height")).${call.arguments[0].text === "100px" ? "toBe(100)" : "toBeUndefined()"}`,
        ]);
      }
    }
  }
  if (importsLayout) {
    edits.push([source.end, source.end, '\nimport { nativeLayout } from "#overlay-fixture";\n']);
  }
  return edits;
}

function drawerRestingProgressEdits(test) {
  const edits = [];
  const body = test.arguments[1].body;
  const observer = body.statements.find((node) =>
    node.getText().startsWith("const originalSetProperty"),
  );
  const attempt = body.statements.find(ts.isTryStatement);
  if (!observer || !attempt)
    throw new Error("The upstream Drawer resting progress fixture changed");
  edits.push([
    observer.getStart(),
    attempt.getEnd(),
    `await nativeLayout(screen.getByTestId("viewport"), 320, 200);
     await nativeLayout(screen.getByTestId("popup"), 320, 200);
     expect(nativeStyle(backdrop, "opacity")).toBe(1);
     observeProgress = true;
     await setProps({ snapPoint: "200px" });
     expect(appliedBeforePassiveEffect).toBe(true);
     expect(nativeStyle(backdrop, "opacity")).toBe(0);`,
  ]);
  const initialFlag = body.statements.find((node) =>
    node.getText().startsWith("let appliedBeforePassiveEffect"),
  );
  edits.push([
    initialFlag.getEnd(),
    initialFlag.getEnd(),
    `\nlet observeProgress = false;
      function ObserveBackdrop() {
        const state = getNativeDrawerBackdropState(useDrawerDialogContext());
        React.useLayoutEffect(() => state.subscribe(() => {
          if (observeProgress && state.getSnapshot().swipeProgress === 0 && appliedBeforePassiveEffect === null) {
            appliedBeforePassiveEffect = !snapPointPassiveEffectFlushed;
          }
        }), [state]);
        return null;
      }`,
  ]);
  const backdrop = findAll(
    test,
    (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText() === "Drawer.Backdrop",
  )[0];
  edits.push([
    backdrop.tagName.getEnd(),
    backdrop.tagName.getEnd(),
    " style={({ swipeProgress }) => ({ opacity: swipeProgress })}",
  ]);
  edits.push([backdrop.getStart(), backdrop.getStart(), "<ObserveBackdrop />"]);
  for (const ref of findAll(test, (node) => ts.isJsxAttribute(node) && node.name.text === "ref")) {
    const id = ref.parent.parent.tagName.getText() === "Drawer.Viewport" ? "viewport" : "popup";
    edits.push([ref.getStart(), ref.getEnd(), `testID="${id}"`]);
  }
  return edits;
}

module.exports = {
  anchoredOverlayNativeSourceEdits,
  anchoredSourceEdits,
  detachedDialogSourceEdits,
  dialogPortalSourceEdits,
  dialogPopoverDismissalSourceEdits,
  dialogRootSourceEdits,
  drawerGestureSourceEdits,
  drawerRootNativeSourceEdits,
  drawerSnapPointSourceEdits,
  drawerPopupNativeSourceEdits,
  drawerProviderSourceEdits,
  drawerSwipeSourceEdits,
  drawerViewportSourceEdits,
  overlaySourceEdits,
  overlayFixtureSourceEdits,
  popoverDetachedSourceEdits,
  popoverHoverFocusSourceEdits,
  popoverPositionerSourceEdits,
  popoverTriggerSourceEdits,
  toastSourceEdits,
  toastProviderSourceEdits,
  toastLabelSourceEdits,
  toastNativeSourceEdits,
  toastSwipeSourceEdits,
  toastViewportSourceEdits,
  tooltipNativeSourceEdits,
  tooltipDisabledHostSourceEdits,
};
