// Checkbox, Switch, Radio and group rows an installed Android app replays with a failing control.
// Names, checked state and label relations are read from the app's accessibility nodes. Keys are
// injected hardware key events. The iPhone was not run. See ../device/combobox-rows-android.
const checkbox = "src/checkbox/root/CheckboxRoot.test.tsx";
const switchRoot = "src/switch/root/SwitchRoot.test.tsx";
const radio = "src/radio/root/RadioRoot.test.tsx";
const group = "src/radio-group/RadioGroup.test.tsx";

const labelNote =
  "Native Field.Label (with Field.Item in CheckboxGroup) is the counterpart of HTML <label>. Spoken output and iPhone were not run.";
const keyNote =
  "Android hardware keys were verified on an installed app; iPhone hardware keys were not run.";

const installedChoiceRows = [
  [checkbox, 895, ["choice-895"], keyNote],
  [checkbox, 1010, ["choice-1010"], keyNote],
  [checkbox, 1799, ["choice-name-prop"], labelNote],
  [checkbox, 1822, ["choice-name-render"], labelNote],
  [checkbox, 1845, ["choice-name-blank"], labelNote],
  [checkbox, 1890, ["choice-name-attribute"], labelNote],
  [checkbox, 1909, ["choice-name-label"], labelNote],
  [checkbox, 1936, ["choice-1936"], keyNote],
  [switchRoot, 187, ["choice-name-prop"], labelNote],
  [switchRoot, 210, ["choice-name-render"], labelNote],
  [switchRoot, 1343, ["choice-1343"], keyNote],
  [radio, 146, ["choice-name-prop"], labelNote],
  [radio, 161, ["choice-name-render"], labelNote],
  ["src/checkbox-group/CheckboxGroup.test.tsx", 959, ["choice-label-959"], labelNote],
  [group, 866, ["choice-radio-866"], keyNote],
  [group, 941, ["choice-radio-941"], keyNote],
  [group, 973, ["choice-radio-973-1061"], keyNote],
  [group, 1061, ["choice-radio-973-1061"], keyNote],
].map(([file, line, scenes, note]) => ({
  file,
  line,
  platformEvidence: {
    platform: "android-fabric-api-36",
    status: "passed",
    receipt: "../device/combobox-rows-android/choice-observations.json",
    scenes,
    note,
  },
}));

module.exports = { installedChoiceRows };
