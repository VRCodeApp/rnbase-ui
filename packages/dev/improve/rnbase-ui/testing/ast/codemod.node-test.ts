import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { patchSources } from "@-/dev.improve.rnbase-ui.codemods";

const upstream = new URL(
  "../../../../../../repos/com/github/mui/base-ui/packages/react/src/",
  import.meta.url,
);

await test("tracks the down point for Menu presses while keeping the hover mouseup listener", () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-menu-trigger-"));
  const menuTrigger = "menu/trigger/MenuTrigger.tsx";
  const file = join(stage, menuTrigger);
  const upstreamFile = readFileSync(new URL(menuTrigger, upstream), "utf8");

  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, upstreamFile);
    patchSources(stage);
    const transformed = readFileSync(file, "utf8");
    assert.match(
      transformed,
      /addEventListener\('mouseup', handleDocumentMouseUp, \{ once: true \}\)/,
    );
    assert.match(
      transformed,
      /mouseEvent\.clientX === press\.x &&\s+mouseEvent\.clientY === press\.y/,
    );
    assert.match(
      transformed,
      /const press = \{ x: event\.clientX, y: event\.clientY \};\s+doc\.addEventListener\(\s+'mouseup',\s+\(mouseEvent\) => handleDocumentMouseUp\(mouseEvent, press\)/,
    );
    patchSources(stage);
    assert.equal(readFileSync(file, "utf8"), transformed);

    writeFileSync(
      file,
      upstreamFile.replace("isMouseWithinBounds(mouseEvent", "isDownPointInside(mouseEvent"),
    );
    assert.throws(() => patchSources(stage), /JSSG tsx pass/);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("preserves the Select focus timer and prepares the first racing character", () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-select-trigger-"));
  const selectTrigger = "select/trigger/SelectTrigger.tsx";
  const file = join(stage, selectTrigger);
  const original = readFileSync(new URL(selectTrigger, upstream), "utf8");
  const fixture = `// UTF-8 fixture café\n${original}\nconst flushSync = 'existing binding';\n`;

  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, fixture);
    patchSources(stage);
    const transformed = readFileSync(file, "utf8");
    assert.match(
      transformed,
      /import \{ flushSync as flushSync_2 \} from "\.\.\/\.\.\/rn-react-dom";/,
    );
    assert.match(
      transformed,
      /timeoutFocus\.start\(0, \(\) => \{\s+store\.set\('forceMounted', true\);\s+\}\);\s+\},\s+onKeyDown\(event\)/,
    );
    assert.match(
      transformed,
      /timeoutFocus\.isStarted\(\) &&\s+!store\.state\.mounted[\s\S]+event\.key\.length === 1[\s\S]+timeoutFocus\.clear\(\);\s+flushSync_2\(\(\) => store\.set\('forceMounted', true\)\);/,
    );
    assert.match(transformed, /const flushSync = 'existing binding';/);
    patchSources(stage);
    assert.equal(readFileSync(file, "utf8"), transformed);

    writeFileSync(file, fixture.replace("timeoutFocus.start(0", "timeoutFocus.start(1"));
    assert.throws(() => patchSources(stage), /JSSG tsx pass/);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("rewrites intrinsic elements, the shared render path and module specifiers idempotently", () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-ast-"));
  try {
    const renderFile = join(stage, "internals", "useRenderElement.tsx");
    const mergeFile = join(stage, "merge-props", "mergeProps.ts");
    for (const folder of ["internals", "merge-props", "deep/nested"]) {
      mkdirSync(join(stage, folder), { recursive: true });
    }
    cpSync(new URL("internals/useRenderElement.tsx", upstream), renderFile);
    cpSync(new URL("merge-props/mergeProps.ts", upstream), mergeFile);
    const fixture = join(stage, "deep/nested/component.tsx");
    writeFileSync(
      fixture,
      `'use client';
import * as React from 'react';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { Button } from '@base-ui/react/button';
const RNHost_div = 'unrelated binding';
const other = React.createElement('div', {});
const namespace = { Slot: Button };
export const view = <div data-tag="div"><namespace.Slot /><div /><slot-tag /></div>;
export const literal = '@base-ui/utils/useMergedRefs';
`,
    );

    const exports = { "./button": "./src/button/index.ts" };
    patchSources(stage, exports);
    const [render, merge, component] = [renderFile, mergeFile, fixture].map((file) =>
      readFileSync(file, "utf8"),
    );
    assert.match(render, /import \{ host, adaptHostRender \} from "\.\.\/rn-host";/);
    assert.match(render, /React\.createElement\(host\(Tag\), props\)/);
    assert.match(render, /const RNHost_button = host\("button"\)/);
    assert.match(render, /const RNHost_img = host\("img"\)/);
    assert.match(render, /if \(canAttachRefs\)/);
    assert.match(render, /return adaptHostRender\(render\(props, state\)\)/);
    assert.match(render, /return adaptHostRender\(React\.cloneElement\(render, mergedProps\)\)/);
    assert.match(render, /mergeHostStyles\(outProps\.style, style\)/);
    assert.match(merge, /case 'style': \{\s+mergedProps\[propName\] = mergeHostStyles\(/);
    assert.match(component, /^'use client';/);
    assert.match(component, /from "\.\.\/\.\.\/rn-host"/);
    assert.match(component, /from "\.\.\/\.\.\/@base-ui-utils\/useMergedRefs"/);
    assert.match(component, /from "\.\.\/\.\.\/button\/index"/);
    assert.match(component, /const RNHost_div_2 = host\("div"\)/);
    assert.match(component, /const RNHost_slot_tag = host\("slot-tag"\)/);
    assert.match(
      component,
      /<RNHost_div_2 data-tag="div"><namespace\.Slot \/><RNHost_div_2 \/><RNHost_slot_tag \/><\/RNHost_div_2>/,
    );
    assert.match(component, /React\.createElement\('div', \{\}\)/);
    assert.match(component, /literal = '@base-ui\/utils\/useMergedRefs'/);

    patchSources(stage, exports);
    assert.deepEqual(
      [renderFile, mergeFile, fixture].map((file) => readFileSync(file, "utf8")),
      [render, merge, component],
    );
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("lowers native variant and overlay JSX while preserving native components and the adapter", () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-native-jsx-"));
  const fixtures = {
    "deep/Variant.native.tsx": `import { View } from 'react-native';
const host = 'collision';
const RNHost_slot_tag = 'collision';
export const node = <slot-tag><View /><slot_tag /><span /></slot-tag>;
`,
    "Overlay.native.tsx": `import * as RN from 'react-native';
export const node = <RN.View><ul><li>Error</li></ul><RN.Text /></RN.View>;
`,
    "rn-host.native.tsx": `import { View } from 'react-native';
export const node = <View><span /></View>;
`,
  };
  try {
    for (const [name, source] of Object.entries(fixtures)) {
      const destination = join(stage, name);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, source);
    }
    const files = Object.keys(fixtures).map((name) => join(stage, name));
    const read = () => files.map((file) => readFileSync(file, "utf8"));
    patchSources(stage);
    const [variant, overlay, adapter] = read();
    assert.match(variant, /import \{ host as host_2 \} from "\.\.\/rn-host";/);
    assert.match(variant, /const RNHost_slot_tag_2 = host_2\("slot-tag"\)/);
    assert.match(variant, /const RNHost_slot_tag_3 = host_2\("slot_tag"\)/);
    assert.match(
      variant,
      /<RNHost_slot_tag_2><View \/><RNHost_slot_tag_3 \/><RNHost_span \/><\/RNHost_slot_tag_2>/,
    );
    assert.match(
      overlay,
      /<RN\.View><RNHost_ul><RNHost_li>Error<\/RNHost_li><\/RNHost_ul><RN\.Text \/><\/RN\.View>/,
    );
    assert.equal(adapter, fixtures["rn-host.native.tsx"]);

    patchSources(stage);
    assert.deepEqual(read(), [variant, overlay, adapter]);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("preserves signed-zero tracking by opting only useValueChanged out of React Compiler", () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-value-changed-"));
  const file = "internals/useValueChanged.ts";
  const target = join(stage, file);
  const original = readFileSync(new URL(file, upstream), "utf8");
  const hook = (source: string) => source.slice(source.indexOf("export function useValueChanged<"));
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `// Fixture café\n${original}`);
    patchSources(stage);

    const patched = readFileSync(target, "utf8");
    const directive = /  \/\/ React Compiler's [^\n]+\n  'use no memo';\n\n/;
    assert.match(
      hook(patched),
      /^export function useValueChanged[^\n]+\{\n  \/\/[^\n]+\n  'use no memo';/,
    );
    assert.equal(hook(patched).replace(directive, ""), hook(original));
    patchSources(stage);
    assert.equal(readFileSync(target, "utf8"), patched);

    writeFileSync(
      target,
      original.replace("valueRef.current !== value", "!Object.is(valueRef.current, value)"),
    );
    assert.throws(() => patchSources(stage), /JSSG typescript pass/);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("limits keyboard initial-focus priority to a Popover trigger press", () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-popover-keyboard-"));
  const popup = "popover/popup/PopoverPopup.tsx";
  const manager = "utils/popups/focus/FloatingFocusManager.tsx";
  const files = [popup, manager].map((file) => join(stage, file));
  try {
    for (const [index, name] of [popup, manager].entries()) {
      mkdirSync(dirname(files[index]), { recursive: true });
      cpSync(new URL(name, upstream), files[index]);
    }
    patchSources(stage);
    const read = () => files.map((file) => readFileSync(file, "utf8"));
    const [patchedPopup, patchedManager] = read();
    assert.match(
      patchedPopup,
      /prioritizeKeyboardInitialFocus=\{openReason === REASONS.triggerPress && openMethod === 'keyboard'\}/,
    );
    assert.match(patchedManager, /sync: openedByVirtualPress \|\| keyboardTargetReady/);
    assert.match(patchedManager, /activeElement\(doc\) === keyboardFocusTrigger/);
    assert.match(patchedManager, /if \(!openRef.current\) \{\s+return false;/);
    assert.match(patchedManager, /if \(current !== keyboardFocusTrigger && current !== doc.body\)/);

    patchSources(stage);
    assert.deepEqual(read(), [patchedPopup, patchedManager]);
    writeFileSync(
      files[0],
      readFileSync(new URL(popup, upstream), "utf8").replace(
        "openInteractionType={openMethod}",
        "openInteractionType={null}",
      ),
    );
    assert.throws(() => patchSources(stage), /JSSG tsx pass/);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("adds a removal fallback to the web focus manager idempotently", () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-focus-removal-"));
  const file = "utils/popups/focus/FloatingFocusManager.tsx";
  const target = join(stage, file);
  const native = target.replace(/\.tsx$/, ".native.tsx");
  const original = readFileSync(new URL(file, upstream), "utf8");
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `// Focus fixture café\n${original}`);
    writeFileSync(native, 'export const nativeFocus = "unchanged";\n');
    patchSources(stage);

    const compiled = readFileSync(target, "utf8");
    assert.match(compiled, /^\/\/ Focus fixture café/);
    assert.match(compiled, /removalObserver\.observe\(node, \{ childList: true \}\)/);
    assert.match(compiled, /watchFocusedChild\(activeElement\(doc\)\)/);
    assert.match(compiled, /addEventListener\(floating, 'focusout', handleFocusOutside\)/);
    assert.match(compiled, /restoreFocusFrame\.cancel\(\)/);
    assert.equal(readFileSync(native, "utf8"), 'export const nativeFocus = "unchanged";\n');

    patchSources(stage);
    assert.equal(readFileSync(target, "utf8"), compiled);
    writeFileSync(
      target,
      original.replace("!isElementVisible(target)", "isElementVisible(target)"),
    );
    assert.throws(() => patchSources(stage), /JSSG tsx pass/);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("shares the upstream pointer capture guard without changing the call semantics", async () => {
  const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-pointer-capture-"));
  const swipeDismiss = "utils/useSwipeDismiss.ts";
  const toastRoot = "toast/root/ToastRoot.tsx";
  const sliderControl = "slider/control/SliderControl.tsx";
  const scrollAreaRoot = "scroll-area/root/ScrollAreaRoot.tsx";
  const helper = readFileSync(new URL(swipeDismiss, upstream), "utf8");
  const fixtures = {
    [swipeDismiss]: `// UTF-8 fixture café\n${helper.slice(
      helper.indexOf("function safelyChangePointerCapture("),
      helper.indexOf("export function useSwipeDismiss("),
    )}`,
    [toastRoot]: `
const tryPointerCapture = 'existing binding';
export function capture(element, event) {
  element.setPointerCapture?.(event.pointerId);
  return tryPointerCapture;
}
`,
    [sliderControl]: `
export function capture(control, event) {
  control.setPointerCapture(event.nativeEvent.pointerId);
}
export function release(controlRef, nativeEvent) {
  controlRef.current?.releasePointerCapture(nativeEvent.pointerId);
}
`,
    [scrollAreaRoot]: `
export function capture(thumb, event) {
  thumb?.setPointerCapture(event.pointerId);
}
export function release(thumb, event) {
  thumb.releasePointerCapture(event.pointerId);
}
`,
  };
  const generated = (file: string) => readFileSync(join(stage, file), "utf8");
  const moduleURL = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`;

  try {
    for (const [file, source] of Object.entries(fixtures)) {
      const destination = join(stage, file);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, source);
    }
    patchSources(stage);

    const files = Object.keys(fixtures);
    const transformed = files.map(generated);
    assert.match(generated(swipeDismiss), /tryPointerCapture\(\(\) => pointerCaptureMethod\.call/);
    const helperURL = moduleURL(stripTypeScriptTypes(generated(swipeDismiss)));
    const [toast, slider, scrollArea] = await Promise.all(
      [toastRoot, sliderControl, scrollAreaRoot].map(
        (file) =>
          import(moduleURL(generated(file).replace("../../utils/useSwipeDismiss", helperURL))),
      ),
    );

    const unreadPointerId = {
      get pointerId(): never {
        throw new Error("the optional call evaluated pointerId");
      },
    };
    assert.equal(toast.capture({}, unreadPointerId), "existing binding");
    slider.release({ current: null }, unreadPointerId);
    scrollArea.capture(null, unreadPointerId);

    const event = { pointerId: 42 };
    const captures: number[] = [];
    const target = {
      setPointerCapture(id: number) {
        assert.equal(this, target);
        captures.push(id);
      },
      releasePointerCapture(id: number) {
        assert.equal(this, target);
        captures.push(-id);
      },
    };
    toast.capture(target, event);
    slider.capture(target, { nativeEvent: event });
    slider.release({ current: target }, event);
    scrollArea.capture(target, event);
    scrollArea.release(target, event);
    assert.deepEqual(captures, [42, 42, -42, 42, -42]);

    const invalidPointer = new DOMException("Pointer expired", "NotFoundError");
    assert.doesNotThrow(() =>
      toast.capture(
        {
          setPointerCapture: () => {
            throw invalidPointer;
          },
        },
        event,
      ),
    );
    assert.doesNotThrow(() =>
      scrollArea.release(
        {
          releasePointerCapture: () => {
            throw invalidPointer;
          },
        },
        event,
      ),
    );
    const otherError = new DOMException("Capture failed", "InvalidStateError");
    assert.throws(
      () =>
        slider.release(
          {
            current: {
              releasePointerCapture: () => {
                throw otherError;
              },
            },
          },
          event,
        ),
      (error) => error === otherError,
    );
    assert.throws(() => scrollArea.capture({}, event), TypeError);

    patchSources(stage);
    assert.deepEqual(files.map(generated), transformed);

    writeFileSync(
      join(stage, swipeDismiss),
      fixtures[swipeDismiss].replace("NotFoundError", "Error"),
    );
    assert.throws(() => patchSources(stage), /JSSG typescript pass/);
    writeFileSync(join(stage, swipeDismiss), transformed[0]);

    writeFileSync(
      join(stage, toastRoot),
      fixtures[toastRoot].replace("setPointerCapture?.", "setPointerCapture"),
    );
    assert.throws(() => patchSources(stage), /JSSG tsx pass/);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
});

await test("a component patch runs after its family rule and must contribute a further edit", () => {
  const directory = mkdtempSync(join(tmpdir(), "rnbase-ui-rule-order-"));
  try {
    const stage = join(directory, "sources");
    mkdirSync(stage);
    const file = "Part.native.tsx";
    const general = join(directory, "family.mjs");
    const specific = join(directory, "component.mjs");
    const fixture = "export const opacity = 1;\nexport const part = <div />;\n";
    const writeRule = (path: string, before: string, after: string) =>
      writeFileSync(
        path,
        `export default { native(root) {
        const match = root.find({ rule: { pattern: ${JSON.stringify(before)} } });
        return match && root.commitEdits([match.replace(${JSON.stringify(after)})]);
      } };`,
      );
    const plan = {
      nativeRuntime: {},
      general: { [file]: general },
      native: { [file]: specific },
      shared: {},
      preserveHostImports: [],
      utilityDeclarations: {},
      createdDeclarations: [],
    };
    writeRule(general, "const opacity = 1;", "const opacity = 0.5;");
    writeRule(specific, "const opacity = 0.5;", "const opacity = 0.25;");
    writeFileSync(join(stage, file), fixture);
    patchSources(stage, {}, plan);
    const result = readFileSync(join(stage, file), "utf8");
    assert.match(result, /export const opacity = 0\.25/);
    assert.match(result, /<RNHost_div/);

    writeRule(specific, "const opacity = 1;", "const opacity = 0.5;");
    writeFileSync(join(stage, file), fixture);
    assert.throws(
      () => patchSources(stage, {}, plan),
      /native JSSG pass did not change Part.native.tsx/,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
