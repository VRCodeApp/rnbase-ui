import { definePatch } from "@-/dev.improve.rnbase-ui.configs/patch";
export default definePatch({
  shared(root, _file, { edits }) {
    const probe = root.find({ rule: { pattern: "/jsdom/.test(window.navigator.userAgent)" } });
    if (!probe) throw new Error("Expected testUtils browser probe");
    if (
      probe.parent()?.is("binary_expression") &&
      probe.parent()?.field("left")?.text().includes("typeof window")
    )
      return;
    edits.push(probe.replace('typeof window !== "undefined" && ' + probe.text()));
  },
});
