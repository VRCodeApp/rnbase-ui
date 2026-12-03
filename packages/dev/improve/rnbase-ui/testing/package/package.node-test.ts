import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript-js";
import { build, createServer } from "vite-plus";
import { stageNativeUtilitySpecs, verifyUtilitySpecResolution } from "#native-utility-specs";
import { command, isOptionalAdapter, packArtifacts, prepareConsumer } from "#packed-consumer";
import {
  adaptPlatformTypes,
  localizeDomImports,
  verifyHostRenderer,
  verifyWebImports,
} from "@-/dev.improve.rnbase-ui.build/_testing";
import { verifyUpstreamTypes } from "#verify-upstream-types";

const require = createRequire(import.meta.url);
const tooling = fileURLToPath(new URL(".", import.meta.url));
const workspace = fileURLToPath(new URL("../../../../../../", import.meta.url));

await test("reuses the native Drawer host type import in declaration emission", () => {
  const dist = join(tooling, "dist");
  const host = "../../rn-host.native.js";
  const run = (imports: string) => {
    const source = ts.createSourceFile(
      join(dist, "drawer/content/DrawerContent.native.tsx"),
      `${imports}
        export type DrawerRef = React.RefAttributes<HTMLDivElement>;
        export type DrawerInstance = HTMLDivElement;`,
      ts.ScriptTarget.ESNext,
      true,
    );
    const result = ts.transform(source, [
      (context) => (file) => adaptPlatformTypes(context, file, dist, true),
    ]);
    try {
      return ts.createPrinter().printFile(result.transformed[0]);
    } finally {
      result.dispose();
    }
  };

  const direct = run(`import type { NativeHostRef, NativeHostRenderProps } from "${host}";`);
  assert.equal(direct.split(host).length - 1, 1);
  assert.match(direct, /React\.RefAttributes<NativeHostRef<"div">>/);

  const aliased = run(`
    import type { NativeHostRef } from "./another-module.js";
    import type { NativeHostRef as DrawerHost } from "../.././rn-host.native.js";
  `);
  assert.doesNotMatch(aliased, /from "\.\.\/\.\.\/rn-host\.native\.js"/);
  assert.match(aliased, /React\.RefAttributes<DrawerHost<"div">>/);
  assert.match(aliased, /DrawerInstance = DrawerHost<"div">/);

  const conflict = run('import type { NativeHostRef } from "./another-module.js";');
  assert.equal(conflict.split(host).length - 1, 1);
  assert.match(conflict, /import type \{ NativeHostRef as NativeHostRef_1 \}/);
  assert.match(conflict, /React\.RefAttributes<NativeHostRef_1<"div">>/);
  assert.match(conflict, /DrawerInstance = NativeHostRef_1<"div">/);
});

await test("only relocates Floating UI module references in vendored files", () => {
  const source = [
    `import { arrow } from '@floating-ui/dom';`,
    `export { shift } from "@floating-ui/dom";`,
    `type Platform = import('@floating-ui/dom').Platform;`,
    `factory(exports, require("@floating-ui/dom"));`,
    `define(['exports', '@floating-ui/dom'], factory);`,
    `const example = '@floating-ui/dom';`,
    `const list = ['exports', '@floating-ui/dom'];`,
    `log('@floating-ui/dom'); // '@floating-ui/dom'`,
  ].join("\r\n");
  const expected = [
    `import { arrow } from './dom.js';`,
    `export { shift } from "./dom.js";`,
    `type Platform = import('./dom.js').Platform;`,
    `factory(exports, require("./dom.js"));`,
    `define(['exports', './dom.js'], factory);`,
    ...source.split("\r\n").slice(5),
  ].join("\r\n");
  assert.equal(localizeDomImports("fixture.ts", source, ".js"), expected);
});

await test("requires the host renderer transformations as executable syntax", () => {
  const upstream = readFileSync(
    join(
      workspace,
      "repos/com/github/mui/base-ui/packages/react/src/internals/useRenderElement.tsx",
    ),
    "utf8",
  );
  const decoys = `\n// React.createElement(host(Tag), props)\nconst decoy = '<RNHost_button type="button" from "../@base-ui-utils/useMergedRefs"';`;
  assert.throws(
    () => verifyHostRenderer(upstream + decoys),
    /did not generate the expected renderer code/,
  );

  const generated = `
    import { useMergedRefs } from '../@base-ui-utils/useMergedRefs';
    function renderTag(Tag: string, props: object) {
      if (Tag === 'button') {
        return <RNHost_button type = 'button' {...props} />;
      }
      return React /* fallback */ .createElement(
        host( Tag ),
        props,
      );
    }
  `;
  assert.doesNotThrow(() => verifyHostRenderer(generated));
  assert.throws(
    () => verifyHostRenderer(generated.replace("host( Tag )", "Tag") + decoys),
    /dynamic host tag return/,
  );
  assert.throws(
    () => verifyHostRenderer(generated.replace("<RNHost_button", "<button") + decoys),
    /native host button return/,
  );
  assert.throws(
    () => verifyHostRenderer(generated.replace("../@base-ui-utils", "@base-ui/utils") + decoys),
    /local useMergedRefs import/,
  );
});

await test("rejects broken or native imports in every generated web module", () => {
  const scratch = mkdtempSync(join(tmpdir(), "rnbase-ui-web-imports-"));
  const web = join(scratch, "web");
  mkdirSync(web);
  try {
    const module = join(web, "unused.js");
    writeFileSync(join(web, "shared.js"), "");
    writeFileSync(join(scratch, "outside.js"), "");
    writeFileSync(module, 'import "./shared.js";\nexport const example = "./component.native.js";');
    verifyWebImports(web);

    writeFileSync(module, 'export * from "./missing.js";');
    assert.throws(
      () => verifyWebImports(web),
      /unused\.js has an unresolved import: \.\/missing\.js/,
    );
    writeFileSync(module, "const component = import(`./component.native.js`);");
    assert.throws(
      () => verifyWebImports(web),
      /unused\.js imports native code: \.\/component\.native\.js/,
    );
    writeFileSync(module, 'import "../outside.js";');
    assert.throws(
      () => verifyWebImports(web),
      /unused\.js imports outside the web tree: \.\.\/outside\.js/,
    );
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
});

await test("the packed artifact supports Node, Vite, and React Native consumers", async () => {
  const scratch = mkdtempSync(join(tmpdir(), "rnbase-ui-consumer-"));
  try {
    const archive = packArtifacts(scratch);
    const tarball = join(scratch, archive.react);
    const files = command("tar", ["-tzf", archive.react], scratch);
    const utilsTarball = join(scratch, archive.utils);
    const utilsFiles = command("tar", ["-tzf", archive.utils], scratch);
    assert.match(files, /package\/LICENSE\n/);
    assert.match(files, /package\/dist\/rn-host\.native\.tsx\n/);
    assert.match(files, /package\/dist\/native\/index\.js\n/);
    assert.match(files, /package\/dist\/web\/index\.js\n/);
    assert.match(files, /package\/dist\/web-cjs\/index\.cjs\n/);
    assert.match(files, /package\/dist\/web-node\/index\.js\n/);
    assert.match(files, /package\/dist\/web\/@react-native-web\/createElement\.js\n/);
    assert.match(files, /package\/dist\/web\/@react-native-web\/THIRD-PARTY-NOTICES\.txt\n/);
    assert.match(files, /package\/dist\/web\/@floating-ui\/THIRD-PARTY-NOTICES\.txt\n/);
    assert.match(files, /package\/dist\/web-cjs\/@floating-ui\/THIRD-PARTY-NOTICES\.txt\n/);
    assert.doesNotMatch(files, /(?:node_modules\/|\.(?:spec|test)\.[jt]sx?|\.build-|@overrides\/)/);
    assert.doesNotMatch(files, /package\/dist\/(?:native|web[^/]*|types\/[^/]+)\/@base-ui-utils\//);
    assert.match(utilsFiles, /package\/LICENSE\n/);
    assert.match(utilsFiles, /package\/dist\/native\/store\/StoreInspector\.native\.js\n/);
    assert.doesNotMatch(
      utilsFiles,
      /(?:package\/android\/|node_modules\/|\.(?:spec|test)\.[jt]sx?|rn-host)/,
    );

    const webRuntime = prepareConsumer(scratch, archive, "web-runtime");
    const web = prepareConsumer(scratch, archive, "web");
    const native = prepareConsumer(scratch, archive, "native");
    const nativeAdapters = prepareConsumer(scratch, archive, "native-adapters");
    verifyWebImports(join(web, "node_modules/@rnbase-ui/react/dist/web"));
    writeFileSync(
      join(web, "node.mjs"),
      `
      import assert from 'node:assert/strict';
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { Button as RootButton } from '@rnbase-ui/react';
      import { Button } from '@rnbase-ui/react/button';
      import { Dialog } from '@rnbase-ui/react/dialog';
      import { mergeProps } from '@rnbase-ui/react/merge-props';
      import { Store } from '@rnbase-ui/utils/store';
      assert.equal(Button, RootButton);
      assert.ok(Dialog.createHandle().store instanceof Store);
      const markup = renderToStaticMarkup(React.createElement(Button, { className: 'ready' }, 'Button'));
      assert.match(markup, /^<button\\b[^>]*type="button"/);
      assert.match(markup, /class="ready"/);
      assert.match(markup, />Button<\\/button>$/);
      assert.deepEqual(
        mergeProps({ style: { padding: 2, color: 'red' } }, { style: { padding: 8 } }).style,
        { padding: 8, color: 'red' },
      );
      const nativeStyle = [{ opacity: 0.5 }, [false, { padding: 8 }]];
      const merged = mergeProps({ style: { padding: 2, color: 'red' } }, { style: nativeStyle });
      assert.deepEqual(merged.style, [{ padding: 2, color: 'red' }, nativeStyle]);
      const styled = renderToStaticMarkup(React.createElement(Button, merged, 'Button'));
      assert.match(styled, /opacity:0.5/);
      assert.match(styled, /padding-top:8px/);
    `,
    );
    copyFileSync(join(web, "node.mjs"), join(webRuntime, "node.mjs"));
    command(process.execPath, ["node.mjs"], webRuntime);
    command(process.execPath, ["--conditions=browser", "node.mjs"], webRuntime);
    writeFileSync(
      join(web, "node.cjs"),
      `
      const assert = require('node:assert/strict');
      const { dirname } = require('node:path');
      const { createElement } = require('react');
      const { renderToStaticMarkup } = require('react-dom/server');
      const root = require('@rnbase-ui/react');
      const { Button } = require('@rnbase-ui/react/button');
      const { CSPProvider } = require('@rnbase-ui/react/csp-provider');
      const { DirectionProvider } = require('@rnbase-ui/react/direction-provider');
      const { Tabs } = require('@rnbase-ui/react/tabs');
      const { Slider } = require('@rnbase-ui/react/slider');
      const browser = process.argv.includes('--browser');

      async function check() {
        assert.match(require.resolve('@rnbase-ui/react'), /dist\\/web-cjs\\/index\\.cjs$/);
        assert.equal(require(dirname(require.resolve('@rnbase-ui/react/package.json'))), root);
        assert.equal(root.Button, Button);
        assert.match(renderToStaticMarkup(createElement(Button, {}, 'Ready')), /Ready<\\/button>/);

        if (!browser) {
          for (const pkg of ['@rnbase-ui/react', '@rnbase-ui/utils']) {
            for (const [subpath, entry] of Object.entries(require(pkg + '/package.json').exports)) {
              if (!entry || typeof entry === 'string') continue;
              const specifier = pkg + subpath.slice(1);
              const cjs = require(specifier);
              const esm = await import(specifier);
              assert.deepEqual(Object.keys(esm).sort(), Object.keys(cjs).sort(), specifier);
              for (const name of Object.keys(esm)) assert.equal(esm[name], cjs[name], specifier + ':' + name);
            }
          }
          const { Store } = require('@rnbase-ui/utils/store');
          const { Dialog } = await import('@rnbase-ui/react/dialog');
          assert.ok(Dialog.createHandle().store instanceof Store);
          for (const specifier of ['@rnbase-ui/utils', '@rnbase-ui/utils/store/Store', '@rnbase-ui/utils/useId.test', '@rnbase-ui/rn']) {
            assert.throws(() => require(specifier), { code: specifier.endsWith('/rn') ? 'MODULE_NOT_FOUND' : 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
          }
          const { useDirection } = await import('@rnbase-ui/react/internals/direction-context');
          function ReadDirection() {
            return useDirection();
          }
          const direction = renderToStaticMarkup(createElement(DirectionProvider, { direction: 'rtl' }, createElement(ReadDirection)));
          assert.equal(direction, 'rtl');
        }

        const tabs = browser ? Tabs : (await import('@rnbase-ui/react/tabs')).Tabs;
        const markup = renderToStaticMarkup(createElement(CSPProvider, { nonce: 'packed-nonce' },
          createElement(Tabs.Root, { value: 'one' },
            createElement(tabs.List, {},
              createElement(Tabs.Tab, { value: 'one' }, 'One'),
              createElement(tabs.Indicator, { renderBeforeHydration: true }),
            ),
          ),
          createElement(Slider.Root, { defaultValue: 40, thumbAlignment: 'edge' },
            createElement(Slider.Control, {}, createElement(Slider.Thumb)),
          ),
        ));
        const scripts = [...markup.matchAll(/<script nonce="packed-nonce"[^>]*>(.*?)<\\/script>/gs)];
        assert.equal(scripts.length, 2);
        for (const [, script] of scripts) assert.equal(script.length > 0, !browser);
      }
      check().catch(error => { console.error(error); process.exitCode = 1; });
    `,
    );
    command(process.execPath, ["--no-experimental-require-module", "node.cjs"], web);
    command(
      process.execPath,
      ["--no-experimental-require-module", "--conditions=browser", "node.cjs", "--browser"],
      web,
    );
    command(
      process.execPath,
      [
        "--conditions=react-native",
        "--input-type=module",
        "-e",
        "if (!import.meta.resolve('@rnbase-ui/react/button').endsWith('/dist/native/@exports/button/index.js')) process.exit(1)",
      ],
      native,
    );
    writeFileSync(
      join(web, "app.tsx"),
      `
      import { Button as RootButton } from '@rnbase-ui/react';
      import { Button } from '@rnbase-ui/react/button';
      import { createRef } from 'react';
      const state: Button.State = { disabled: false };
      const ref = createRef<HTMLElement>();
      const props: Button.Props = { style: [{ padding: 4 }], testID: 'action', accessibilityLabel: 'Ready' };
      const css: Button.Props = { style: { display: 'grid' } };
      export const app = <RootButton ref={ref} disabled={state.disabled} {...props}><Button {...css}>Ready</Button></RootButton>;
    `,
    );
    writeFileSync(
      join(native, "app.tsx"),
      `
      import { Button as RootButton, useRender } from '@rnbase-ui/react';
      import { Button } from '@rnbase-ui/react/button';
      import { Input } from '@rnbase-ui/react/input';
      import { mergeProps } from '@rnbase-ui/react/merge-props';
      import { createRef, type ElementRef } from 'react';
      import { Pressable, TextInput, View } from 'react-native';
      const ref = createRef<ElementRef<typeof View>>();
      const inputRef = createRef<ElementRef<typeof TextInput>>();
      const state: Button.State = { disabled: false };
      const props = {
        ref, testID: 'action', accessible: true, accessibilityLabel: 'Save',
        onPress: (event) => { event.nativeEvent.pageX.toFixed(); },
        style: [{ padding: 4 }, state.disabled && { opacity: 0.5 }],
      } satisfies Button.Props;
      const merged = mergeProps<'button'>(props, { style: [{ padding: 8 }] });
      function CustomInput() {
        return useRender({
          defaultTagName: 'input',
          ref: inputRef,
          state: { disabled: false },
          render: (props, state) => <TextInput {...props} editable={!state.disabled} />,
        });
      }
      export const app = <>
        <RootButton ref={ref} render={(props, state) => <Pressable {...props} disabled={state.disabled} />} />
        <Button {...merged} {...props} onKeyDown={(event) => event.nativeEvent.key.toLowerCase()}>Save</Button>
        <Input ref={inputRef} onChange={(event) => event.nativeEvent.text.toLowerCase()} testID="input" />
        <CustomInput />
      </>;
    `,
    );
    writeFileSync(
      join(web, "commonjs.cts"),
      `
      import root = require('@rnbase-ui/react');
      import button = require('@rnbase-ui/react/button');
      import tabs = require('@rnbase-ui/react/tabs');
      import queue = require('@rnbase-ui/react/internals/RequestQueue');
      import { createElement, createRef } from 'react';

      const props: button.Button.Props = { ref: createRef<HTMLButtonElement>(), style: { display: 'grid' } };
      const rootProps: root.Button.Props = props;
      const tabProps: tabs.Tabs.Root.Props = { defaultValue: 'first' };
      // @ts-expect-error A DOM ref must retain its element type in the require branch.
      const badProps: root.Button.Props = { ref: createRef<number>() };
      type EsmQueue = typeof import('@rnbase-ui/react/internals/RequestQueue', { with: { 'resolution-mode': 'import' } });
      const sameQueue: InstanceType<EsmQueue['RequestQueue']> = new queue.RequestQueue({ fetchFn: async () => {} });
      export const app = createElement(tabs.Tabs.Root, tabProps, createElement(root.Button, rootProps));
      export { badProps, sameQueue };
    `,
    );
    copyFileSync(
      new URL("../native-conformance/public-types.tsx", import.meta.url),
      join(native, "public-types.tsx"),
    );
    const utilities = publicNativeEntries(web, "utils");
    const utilityTypeImports = utilities
      .map(
        ({ specifier }, index) =>
          `export type Utility${index} = typeof import(${JSON.stringify(specifier)});`,
      )
      .join("\n");
    writeFileSync(join(web, "utils.mts"), utilityTypeImports);
    writeFileSync(join(web, "utils.cts"), utilityTypeImports);
    for (const [consumer, module, fixtures, flags] of [
      [
        web,
        "commonjs",
        ["app.tsx", "utils.cts"],
        ["--target", "es2022", "--moduleResolution", "node10"],
      ],
      [web, "node16", ["commonjs.cts", "utils.cts"], []],
      [web, "nodenext", ["app.tsx", "commonjs.cts", "utils.mts", "utils.cts"], []],
      [
        web,
        "preserve",
        ["app.tsx", "utils.mts"],
        ["--target", "es2022", "--moduleResolution", "bundler"],
      ],
    ] as const) {
      command(
        process.execPath,
        [
          require.resolve("typescript-js/bin/tsc"),
          "--noEmit",
          "--strict",
          "--module",
          module,
          "--jsx",
          "react-jsx",
          ...flags,
          ...fixtures,
        ],
        consumer,
      );
    }
    verifyNativeDeclarations(native);
    verifyNativeDeclarations(nativeAdapters, true);
    verifyUpstreamTypes(scratch, { react: tarball, utils: utilsTarball }, web);
    await verifyViteSsr(web);
    await build({
      configFile: false,
      root: web,
      logLevel: "error",
      build: { write: false, rollupOptions: { input: join(web, "app.tsx") } },
    });
    for (const packageTarball of [tarball, utilsTarball]) {
      console.log(command("pnpm", ["exec", "publint", "--strict", packageTarball], tooling).trim());
      console.log(
        command(
          "pnpm",
          [
            "exec",
            "attw",
            packageTarball,
            "--exclude-entrypoints",
            "package.json",
            "--format",
            "table-flipped",
          ],
          tooling,
        ).trim(),
      );
    }
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
});

async function verifyViteSsr(consumer: string) {
  writeFileSync(
    join(consumer, "vite-ssr.mjs"),
    `
    import { createElement, Fragment } from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { Button as RootButton, Input as RootInput } from '@rnbase-ui/react';
    import { Button } from '@rnbase-ui/react/button';
    import { Input } from '@rnbase-ui/react/input';

    export { Button, Input, RootButton, RootInput };
    export const markup = renderToStaticMarkup(createElement(Fragment, null,
      createElement(RootButton, { accessibilityLabel: 'Continue' }, 'Next'),
      createElement(Input, { testID: 'name', defaultValue: 'Ada' }),
    ));
  `,
  );
  const requirePacked = createRequire(join(consumer, "package.json"));
  const commonJsButton = requirePacked("@rnbase-ui/react/button").Button;
  const commonJsInput = requirePacked("@rnbase-ui/react/input").Input;
  for (const externalized of [true, false]) {
    const server = await createServer({
      configFile: false,
      root: consumer,
      logLevel: "error",
      server: { middlewareMode: true, ws: false },
      ssr: externalized ? undefined : { noExternal: ["@rnbase-ui/react"] },
    });
    try {
      const { Button, Input, RootButton, RootInput, markup } =
        await server.ssrLoadModule("/vite-ssr.mjs");
      assert.equal(Button, RootButton);
      assert.equal(Input, RootInput);
      assert.equal(Button === commonJsButton, externalized);
      assert.equal(Input === commonJsInput, externalized);
      assert.match(markup, /<button[^>]+aria-label="Continue"[^>]*>Next<\/button>/);
      assert.match(markup, /<input[^>]+data-testid="name"[^>]*value="Ada"/);
    } finally {
      await server.close();
    }
  }
}

function publicNativeEntries(consumer: string, pkg: "react" | "utils", adapters = false) {
  const installed = realpathSync(join(consumer, "node_modules/@rnbase-ui", pkg));
  const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")) as {
    exports: Record<string, string | null | { "react-native": { types: string } }>;
  };
  return Object.entries(manifest.exports).flatMap(([subpath, entry]) =>
    !entry || typeof entry === "string" || isOptionalAdapter(subpath) !== adapters
      ? []
      : [
          {
            specifier: `@rnbase-ui/${pkg}${subpath.slice(1)}`,
            types: join(installed, entry["react-native"].types),
          },
        ],
  );
}

function verifyNativeDeclarations(consumer: string, adapters = false) {
  const installed = ["react", "utils"].map((pkg) =>
    realpathSync(join(consumer, "node_modules/@rnbase-ui", pkg)),
  );
  const utilitySpecs = adapters ? [] : stageNativeUtilitySpecs(consumer);
  const entries = [
    ...publicNativeEntries(consumer, "react", adapters),
    ...publicNativeEntries(consumer, "utils", adapters),
  ];
  const baseline = join(consumer, "native-baseline.ts");
  const exports = join(consumer, "native-exports.ts");
  writeFileSync(baseline, 'export type { ViewProps, TextInputProps } from "react-native";\n');
  writeFileSync(
    exports,
    entries
      .map(
        ({ specifier }, index) =>
          `export type Entry${index} = typeof import(${JSON.stringify(specifier)});`,
      )
      .join("\n"),
  );

  for (const [module, moduleResolution] of [
    [ts.ModuleKind.NodeNext, ts.ModuleResolutionKind.NodeNext],
    [ts.ModuleKind.Preserve, ts.ModuleResolutionKind.Bundler],
  ] as const) {
    const options: ts.CompilerOptions = {
      module,
      moduleResolution,
      target: ts.ScriptTarget.ES2023,
      lib: ["lib.es2023.d.ts"],
      types: ["react"],
      customConditions: ["react-native"],
      jsx: ts.JsxEmit.ReactJSX,
      noEmit: true,
      strict: true,
      skipLibCheck: false,
    };
    const host = ts.createCompilerHost(options);
    host.getCurrentDirectory = () => consumer;
    const baselineDiagnostics = ts.getPreEmitDiagnostics(
      ts.createProgram([baseline], options, host),
    );
    // React Native 0.88's generated declarations can fail with skipLibCheck disabled. The
    // independent baseline must reproduce each such diagnostic with the exact same identity.
    for (const diagnostic of baselineDiagnostics) {
      assert.match(
        diagnostic.file?.fileName ?? "",
        /\/node_modules\/react-native\/types_generated\//,
      );
    }
    const packedProgram = ts.createProgram(
      adapters
        ? [exports, baseline]
        : [exports, join(consumer, "app.tsx"), join(consumer, "public-types.tsx"), ...utilitySpecs],
      options,
      host,
    );
    const diagnosticIdentities = (diagnostics: readonly ts.Diagnostic[]) =>
      diagnostics
        .map((diagnostic) =>
          ts.formatDiagnostics([diagnostic], {
            getCanonicalFileName: (file) => file,
            getCurrentDirectory: () => consumer,
            getNewLine: () => "\n",
          }),
        )
        .sort();
    assert.deepEqual(
      diagnosticIdentities(ts.getPreEmitDiagnostics(packedProgram)),
      diagnosticIdentities(baselineDiagnostics),
      `Strict native declaration diagnostics (${ts.ModuleResolutionKind[moduleResolution]})`,
    );
    for (const { specifier, types } of entries) {
      assert.ok(
        packedProgram.getSourceFile(types),
        `${specifier} selected its native declarations`,
      );
    }
    verifyUtilitySpecResolution(packedProgram, utilitySpecs, entries);
    for (const { fileName } of packedProgram.getSourceFiles()) {
      assert.doesNotMatch(
        fileName,
        /\/lib\.dom(?:\.|$)|\/node_modules\/(?:@floating-ui\/(?:dom|react-dom)\/|@types\/react-dom\/)|\/floating-ui\.utils\.dom\.d\./,
      );
      const packageRoot = installed.find((root) => fileName.startsWith(`${root}/`));
      if (packageRoot) {
        assert.match(relative(packageRoot, fileName), /^dist\/types\/native\//);
      }
    }
    console.log(
      `Native declarations (${ts.ModuleResolutionKind[moduleResolution]}): ${entries.length} packed entry points, ${utilitySpecs.length} pinned utility specs, ${baselineDiagnostics.length} React Native baseline diagnostics.`,
    );
  }
}
