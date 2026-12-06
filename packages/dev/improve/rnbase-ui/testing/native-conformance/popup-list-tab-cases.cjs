const cases = [
  {
    name: "commit-tab",
    line: 974,
    title: "closes on Tab without committing, and moves focus past the trigger",
  },
  {
    name: "commit-shift-tab",
    line: 988,
    title:
      "closes on Shift+Tab without committing, and moves focus to the element before the popup",
  },
];
module.exports = { cases };
