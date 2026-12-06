const variants = [
  ["199", "keeps the automatic highlight when typing moves it out from under the pointer"],
  ["relay-arrow", "moves focus to the input and highlights once for an arrow key on the trigger"],
  ["relay-type", "moves typing on the trigger into the input"],
  ["space-activate", "activates the highlighted item while the input is empty"],
  ["space-empty", "does nothing while the input is empty and no item is highlighted"],
  ["space-type", "types into a non-empty input with a highlighted item"],
];
const filter = new RegExp(process.env.RNBASE_FILTER_RESTING_MOUSE_FILTER ?? ".");
const cases = ["Menu", "Select"].flatMap((family) =>
  variants.map(([variant, title]) => ({
    family,
    id: family.toLowerCase() + "-" + variant,
    variant,
    title,
  })),
);
module.exports = { cases, selected: cases.filter(({ id }) => filter.test(id)) };
