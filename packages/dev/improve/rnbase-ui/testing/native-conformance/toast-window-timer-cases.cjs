const scenes = [
  "1262",
  "1355",
  "1355-remainder",
  "1355-fresh-origin",
  "1355-veto",
  "1355-mouse",
  "1355-mouse-return",
  "1390",
  "1456",
  "1505",
  "1889",
  "1889-no-swipe",
  "1889-drag",
  "1889-swipe",
  "1889-cancel",
  "1889-secondary",
  "1889-chord",
  "1889-finger",
  "1889-child",
  "1889-outside",
  "1889-veto",
  "1889-start-veto",
  "1889-hover-only",
  "1889-timed-contact",
  "1923",
  "activity-overlap",
];
const selected = process.env.RNBASE_TOAST_TIMER_CASES?.split(",");
module.exports = scenes.filter(
  (scene) =>
    (!selected || selected.includes(scene)) &&
    (process.env.RNBASE_TOAST_TIMER_POINTER_EVENTS !== "0" || !["1456", "1923"].includes(scene)),
);
