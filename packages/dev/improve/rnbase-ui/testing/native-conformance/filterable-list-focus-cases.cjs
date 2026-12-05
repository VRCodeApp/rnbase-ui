const originals = [
  [289, "returns focus to the input when a press focuses the list"],
  [303, "returns focus to the input when a touch press focuses the list after the touch ends"],
  [323, "keeps focus on the list when a screen reader moves it there from the input"],
  [335, "leaves focus on the list when the input did not have it"],
];
const families = ["Menu", "Select", "Scrollable Menu"];
const originalsByFamily = families.flatMap((family) => {
  const name = family === "Scrollable Menu" ? "Menu" : family;
  return originals.map(([line, title]) => ({
    id: `${family.replace(" ", "-").toLowerCase()}-${line}`,
    family,
    line,
    title: `src/${name.toLowerCase()}/filter-root/${name}FilterRoot.test.tsx › <${name}.FilterProvider><${name}.Root/></${name}.FilterProvider> › filterable popup conformance › list focus › ${title}`,
  }));
});
const cases = [
  ...originalsByFamily,
  ...["Menu", "Select"].flatMap((family) =>
    ["mouse", "touch", "pen"].map((tool) => ({
      family,
      id: family.toLowerCase() + "-open-" + tool,
      line: 80,
      title: "focuses the input only for a mouse open: " + tool,
    })),
  ),
  ...["Menu", "Select"].map((family) => ({
    family,
    id: family.toLowerCase() + "-open-veto",
    line: 80,
    title: "opens on the next mouse press after a caller veto",
  })),
  { id: "menu-expired", family: "Menu", line: null, title: "permits later unrelated list focus" },
  ...["Select", "Scrollable Menu"].map((family) => ({
    id: family === "Select" ? "select-scroll-request" : "menu-scroll-request",
    family,
    line: null,
    title: "reports the stock ScrollView request's default descendant focus",
  })),
];

const filter = new RegExp(process.env.RNBASE_FILTER_LIST_FOCUS_FILTER ?? ".");
module.exports = cases.filter(
  ({ id, line }) =>
    filter.test(id) && (process.env.RNBASE_FILTER_LIST_FOCUS_DEFAULT_FLAGS !== "1" || line === 80),
);
