const filter = new RegExp(process.env.RNBASE_COMBOBOX_HELD_RELEASE_FILTER ?? ".");
const pointerEvents = process.env.RNBASE_COMBOBOX_HELD_RELEASE_POINTER_EVENTS !== "false";
const legacyBridge = !pointerEvents && process.env.RNBASE_COMBOBOX_HELD_RELEASE_LEGACY === "1";
const cases = legacyBridge
  ? []
  : [
      {
        mode: "drag",
        title: "keeps the filter text when a drag-select release commits the selection",
      },
      ...(pointerEvents
        ? [
            {
              mode: "bare",
              title: "a bare mouse release on highlighted apple has no selection owner",
            },
            {
              mode: "click",
              title: "an ordinary item click preserves the filter when its input clear is canceled",
            },
          ]
        : []),
    ];
const dragCases = [
  {
    line: 547,
    title:
      "<Combobox.Trigger /> › drag selection › commits selection when the input is outside the popup",
    inside: false,
    hover: true,
  },
  {
    line: 585,
    title:
      "<Combobox.Trigger /> › drag selection › commits selection when the input is inside the popup and the pointer is released over an item",
    inside: true,
    hover: true,
  },
  {
    line: 728,
    title:
      "<Combobox.Trigger /> › drag selection › does not commit selection if the pointer never hovers the item",
    inside: true,
    hover: false,
  },
];

const boundaryCases = [
  {
    line: 172,
    id: "unmount",
    title: "<Combobox.Trigger /> › ignores a pending mouseup after the trigger unmounts",
  },
  {
    line: 764,
    id: "far",
    title:
      "<Combobox.Trigger /> › cancel-open › closes the popup when mouseup occurs outside the trigger bounds",
  },
  {
    line: 797,
    id: "near",
    title:
      "<Combobox.Trigger /> › cancel-open › keeps the popup open when mouseup remains near the trigger bounds",
  },
  {
    line: 839,
    id: "six",
    title:
      "<Combobox.Trigger /> › cancel-open › closes the popup when the release is more than 5px outside the trigger bounds",
  },
];
const boundaryControls = [
  { id: "new-click", title: "a fresh trigger click can close after a near release" },
  { id: "five", title: "a release five points outside the trigger keeps the same popup open" },
  { id: "veto-close", title: "the caller can cancel an outside drag dismissal" },
];
const windowDragCases = legacyBridge ? [] : dragCases;
const responderControls = legacyBridge
  ? [{ id: "legacy", title: "the older mouse bridge opens and focuses the editor on release" }]
  : pointerEvents
    ? []
    : [
        { id: "veto", title: "a canceled responder opening cannot toggle again on release" },
        {
          id: "finger",
          title: "a finger tap still opens on release without focusing the popup editor",
        },
        { id: "disabled-item", title: "releasing over the disabled Beta cannot select it" },
        { id: "read-only", title: "a read-only Combobox does not select its hovered option" },
        { id: "mismatch", title: "releasing on Alpha cannot select the hovered Beta" },
        {
          id: "cancel",
          title: "an interrupted mouse drag closes without selecting the hovered option",
        },
        { id: "outside", title: "releasing outside the popup cancels the opening drag" },
      ];
module.exports = {
  cases: cases.filter(({ mode }) => filter.test("7793-" + mode)),
  dragCases,
  boundaryCases,
  windowBoundaryCases: legacyBridge
    ? []
    : [...boundaryCases, ...boundaryControls].filter(({ id }) => filter.test("boundary-" + id)),
  windowDragCases: windowDragCases.filter(({ line }) => filter.test(String(line))),
  pointerEvents,
  legacyBridge,
  responderControls: responderControls.filter(({ id }) => filter.test(id)),
};
