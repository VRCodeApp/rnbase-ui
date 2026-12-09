const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { basename, join } = require("node:path");
const ts = require("typescript-js");
const { apiSuiteTitle } = require("#generate");
const { behaviorDependencies, dedicatedSelection, selectedNames } = require("#behavior-planning");
const { attachDeviceEvidence, isUnportedPublic } = require("#device-evidence");
const {
  behaviorCases,
  behaviorGaps,
  behaviorResiduals,
  dedicatedCases,
  familyCases,
  nativeContracts,
} = require("#selection");
const { apiFixtureDisposition } = require("#api-selection");
const { utilityDisposition } = require("#selection-utilities");
const { privateComboboxDisposition } = require("#combobox-private-selection");
const { popupUtilityDisposition } = require("#selection-popup-utilities");
const { privateListDisposition } = require("#selection-private-list");
const { privatePointerDisposition } = require("#selection-private-pointer");
const { focusTestHelperDisposition } = require("#selection-focus-test-helpers");
const { sharedCases, sharedGaps } = require("#shared-selection");
const { temporalRows } = require("#temporal-cases");
const { installedMenuRows, installedMenuSharedRows } = require("#menu-installed-android-catalog");
const { installedRows: installedComboboxRows } = require("#combobox-keys-cases");
const {
  installedRows: installedNumberOtpRows,
  installedPartialRows: installedNumberOtpPartialRows,
} = require("#number-otp-installed-cases");
const { installedChoiceRows } = require("#choice-installed-cases");
const { installedDialogCompletionRows } = require("#dialog-completion-installed-cases");
const {
  installedDrawerKeyboardGeometryRows,
} = require("#drawer-keyboard-geometry-installed-cases");
const { installedDialogToastRows } = require("#dialog-toast-installed-cases");
const { installedScrollAreaTabRows } = require("#scroll-area-tab-installed-cases");
const {
  arrayLiteralOf,
  callName,
  conformanceCalls,
  conformanceOptions,
  findAll,
  fixtureName,
  generatedName,
  isTest,
  lineOf,
  readSource,
  repo,
  sharedHelpers,
  suiteNames,
  testFiles,
  testName,
  upstreamReact,
  upstreamPath,
} = require("#upstream");

const families = new Set(
  Object.keys(JSON.parse(readFileSync(require.resolve("@rnbase-ui/react/package.json"))).exports)
    .filter((path) => /^\.\/[^/]+$/.test(path))
    .map((path) => path.slice(2)),
);
const browserOnly = new Map([
  [
    "avatar/image/AvatarImage.test.tsx",
    [
      "<Avatar.Image /> › prop: keepMounted › resets the status when the source changes to an unloaded one",
    ],
  ],
  [
    "meter/indicator/MeterIndicator.test.tsx",
    [
      "<Meter.Indicator /> › internal styles › sets positioning styles",
      "<Meter.Indicator /> › internal styles › sets zero width when value is 0",
    ],
  ],
]);
function helperDefinitions() {
  return new Map(
    sharedHelpers.map((name) => {
      const file = `test/${name}.tsx`;
      const source = readSource(join(upstreamReact, file));
      const templates = findAll(source, isTest).map((node) => ({
        line: lineOf(node, source),
        title: testName(node),
        parameterRows: rowCount(node, source),
      }));
      return [name, { file, templates }];
    }),
  );
}

function rowCount(node, source, lowerBrowserGuards = false) {
  let count = 1;
  for (let parent = node; parent; parent = parent.parent) {
    if (!ts.isCallExpression(parent)) continue;
    const each = /^(?:it|test|describe)(?:\.[\w]+)*\.(each|for)$/.test(
      callName(parent.expression) ?? "",
    );
    if (!each || !ts.isCallExpression(parent.expression)) continue;
    const table = arrayLiteralOf(parent.expression.arguments[0], source, {
      allowMapped: true,
      lowerBrowserGuards,
    });
    if (
      !table ||
      table.elements.some((row) => ts.isSpreadElement(row) || ts.isOmittedExpression(row))
    )
      return null;
    count *= table.elements.length;
  }
  return count;
}

function nativeTitleVariants(node, title, source, lowerBrowserGuards) {
  const captured = new Set();
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (!ts.isCallExpression(parent)) continue;
    const name = callName(parent.expression);
    const [label, callback] = parent.arguments;
    if (name === "describe" && label && ts.isTemplateExpression(label)) {
      for (const span of label.templateSpans) {
        if (ts.isIdentifier(span.expression)) captured.add(span.expression.text);
      }
    }
    if (
      !captured.size ||
      !["describe.each", "describe.for"].includes(name) ||
      !ts.isCallExpression(parent.expression) ||
      !callback ||
      !ts.isFunctionLike(callback)
    )
      continue;

    const binding = callback.parameters[0]?.name;
    if (!binding || !ts.isObjectBindingPattern(binding)) continue;
    const fields = new Map(
      binding.elements
        .filter(
          ({ name, propertyName }) =>
            ts.isIdentifier(name) &&
            (!propertyName || ts.isIdentifier(propertyName) || ts.isStringLiteral(propertyName)),
        )
        .map(({ name, propertyName }) => [name.text, (propertyName ?? name).text]),
    );
    if ([...captured].some((key) => !fields.has(key))) continue;

    const table = arrayLiteralOf(parent.expression.arguments[0], source, { lowerBrowserGuards });
    if (!table || !table.elements.every(ts.isObjectLiteralExpression)) return undefined;
    const labels = new Set(
      label && ts.isStringLiteralLike(label)
        ? [...label.text.matchAll(/\$([\w]+)/g)].map(([, key]) => key)
        : [],
    );
    const variants = [];
    for (const row of table.elements) {
      const values = new Map();
      for (const property of row.properties) {
        if (
          ts.isPropertyAssignment(property) &&
          (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
          (ts.isStringLiteralLike(property.initializer) ||
            ts.isNumericLiteral(property.initializer))
        )
          values.set(property.name.text, property.initializer.text);
      }
      if ([...captured].some((key) => !values.has(fields.get(key)))) return undefined;
      variants.push(
        title.replace(/\$([\w]+)/g, (placeholder, key) => {
          if (captured.has(key)) return values.get(fields.get(key));
          return labels.has(key) ? (values.get(key) ?? placeholder) : placeholder;
        }),
      );
    }
    return variants;
  }
  return undefined;
}

function behaviorRows(file, source) {
  const path = file.replace(/^src\//, "");
  const family = path.split("/")[0];
  const cases = findAll(source, isTest);
  const selection = behaviorCases[path];
  const selected = selection ? new Set(selectedNames(cases, selection, source)) : new Set();
  const dedicated = new Map();
  for (const [nativeFile, titles] of Object.entries(dedicatedCases[path] ?? {})) {
    for (const entry of titles) {
      const { title, nativeTitle, matches } = dedicatedSelection(cases, source, entry);
      if (matches.length !== 1) {
        throw new Error(`Expected a unique upstream case for ${nativeFile}: ${file} › ${title}`);
      }
      const [node] = matches;
      if (selected.has(title) || dedicated.has(node)) {
        throw new Error(`Duplicate native behavior mapping for ${file} › ${title}`);
      }
      const parameterTitles = typeof entry === "object" ? entry.parameterTitles?.(node) : undefined;
      if (
        parameterTitles &&
        (!parameterTitles.length || new Set(parameterTitles).size !== parameterTitles.length)
      ) {
        throw new Error(`Expected distinct native parameter titles for ${file} › ${title}`);
      }
      dedicated.set(node, {
        nativeFile,
        nativeTitle,
        parameterTitles,
        ...(entry.coverageScope ? { coverageScope: entry.coverageScope } : {}),
        ...(entry.platformEvidence ? { platformEvidence: entry.platformEvidence } : {}),
      });
    }
  }
  return cases.map((node) => {
    const title = testName(node);
    const utility =
      privateComboboxDisposition(file, title) ??
      privateListDisposition(file, title) ??
      privatePointerDisposition(file, title) ??
      focusTestHelperDisposition(file, title) ??
      popupUtilityDisposition(file, title) ??
      (!families.has(family) || family === "use-render" ? utilityDisposition(file, title) : {});
    const row = {
      file,
      line: lineOf(node, source),
      title,
      ...(ts.isTemplateExpression(node.arguments[0])
        ? { titleExpression: node.arguments[0].getText(source) }
        : {}),
      family,
      parameterRows: rowCount(
        node,
        source,
        selected.has(title) && behaviorCases[path]?.lowerBrowserGuards,
      ),
      ...utility,
    };
    if (selected.has(title)) {
      const exactTitles = selection.exactParameterTitles?.(node, title, source);
      const variants =
        exactTitles ?? nativeTitleVariants(node, title, source, selection.lowerBrowserGuards);
      const coverageScope = selection.nativeInternalTitles?.includes(title)
        ? "native-internal"
        : selection.coverageScope;
      const platformEvidence = selection.platformEvidenceByLine?.[row.line];
      return {
        ...row,
        status: "generated-behavior",
        ...(platformEvidence && { platformEvidence }),
        nativeTitle: title,
        nativeFile: generatedName(path, "behavior"),
        ...(coverageScope ? { coverageScope } : {}),
        ...(variants ? { nativeTitleVariants: variants } : {}),
        ...(exactTitles ? { exactNativeTitles: true } : {}),
      };
    }
    if (dedicated.has(node)) {
      const { parameterTitles, ...mapping } = dedicated.get(node);
      // A case-specific disposition can expand a title that the file-level selector leaves literal.
      const exactTitles =
        parameterTitles ??
        (row.exactNativeTitles
          ? (row.nativeTitleVariants ?? [mapping.nativeTitle])
          : selection?.exactParameterTitles?.(node, title, source));
      // Explicit renderer titles also resolve opaque upstream tables. For a readable
      // table, keep the original registration count even when the renderer adapts it.
      const parameterRows = row.parameterRows ?? parameterTitles?.length ?? null;
      return {
        ...row,
        status: "dedicated",
        ...mapping,
        parameterRows,
        ...(parameterTitles && parameterTitles.length !== parameterRows
          ? { nativeParameterRows: parameterTitles.length }
          : {}),
        ...(exactTitles ? { nativeTitleVariants: exactTitles, exactNativeTitles: true } : {}),
      };
    }
    if (
      browserOnly.get(path)?.includes(title) ||
      suiteNames(node).some((name) => /^server.side rendering$/i.test(name)) ||
      family === "csp-provider"
    ) {
      return {
        ...row,
        status: "browser-only",
        reason:
          path === "avatar/image/AvatarImage.test.tsx"
            ? "HTMLImageElement.complete for a synchronously cached image"
            : "DOM CSS, CSP, or web hydration",
      };
    }
    if (utility.status) return row;
    if (!families.has(family) && !utility.publicEntry) return { ...row, status: "internal" };
    const dependencies = behaviorDependencies(node, source, behaviorCases[path]);
    return { ...row, status: "unported-behavior", dependencies };
  });
}

const apiClassMembership = new Map([
  [
    "renderProp:prop: render › should merge the rendering element className with the custom component className",
    {
      assertions: [
        "expect(component.classList.contains('component-classname')).toBe(true)",
        "expect(component.classList.contains('render-prop-classname')).toBe(true)",
      ],
      remaining:
        "Installed Android Fabric verifies both tokens on the same stock render host before refs attach and after a class update verifies both refs. The React props also drive native style in an explicit consumer. The original classList.contains assertions require the browser host's class list.",
    },
  ],
  [
    "renderProp:prop: render › should merge the rendering element resolved className with the custom component className",
    {
      assertions: [
        "expect(component.classList.contains('conditional-component-classname')).toBe(true)",
        "expect(component.classList.contains('render-prop-classname')).toBe(true)",
      ],
      remaining:
        "Installed Android Fabric verifies the callback receives component state and its resolved token and the render token both match the same host. An explicit consumer applies both through native style. The original classList.contains assertions require the browser host's class list.",
    },
  ],
  [
    "className:prop: className › should apply the className to the root element when passed as a string",
    {
      assertions: ["expect(screen.getByTestId('root')).toHaveClass('test-class')"],
      remaining:
        "Installed Android Fabric verifies the original token, its replacement, and its removal on the same default root. The original toHaveClass assertion requires the browser host's class attribute.",
    },
  ],
]);

const apiRenderRefs = new Map([
  [
    "renderProp:prop: render › should pass the ref to the custom component",
    [
      "expect(instanceFromRef!.tagName).toBe(Element.toUpperCase())",
      "expect(instanceFromRef!).toHaveAttribute('data-testid', 'wrapped')",
    ],
  ],
  [
    "renderProp:prop: render › should merge the rendering element ref with the custom component ref",
    [
      "expect(refA).not.toBe(null)",
      "expect(refA!.tagName).toBe(Element.toUpperCase())",
      "expect(refA!).toHaveAttribute('data-testid', 'wrapped')",
      "expect(refB).not.toBe(null)",
      "expect(refB!.tagName).toBe(Element.toUpperCase())",
      "expect(refB!).toHaveAttribute('data-testid', 'wrapped')",
    ],
  ],
]);

const reviewedApiAssertions = new Set();
const apiTests = ["propForwarding", "refForwarding", "renderProp", "className"].flatMap((name) => {
  const source = readSource(join(upstreamReact, "test/conformanceTests", `${name}.tsx`));
  return findAll(source, isTest).map((node) => {
    const title = testName(node);
    const key = `${name}:${title}`;
    const classMembership = apiClassMembership.get(key);
    const renderRefs = apiRenderRefs.get(key);
    const expectedAssertions = classMembership?.assertions ?? renderRefs;
    if (expectedAssertions) {
      const assertions = findAll(
        node,
        (child) => ts.isCallExpression(child) && callName(child.expression) === "expect",
      ).map((expectation) => {
        let assertion = expectation;
        while (
          ts.isPropertyAccessExpression(assertion.parent) ||
          ts.isCallExpression(assertion.parent)
        ) {
          assertion = assertion.parent;
        }
        return assertion.getText(source);
      });
      if (
        reviewedApiAssertions.has(key) ||
        JSON.stringify(assertions) !== JSON.stringify(expectedAssertions)
      ) {
        throw new Error(`Unexpected pinned API assertions for ${key}`);
      }
      reviewedApiAssertions.add(key);
    }
    return {
      helper: upstreamPath(source.fileName),
      helperLine: lineOf(node, source),
      title,
      hasAlternate: name === "propForwarding" || name === "renderProp",
      classMembership,
      renderRefs,
    };
  });
});
if (reviewedApiAssertions.size !== apiClassMembership.size + apiRenderRefs.size) {
  throw new Error("Missing pinned API assertion declaration");
}

function apiRows(file, source) {
  const path = file.replace(/^src\//, "");
  const family = path.split("/")[0];
  return conformanceCalls(source).flatMap((node) => {
    const fixture = fixtureName(node, source);
    const registration = apiFixtureDisposition(file, source, node);
    const disposition =
      fixture === "FilterDropdown.Clear" && registration.status !== "generated-api"
        ? { ...registration, ...utilityDisposition(file, fixture), status: "unported-api" }
        : registration;
    const { button, renderTag } = conformanceOptions(node);
    const variants = button && renderTag === "button" ? ["", "with a non-native button › "] : [""];
    return variants.flatMap((variant) =>
      apiTests
        .filter((test) => !variant || test.hasAlternate)
        .map((test) => {
          const title = `${variant}${test.title}`;
          let classification = disposition;
          if (test.classMembership) {
            const { remaining, assertions } = test.classMembership;
            classification =
              disposition.status === "generated-api"
                ? {
                    ...disposition,
                    status: "generated-api-partial",
                    classMembershipAssertions: assertions.length,
                    platformEvidence: {
                      platform: "android-fabric-api-36",
                      status: "passed",
                      receipt: "../device/shared-class-selectors-android/README.md",
                    },
                    remaining:
                      disposition.upstreamRegistration === "skipped"
                        ? `${remaining} The native fixture selects the item to mount it. The pinned upstream registration is skipped.`
                        : remaining,
                  }
                : {
                    status: "browser-only",
                    reason: "React Native hosts have no DOM class attribute or class list.",
                  };
          }
          if (
            classification.upstreamRegistration === "skipped" &&
            classification.status === "generated-api"
          ) {
            classification = {
              ...classification,
              status: "generated-api-partial",
              remaining:
                "The native host assertion runs with the item selected. The upstream browser fixture is skipped.",
            };
          }
          const generated =
            classification.status === "generated-api" ||
            classification.status === "generated-api-partial";
          return {
            file,
            line: lineOf(node, source),
            title: [...suiteNames(node), "Base UI component API", title].join(" › "),
            fixture,
            helper: test.helper,
            helperLine: test.helperLine,
            family,
            parameterRows: 1,
            ...classification,
            ...(generated &&
              test.renderRefs && {
                browserRenderRefTag: (variant ? "div" : renderTag).toUpperCase(),
                browserRenderRefAssertions: test.renderRefs.filter(
                  (assertion) =>
                    assertion.includes(".tagName") || assertion.includes(".toHaveAttribute("),
                ),
              }),
            ...(generated
              ? {
                  nativeTitle: `${apiSuiteTitle(path, source, node)} › ${title}`,
                  nativeFile: generatedName(path, "api"),
                }
              : {}),
          };
        }),
    );
  });
}

function countBy(rows, key) {
  const counts = {};
  for (const row of rows) {
    const name = row[key];
    counts[name] ??= { declarations: 0, knownRows: 0, unresolvedDeclarations: 0 };
    counts[name].declarations++;
    if (row.parameterRows === null) counts[name].unresolvedDeclarations++;
    else counts[name].knownRows += row.parameterRows;
  }
  return counts;
}

function isAdaptedNavigationMenu(row) {
  return (
    row.file === "src/navigation-menu/content/NavigationMenuContent.test.tsx" &&
    row.line === 9 &&
    row.fixture === "NavigationMenu.Content"
  );
}

function fabricClassMembership(rows) {
  const counts = {
    browserClassOnly: { declarations: 0, membershipAssertions: 0 },
    upstreamSkippedAdapted: { declarations: 0, membershipAssertions: 0 },
  };
  const cases = rows.filter((row) => row.classMembershipAssertions !== undefined);
  for (const row of cases) {
    const key = `${row.nativeFile} › ${row.nativeTitle}`;
    if (row.status !== "generated-api-partial" || row.parameterRows !== 1) {
      throw new Error(`Invalid class membership mapping: ${key}`);
    }
    if (isAdaptedNavigationMenu(row) !== (row.upstreamRegistration === "skipped")) {
      throw new Error(`Unreviewed skipped class membership mapping: ${key}`);
    }
    const bucket =
      row.upstreamRegistration === "skipped"
        ? counts.upstreamSkippedAdapted
        : counts.browserClassOnly;
    bucket.declarations++;
    bucket.membershipAssertions += row.classMembershipAssertions;
  }
  return { kind: "class membership", cases, counts };
}

function fabricRenderRefs(rows) {
  const counts = Object.fromEntries(
    ["activePublic", "nativeInternal", "upstreamSkippedAdapted"].map((name) => [
      name,
      { registrations: 0, callbackRefs: 0, browserRepresentationAssertions: 0 },
    ]),
  );
  const cases = rows.filter((row) => row.browserRenderRefAssertions !== undefined);
  for (const row of cases) {
    const adapted = isAdaptedNavigationMenu(row);
    const assertions = row.browserRenderRefAssertions.length;
    if (
      row.status !== (adapted ? "generated-api-partial" : "generated-api") ||
      (row.upstreamRegistration === "skipped") !== adapted ||
      row.parameterRows !== 1 ||
      ![2, 4].includes(assertions)
    ) {
      throw new Error(`Invalid render ref mapping: ${row.nativeFile} › ${row.nativeTitle}`);
    }
    const bucket = adapted
      ? counts.upstreamSkippedAdapted
      : row.coverageScope === "native-internal"
        ? counts.nativeInternal
        : counts.activePublic;
    bucket.registrations++;
    // Each recipient has one original tagName assertion and one data-testid assertion.
    bucket.callbackRefs += assertions / 2;
    bucket.browserRepresentationAssertions += assertions;
  }
  return { kind: "render ref", cases, counts };
}

function requireFabricApiPasses(groups, fabricResults) {
  const expected = new Map();
  for (const { kind, cases } of groups) {
    if (!cases.length) throw new Error(`No Fabric ${kind} mappings`);
    for (const { nativeFile, nativeTitle } of cases) {
      const key = `${nativeFile} › ${nativeTitle}`;
      if (!nativeFile || !nativeTitle || expected.has(key)) {
        throw new Error(`Invalid or duplicate Fabric ${kind} mapping: ${key}`);
      }
      expected.set(key, kind);
    }
  }
  const matched = new Set();
  for (const suite of fabricResults.testResults) {
    for (const test of suite.assertionResults) {
      const key = [basename(suite.name), ...test.ancestorTitles, test.title].join(" › ");
      const kind = expected.get(key);
      if (!kind && test.status === "pending") continue;
      if (!kind || matched.has(key) || test.status !== "passed") {
        throw new Error(`Expected exactly one passing Fabric ${kind ?? "API"} result: ${key}`);
      }
      matched.add(key);
    }
  }
  for (const [key, kind] of expected) {
    if (!matched.has(key)) throw new Error(`Missing Fabric ${kind} result: ${key}`);
  }
}

function classMembershipCoverage(rows, fabricResults) {
  const classMembership = fabricClassMembership(rows);
  requireFabricApiPasses([classMembership], fabricResults);
  return classMembership.counts;
}

function browserClassMembershipCoverage(rows, report, outcome) {
  assert.equal(report.success, true, "Browser run failed");
  assert.equal(outcome.reason, "passed", "Browser run did not pass");
  assert.deepEqual(outcome.errors, [], "Browser suite or environment errors");
  assert.deepEqual(outcome.firstAttemptFailures, [], "Browser tests failed on the first attempt");

  const expected = new Map();
  const titles = new Set();
  let passed = 0;
  let skipped = 0;
  let membershipAssertions = 0;
  for (const row of rows) {
    if (row.classMembershipAssertions === undefined) continue;
    titles.add(row.title.split(" › ").at(-1));
    const status = row.upstreamRegistration === "skipped" ? "skipped" : "passed";
    const key = [row.file, row.title, status].join(" › ");
    // A file can register the same upstream helper for several component parts.
    expected.set(key, (expected.get(key) ?? 0) + 1);
    if (status === "skipped") skipped++;
    else {
      passed++;
      membershipAssertions += row.classMembershipAssertions;
    }
  }
  assert.ok(passed > 0, "No active upstream class registrations");

  const files = new Set();
  for (const suite of report.testResults) {
    const file = suite.name.split("/packages/react/").at(-1);
    assert.ok(!files.has(file), `Duplicate browser test file: ${file}`);
    files.add(file);
    for (const test of suite.assertionResults) {
      if (!titles.has(test.title)) continue;
      const key = [file, ...test.ancestorTitles, test.title, test.status].join(" › ");
      const remaining = expected.get(key);
      assert.ok(remaining, `Unexpected browser result: ${key}`);
      if (remaining === 1) expected.delete(key);
      else expected.set(key, remaining - 1);
    }
  }
  assert.equal(expected.size, 0, `Missing browser result: ${expected.keys().next().value}`);
  return { passed, skipped, membershipAssertions };
}

function fabricApiCoverage(rows, fabricResults) {
  const classMembership = fabricClassMembership(rows);
  const renderRefs = fabricRenderRefs(rows);
  requireFabricApiPasses([classMembership, renderRefs], fabricResults);

  // Many different helper tests run from the same source describeConformance call.
  const invocations = (cases) => new Set(cases.map(({ file, line }) => `${file}:${line}`));
  const classInvocations = invocations(classMembership.cases);
  const refInvocations = invocations(renderRefs.cases);
  return {
    partialClassMembership: classMembership.counts,
    verifiedRenderRefs: renderRefs.counts,
    fabricApiInvocations: {
      distinct: new Set([...classInvocations, ...refInvocations]).size,
      sharedByBoth: [...classInvocations].filter((key) => refInvocations.has(key)).length,
    },
  };
}

function mappedSharedCases(definitions, registrations) {
  const entries = [
    ...sharedCases.map((mapping) => ({
      ...mapping,
      status: mapping.remaining === undefined ? "dedicated-shared" : "dedicated-shared-partial",
    })),
    ...sharedGaps,
  ];
  return entries.map((mapping) => {
    const {
      file,
      helper,
      fixtureTitle,
      helperTitle,
      nativeFile,
      nativeTitle,
      nativeTitleVariants,
      platformEvidence,
      remaining,
      status,
    } = mapping;
    const definition = definitions.get(helper);
    const use = registrations.filter(
      (registration) =>
        registration.file === file &&
        registration.name === helper &&
        registration.suites.join(" › ") === fixtureTitle,
    );
    const template = definition?.templates.filter((test) => test.title === helperTitle);
    if (use.length !== 1 || template?.length !== 1) {
      throw new Error(
        `Invalid shared conformance mapping: ${file} › ${fixtureTitle} › ${helper} › ${helperTitle}`,
      );
    }
    use[0].reviewedTitles ??= [];
    if (use[0].reviewedTitles.includes(helperTitle)) {
      throw new Error(`Duplicate shared conformance mapping: ${file} › ${helper} › ${helperTitle}`);
    }
    use[0].reviewedTitles.push(helperTitle);
    const runsInNative = status === "dedicated-shared" || status === "dedicated-shared-partial";
    if (runsInNative) {
      if (!nativeFile || !nativeTitle) {
        throw new Error(
          `Missing native test for shared mapping: ${file} › ${helper} › ${helperTitle}`,
        );
      }
      if (
        status === "dedicated-shared-partial" &&
        (typeof remaining !== "string" || !remaining.trim())
      ) {
        throw new Error(
          `Missing residual assertion for shared mapping: ${file} › ${helper} › ${helperTitle}`,
        );
      }
      use[0].mappedTitles ??= [];
      use[0].mappedTitles.push(helperTitle);
    } else if (
      !["browser-only", "unported-behavior", "upstream-inapplicable"].includes(status) ||
      !mapping.reason
    ) {
      throw new Error(
        `Missing scope or reason for shared gap: ${file} › ${helper} › ${helperTitle}`,
      );
    }
    const parameterRows = mapping.parameterRows ?? template[0].parameterRows;
    if (
      nativeTitleVariants &&
      (!runsInNative ||
        !nativeTitleVariants.length ||
        new Set(nativeTitleVariants).size !== nativeTitleVariants.length ||
        (parameterRows !== null && nativeTitleVariants.length > parameterRows))
    ) {
      throw new Error(`Invalid native variants for shared mapping: ${file} › ${helperTitle}`);
    }
    return {
      file,
      line: use[0].line,
      title: [...use[0].suites, mapping.registeredTitle ?? helperTitle].join(" › "),
      family: file.split("/")[1],
      helper: definition.file,
      helperLine: template[0].line,
      parameterRows,
      status,
      ...(runsInNative ? { nativeFile, nativeTitle } : { reason: mapping.reason }),
      ...(status === "upstream-inapplicable" && { upstreamRegistration: "skipped" }),
      ...(nativeTitleVariants && {
        nativeTitleVariants,
        exactNativeTitles: true,
        nativeParameterRows: nativeTitleVariants.length,
      }),
      ...(remaining === undefined ? {} : { remaining }),
      ...(platformEvidence && { platformEvidence }),
    };
  });
}

function classifyBehaviorDispositions(rows) {
  const seen = new Set();
  const errors = [];
  for (const { file, title, status, reason } of behaviorGaps) {
    const matches = rows.filter((row) => row.file === file && row.title === title && !row.helper);
    if (
      matches.length !== 1 ||
      !["browser-only", "unported-behavior"].includes(status) ||
      !reason
    ) {
      errors.push(`Invalid behavior gap: ${file} › ${title}`);
      continue;
    }
    const [row] = matches;
    if (seen.has(row) || !["browser-only", "unported-behavior"].includes(row.status)) {
      errors.push(`Conflicting behavior gap: ${file} › ${title}`);
      continue;
    }
    seen.add(row);
    row.status = status;
    row.reason = reason;
  }
  for (const { file, title, line, remaining, platformEvidence } of behaviorResiduals) {
    const matches = rows.filter(
      (row) =>
        row.file === file &&
        row.title === title &&
        !row.helper &&
        (line === undefined || row.line === line),
    );
    if (
      matches.length !== 1 ||
      !["generated-behavior", "dedicated"].includes(matches[0].status) ||
      typeof remaining !== "string" ||
      !remaining.trim()
    ) {
      errors.push(`Invalid residual behavior: ${file} › ${title}`);
      continue;
    }
    const [row] = matches;
    row.status = row.status === "dedicated" ? "dedicated-partial" : "generated-partial";
    row.remaining = remaining;
    if (platformEvidence) row.platformEvidence = platformEvidence;
  }
  if (errors.length) throw new Error(errors.join("\n"));
}

const completedStatus = {
  "dedicated-partial": "dedicated",
  "generated-partial": "generated-behavior",
  "dedicated-shared-partial": "dedicated-shared",
};

// A later installed replay supersedes a row's residual, which may come from an earlier recording.
function completeInstalledPartials(rows, completions) {
  for (const { file, line, title, platformEvidence } of completions) {
    const matches = rows.filter(
      (row) =>
        row.file === file &&
        row.line === line &&
        (title === undefined || row.title === title) &&
        row.remaining !== undefined,
    );
    if (matches.length !== 1 || !completedStatus[matches[0].status]) {
      throw new Error(`Expected one partial row for ${file}:${line}`);
    }
    const [row] = matches;
    row.status = completedStatus[row.status];
    delete row.remaining;
    row.platformEvidence = platformEvidence;
  }
}

function inventory() {
  const files = [
    ...testFiles(join(upstreamReact, "src")),
    ...testFiles(join(upstreamReact, "test")),
  ];
  const helperRegistrations = [];
  const unresolvedTitles = [];
  const rows = files.flatMap((filename) => {
    const source = readSource(filename);
    const path = upstreamPath(filename);
    for (const call of findAll(source, ts.isCallExpression)) {
      const name = callName(call.expression);
      if (sharedHelpers.includes(name)) {
        helperRegistrations.push({
          name,
          file: path,
          line: lineOf(call, source),
          suites: suiteNames(call),
        });
      }
      if (
        /^(?:it|test)(?:\.|$)/.test(name ?? "") &&
        call.arguments.length >= 2 &&
        !isTest(call) &&
        (ts.isArrowFunction(call.arguments[1]) || ts.isFunctionExpression(call.arguments[1]))
      ) {
        unresolvedTitles.push({
          file: path,
          line: lineOf(call, source),
          titleExpression: call.arguments[0].getText(source),
          suites: suiteNames(call),
        });
      }
    }
    return [...behaviorRows(path, source), ...apiRows(path, source)];
  });
  classifyBehaviorDispositions(rows);
  for (const { file, line, platformEvidence } of [
    ...installedMenuRows,
    ...installedComboboxRows,
    ...installedNumberOtpRows,
  ]) {
    const matches = rows.filter((row) => row.file === file && row.line === line);
    if (matches.length !== 1 || !["generated-behavior", "dedicated"].includes(matches[0].status)) {
      throw new Error(`Expected one completed row for ${file}:${line}`);
    }
    matches[0].platformEvidence = platformEvidence;
  }
  const definitions = helperDefinitions();
  rows.push(...mappedSharedCases(definitions, helperRegistrations));
  rows.push(...temporalRows());
  completeInstalledPartials(rows, [
    ...installedDialogCompletionRows,
    ...installedDrawerKeyboardGeometryRows,
    ...installedDialogToastRows,
    ...installedScrollAreaTabRows,
    ...installedMenuSharedRows,
    ...installedChoiceRows,
    ...installedNumberOtpPartialRows,
  ]);
  for (const { file, title, nativeFile, nativeTitle, remaining } of familyCases) {
    const matches = rows.filter((row) => row.file === file && row.title === title);
    const nativeSource = readSource(join(__dirname, "../native", nativeFile));
    if (
      matches.length !== 1 ||
      !findAll(nativeSource, isTest).some((node) => testName(node) === nativeTitle)
    ) {
      throw new Error(
        `Invalid family conformance mapping: ${file} › ${title} → ${nativeFile} › ${nativeTitle}`,
      );
    }
    const [row] = matches;
    row.familyFixture = {
      file: nativeFile,
      title: nativeTitle,
      ...(remaining ? { remaining } : {}),
    };
    if (!remaining && row.status === "unported-behavior") row.status = "covered-by-family";
  }
  const upstreamCommit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  attachDeviceEvidence(rows, upstreamCommit);
  for (const [nativeFile, titles] of Object.entries(nativeContracts)) {
    if (!titles || typeof titles !== "object" || Array.isArray(titles)) {
      throw new Error(`Expected a native test title-to-row-count map in ${nativeFile}`);
    }
    for (const [nativeTitle, parameterRows] of Object.entries(titles)) {
      if (!nativeTitle.trim() || !Number.isSafeInteger(parameterRows) || parameterRows < 1) {
        throw new Error(`Invalid native test title or row count in ${nativeFile} › ${nativeTitle}`);
      }
      rows.push({
        status: "native-contract",
        family: nativeFile.split(".native.test.")[0],
        parameterRows,
        nativeTitle,
        nativeFile,
      });
    }
  }
  return {
    upstreamCommit,
    files: files.length,
    byStatus: countBy(rows, "status"),
    rendererPartialPublicDeviceEvidence: countBy(
      rows
        .filter((row) => row.status === "dedicated-partial" && row.deviceFixture)
        .map(({ deviceFixture, parameterRows }) => ({
          status: deviceFixture.status,
          parameterRows,
        })),
      "status",
    ),
    unportedPublicDeviceEvidence: countBy(
      rows.filter(isUnportedPublic).map(({ deviceFixture, parameterRows }) => ({
        status: deviceFixture.status,
        parameterRows,
      })),
      "status",
    ),
    unportedBehaviorByScope: countBy(
      rows
        .filter((row) => row.status === "unported-behavior")
        .map((row) => ({
          scope: row.coverageScope ?? "public",
          parameterRows: row.parameterRows,
        })),
      "scope",
    ),
    unportedBehaviorDependencies: countBy(
      rows.flatMap((row) =>
        row.status === "unported-behavior"
          ? (row.dependencies?.length ? row.dependencies : [{ kind: "native fixture review" }]).map(
              ({ kind }) => ({ kind, parameterRows: row.parameterRows }),
            )
          : [],
      ),
      "kind",
    ),
    byFamily: Object.fromEntries(
      [...new Set([...families, ...rows.filter((row) => row.publicEntry).map((row) => row.family)])]
        .sort((left, right) => left.localeCompare(right))
        .map((family) => [
          family,
          countBy(
            rows.filter((row) => row.family === family),
            "status",
          ),
        ]),
    ),
    remainingSharedSuites: {
      definitions: Object.fromEntries(definitions),
      registrations: helperRegistrations,
    },
    unresolvedTitles,
    cases: rows,
  };
}

function titlePattern(title) {
  const parts = title.split(/(\$[\w]+(?:\.[\w]+)*|%[sdifjoOp#%])/g);
  const source = parts
    .map((part, index) => {
      if (index % 2 === 0) return RegExp.escape(part);
      return part === "%s" ? "(?:(?! › ).)*" : "(?:(?! › ).)+";
    })
    .join("");
  return new RegExp(`^${source}$`);
}

function attachNativeResults(report, results) {
  const byFile = new Map(results.testResults.map((suite) => [basename(suite.name), suite]));
  const matchedTests = new Set();
  let duplicateMappings = 0;
  for (const row of report.cases) {
    if (!row.nativeFile) continue;
    const suite = byFile.get(row.nativeFile);
    const variants = row.nativeTitleVariants ?? [row.nativeTitle];
    const patterns = row.exactNativeTitles ? [] : variants.map(titlePattern);
    const filesByTitle = row.nativeFilesByTitle ?? {};
    if (
      Object.keys(filesByTitle).some((name) => !row.exactNativeTitles || !variants.includes(name))
    ) {
      throw new Error(`Invalid suite override for ${row.file} › ${row.title}`);
    }
    const files = new Set([row.nativeFile, ...Object.values(filesByTitle)]);
    const titles = [...files].flatMap((file) =>
      (byFile.get(file)?.assertionResults ?? []).filter((test) => {
        const name = [...test.ancestorTitles, test.title].join(" › ");
        return row.exactNativeTitles
          ? variants.includes(name) && (filesByTitle[name] ?? row.nativeFile) === file
          : patterns.some((pattern) => pattern.test(name));
      }),
    );
    for (const test of titles) {
      if (matchedTests.has(test)) duplicateMappings++;
      matchedTests.add(test);
    }
    row.nativeResults = titles.map(({ fullName, status, failureMessages }) => ({
      fullName,
      status,
      ...(status === "failed" ? { error: failureMessages[0]?.split("\n")[0] } : {}),
    }));
    const missingVariants = row.exactNativeTitles
      ? variants.filter(
          (title) =>
            !titles.some((test) => [...test.ancestorTitles, test.title].join(" › ") === title),
        )
      : [];
    const expectedRows = row.nativeParameterRows ?? row.parameterRows;
    if (
      !titles.length ||
      missingVariants.length ||
      (expectedRows !== null && titles.length !== expectedRows)
    ) {
      row.runMismatch = {
        expected: expectedRows,
        observed: titles.length,
        ...(missingVariants.length ? { missingVariants } : {}),
        ...(suite?.message && titles.length === 0
          ? { loadError: suite.message.split("\n").slice(0, 8).join("\n") }
          : {}),
      };
    }
  }
  report.jest = {
    passed: results.numPassedTests,
    failed: results.numFailedTests,
    pending: results.numPendingTests + (results.numTodoTests ?? 0),
    mappedRuns: report.cases
      .filter(
        (row) => row.status !== "native-contract" && row.coverageScope !== "test-infrastructure",
      )
      .reduce((sum, row) => sum + (row.nativeResults?.length ?? 0), 0),
    nativeContractRuns: report.cases
      .filter((row) => row.status === "native-contract")
      .reduce((sum, row) => sum + (row.nativeResults?.length ?? 0), 0),
    testInfrastructureRuns: report.cases
      .filter((row) => row.coverageScope === "test-infrastructure")
      .reduce((sum, row) => sum + (row.nativeResults?.length ?? 0), 0),
    mappingMismatches: report.cases.filter((row) => row.runMismatch).length,
    duplicateMappings,
    unmatchedTests: results.testResults.flatMap((suite) =>
      suite.assertionResults
        .filter((test) => !matchedTests.has(test))
        .map((test) => ({
          file: basename(suite.name),
          title: test.fullName,
        })),
    ),
  };
  return report;
}

function checkResults(results) {
  const report = attachNativeResults(inventory(), results);
  const {
    passed,
    failed,
    pending,
    mappedRuns,
    nativeContractRuns,
    testInfrastructureRuns,
    mappingMismatches,
    duplicateMappings,
    unmatchedTests,
  } = report.jest;
  console.log(
    `Native conformance mapped ${mappedRuns} upstream product runs, ${nativeContractRuns} native-only runs, ` +
      `and ${testInfrastructureRuns} test infrastructure runs ` +
      `(${passed} passed, ${failed} failed, ${pending} pending).`,
  );
  if (
    mappingMismatches ||
    pending ||
    duplicateMappings ||
    unmatchedTests.length ||
    mappedRuns + nativeContractRuns + testInfrastructureRuns !== passed + failed + pending
  ) {
    const files = new Set(
      report.cases.filter((row) => row.runMismatch).map((row) => row.nativeFile),
    );
    for (const test of unmatchedTests) files.add(test.file);
    const examples = unmatchedTests.slice(0, 5).map((test) => `${test.file} › ${test.title}`);
    throw new Error(
      `Invalid native conformance results: ${mappingMismatches} claimed declarations with missing or extra runs, ` +
        `${pending} pending cases, ${duplicateMappings} duplicate mappings, and ` +
        `${unmatchedTests.length} unmapped cases. Affected files: ${[...files].join(", ")}` +
        (examples.length ? `\nUnmapped tests:\n${examples.join("\n")}` : ""),
    );
  }
}

module.exports = {
  browserClassMembershipCoverage,
  attachNativeResults,
  checkResults,
  classMembershipCoverage,
  fabricApiCoverage,
  inventory,
  titlePattern,
};
