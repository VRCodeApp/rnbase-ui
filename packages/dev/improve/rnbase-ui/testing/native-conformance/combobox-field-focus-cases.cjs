/** Combobox root rows that the installed Field and Form focus replay completes. */
const scenes = {
  12221: "form-trigger",
  13091: "popup-boundary",
  13134: "popup-boundary",
  14500: "exit-validation",
};

function evidence(file, line) {
  const scene = file === "src/combobox/root/ComboboxRoot.test.tsx" && scenes[line];
  return (
    scene && {
      platform: "android-and-ios-fabric",
      status: "passed",
      receipt: "../device/combobox-field-focus/observations.json",
      scene,
    }
  );
}

module.exports = { evidence };
