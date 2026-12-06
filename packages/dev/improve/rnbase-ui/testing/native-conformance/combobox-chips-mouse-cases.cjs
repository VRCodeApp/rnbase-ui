const pointerEvents = process.env.RNBASE_COMBOBOX_CHIPS_MOUSE_POINTER_EVENTS !== "false";
const filter = new RegExp(process.env.RNBASE_COMBOBOX_CHIPS_MOUSE_FILTER ?? ".");
const pointerCases = [
  { id: "chips-96", target: "chips", veto: true },
  { id: "chips-134", target: "chip", veto: true },
  { id: "chip-cancel", target: "chip", veto: true, cancel: true },
  { id: "chips-allow", target: "chips" },
  { id: "chip-allow", target: "chip" },
  { id: "input-allow", target: "input" },
  { id: "chip-remove", target: "remove" },
];
const chipCases = [
  {
    id: "chip-588",
    mode: "enabled",
    title:
      "<Combobox.Chip /> › interaction behavior › should focus input on mouse down when enabled",
  },
  {
    id: "chip-92",
    mode: "disabled",
    title: "<Combobox.Chip /> › prop: disabled › should prevent mouse interactions when disabled",
  },
  {
    id: "chip-110",
    mode: "disabled-no-input",
    title: "<Combobox.Chip /> › prop: disabled › should prevent focus when disabled",
  },
  {
    id: "chip-198",
    mode: "read-only",
    title:
      "<Combobox.Chip /> › prop: readOnly › moves focus to the input when a chip is pressed while readOnly",
  },
  {
    id: "chip-readonly-transfer",
    mode: "read-only",
    outside: true,
    title: "transfers focus from an outside editor to the read-only chip editor",
  },
];
const containerCases = [
  { id: "chips-68", container: "chips", portalled: true },
  { id: "input-group-80", container: "group", portalled: true },
  { id: "chips-contained", container: "chips", portalled: false },
  { id: "input-group-contained", container: "group", portalled: false },
];
const cases = [
  { id: "chips-276", title: "chips-276", target: "chips", popupEditor: true },
  {
    id: "chips-276-veto",
    title: "vetoes opening the chips popup editor",
    target: "chips",
    popupEditor: true,
    vetoOpen: true,
  },
  { id: "chips-42", title: "chips-42", mode: "chips-area", target: "chips", outside: true },
  {
    id: "chips-finger",
    title: "focuses on finger release",
    mode: "chips-area",
    target: "chips",
    outside: true,
    finger: true,
  },
  ...(!pointerEvents
    ? ["chips", "chip"].map((target) => ({
        id: target + "-click-veto",
        title: "honors a responder click veto on " + target,
        mode: "chips-area",
        target,
        outside: true,
        vetoClick: true,
      }))
    : []),
  ...containerCases.map((entry) => ({
    ...entry,
    outside: true,
    target: "content",
    title: entry.id,
  })),
  ...(pointerEvents ? pointerCases.map((entry) => ({ ...entry, title: entry.id })) : []),
  ...chipCases.map((entry) => ({ ...entry, target: "chip" })),
].filter(({ id }) => filter.test(id));

module.exports = { pointerEvents, cases };
