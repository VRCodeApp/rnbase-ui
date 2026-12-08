import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ios = join(dirname(require.resolve("@rnbase-ui/react/package.json")), "ios");

// React Native 0.88 creates an interop module registered at build time with a bare `new`,
// so only a TurboModule reaches the host path that calls setSurfacePresenter:.
it("creates every presenter-bound iOS module through the TurboModule host", () => {
  const modules = readdirSync(ios)
    .filter((name) => name.endsWith(".mm"))
    .map((name) => [name, readFileSync(join(ios, name), "utf8")])
    .filter(([, source]) => source.includes("- (void)setSurfacePresenter:"))
    .map(([name, source]) => ({
      name,
      turboModule: /@interface \w+ : \w+ <[^>]*\bRCTTurboModule\b[^>]*>/.test(source),
      createsTurboModule: source.includes("getTurboModule:"),
    }));

  expect(modules).toEqual(
    [
      "RnbaseNumberFieldPaste.mm",
      "RnbaseOtpMarkedText.mm",
      "RnbaseOtpPaste.mm",
      "RnbasePopupEditorEscape.mm",
    ].map((name) => ({ name, turboModule: true, createsTurboModule: true })),
  );
});

// React Native 0.88.1's RCTViewComponentView enables canBecomeFirstResponder under
// enableImperativeFocus. Without overriding it on RCTTextInputComponentView, blurring the backed
// UITextField promotes the wrapper to first responder and immediately emits a spurious onFocus.
it("keeps RCTTextInputComponentView from becoming first responder on iOS blur", () => {
  const source = readFileSync(join(ios, "RnbasePopupEditorEscape.mm"), "utf8");
  expect(source).toMatch(
    /@implementation\s+RCTTextInputComponentView\s*\([^)]+\)[\s\S]*?-\s*\(BOOL\)canBecomeFirstResponder\s*\{\s*return\s+NO;\s*\}/,
  );
});
