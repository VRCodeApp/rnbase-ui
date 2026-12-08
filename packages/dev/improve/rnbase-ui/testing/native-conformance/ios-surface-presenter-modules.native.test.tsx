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
