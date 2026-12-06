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
  windowDragCases: windowDragCases.filter(({ line }) => filter.test(String(line))),
  pointerEvents,
  legacyBridge,
  responderControls: responderControls.filter(({ id }) => filter.test(id)),
};
