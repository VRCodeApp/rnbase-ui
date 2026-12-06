const filter = new RegExp(process.env.RNBASE_COMBOBOX_CHIP_REMOVE_FILTER ?? ".");
const contactCases = [
  { id: "235", editor: "inside", action: "remove" },
  { id: "202", editor: "outside", action: "remove" },
  { id: "181", editor: "standalone", action: "remove" },
  { id: "veto", editor: "inside", action: "veto" },
  { id: "outside", editor: "inside", action: "outside" },
].flatMap((scene) =>
  ["touch", "mouse"].map((source) => ({ ...scene, source, name: scene.id + "-" + source })),
);
const keyCases = ["124", "124-selected", "editable", "369", "caller-veto"].map((id) => ({
  id,
  editor: "standalone",
  action: "keyboard",
  source: "keyboard",
  name: id + (id === "369" ? "-space" : "-enter"),
}));

module.exports = [...contactCases, ...keyCases].filter(({ name }) => filter.test(name));
