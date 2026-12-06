const cases = [
  { mode: "drag", title: "keeps the filter text when a drag-select release commits the selection" },
  { mode: "bare", title: "a bare mouse release on highlighted apple has no selection owner" },
  {
    mode: "click",
    title: "an ordinary item click preserves the filter when its input clear is canceled",
  },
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

module.exports = { cases, dragCases };
