const scenes = [
  "1262",
  "1390",
  "1456",
  "1505",
  "1889",
  "1889-no-swipe",
  "1889-drag",
  "1889-cancel",
  "1889-secondary",
  "1889-finger",
  "1889-child",
  "1889-veto",
  "1923",
  "activity-overlap",
];
const selected = process.env.RNBASE_TOAST_TIMER_CASES?.split(",");
module.exports = selected ? scenes.filter((scene) => selected.includes(scene)) : scenes;
