// NumberField, OTPField and Combobox rows verified on installed Android Fabric.
const keyboardAndPointer = [
  ["otp-field/input/OTPFieldInput.test.tsx", 93, "otp-93"],
  ["otp-field/input/OTPFieldInput.test.tsx", 298, "otp-298"],
  ["otp-field/input/OTPFieldInput.test.tsx", 309, "otp-309"],
  ["otp-field/input/OTPFieldInput.test.tsx", 672, "otp-672"],
  ["number-field/root/NumberFieldRoot.test.tsx", 1502, "wheel-1502"],
  ["number-field/root/NumberFieldRoot.test.tsx", 1519, "wheel-1519"],
  ["number-field/root/NumberFieldRoot.test.tsx", 2965, "paste-readonly"],
  ["number-field/root/NumberFieldRoot.test.tsx", 3014, "number-keys"],
  ["number-field/root/NumberFieldRoot.test.tsx", 3027, "number-ends"],
  ["number-field/increment/NumberFieldIncrement.test.tsx", 34, "inc-34"],
  ["number-field/increment/NumberFieldIncrement.test.tsx", 133, "inc-133 and inc-133-digit"],
  ["number-field/root/useNumberFieldStepperButton.test.tsx", 438, "step-438"],
  ["number-field/scrub-area-cursor/NumberFieldScrubAreaCursor.test.tsx", 64, "cursor-64"],
  ["number-field/scrub-area-cursor/NumberFieldScrubAreaCursor.test.tsx", 94, "cursor-94"],
  ["number-field/scrub-area/NumberFieldScrubArea.test.tsx", 75, "touch-75"],
  ["number-field/scrub-area/NumberFieldScrubArea.test.tsx", 83, "touch-83"],
  ["number-field/scrub-area/NumberFieldScrubArea.test.tsx", 128, "scrub-128"],
  ["number-field/scrub-area/NumberFieldScrubArea.test.tsx", 641, "click-641"],
  ["number-field/scrub-area/NumberFieldScrubArea.test.tsx", 667, "click-667"],
].map(([file, line, scene]) => [file, line, scene, "number-otp-input-android"]);

const autofill = [
  [1228, "otp-complete"],
  [1263, "otp-normalize"],
  [1300, "otp-readOnly-field and otp-disabled-field"],
  [1344, "otp-readOnly-plain and otp-disabled-plain"],
].map(([line, scene]) => [
  "otp-field/root/OTPFieldRoot.test.tsx",
  line,
  scene,
  "combobox-autofill-android",
]);

const comboboxRows = [
  ["autocomplete/root/AutocompleteRoot.test.tsx", 626, "inline-626"],
  ["combobox/input/ComboboxInput.test.tsx", 505, "caret-505"],
  ["combobox/input/ComboboxInput.test.tsx", 524, "caret-524"],
  ["combobox/root/ComboboxRoot.test.tsx", 1284, "tab-1284"],
  ["combobox/root/ComboboxRoot.test.tsx", 10209, "chip-10209"],
  ["combobox/label/ComboboxLabel.test.tsx", 89, "reader-89"],
  ["combobox/root/ComboboxRoot.test.tsx", 1406, "reader-1406"],
  ["combobox/root/ComboboxRoot.test.tsx", 1453, "reader-1453"],
  ["combobox/trigger/ComboboxTrigger.test.tsx", 515, "reader-515"],
  ["combobox/root/ComboboxRoot.test.tsx", 1876, "blur-1876"],
  ["combobox/root/ComboboxRoot.test.tsx", 1925, "blur-1925"],
  ["combobox/root/ComboboxRoot.test.tsx", 2190, "hover-2190"],
  ["combobox/root/ComboboxRoot.test.tsx", 2233, "hover-2233"],
  ["combobox/root/ComboboxRoot.test.tsx", 11819, "dialog-11819"],
  ["combobox/store.test.tsx", 246, "store-246"],
  ["combobox/trigger/ComboboxTrigger.test.tsx", 623, "touch-623"],
  ["combobox/trigger/ComboboxTrigger.test.tsx", 673, "escape-673 and escape-673-retained"],
].map(([file, line, scene]) => [file, line, scene, "combobox-rows-android"]);

const scrollLockNote =
  "Rests on the measured page offset on Android and iPhone, not on document scroll-lock styles.";

const comboboxScrollLockRows = [
  [5195, "scroll-5195"],
  [5224, "scroll-5224"],
].map(([line, scene]) => ({
  file: "src/combobox/root/ComboboxRoot.test.tsx",
  line,
  platformEvidence: {
    platform: "android-fabric-api-36",
    status: "passed",
    receipt: "../device/combobox-rows-android/observations.json",
    scene,
    note: scrollLockNote,
    ios: {
      status: "passed",
      receipt: "../device/combobox-ios-page-pan/fixed/observations.json",
    },
  },
}));

const navigationRows = [
  [1520, "outside-1520"],
  [1545, "hover-1545"],
  [1725, "keys-1725"],
  [2031, "disabled-2031"],
  [2184, "exit-2184"],
  [2436, "tab-2436"],
  [4216, "tab-4216"],
].map(([line, scene]) => [
  "navigation-menu/root/NavigationMenuRoot.test.tsx",
  line,
  scene,
  "navigation-menu-rows-android",
]);

const installedRows = [...keyboardAndPointer, ...autofill, ...comboboxRows, ...navigationRows].map(
  ([file, line, scene, replay]) => ({
    file: `src/${file}`,
    line,
    platformEvidence: {
      platform: "android-fabric-api-36",
      status: "passed",
      receipt: `../device/${replay}/observations.json`,
      scene,
    },
  }),
);
installedRows.push(...comboboxScrollLockRows);

// Rows an earlier replay left partial and these scenes now close, each with a failing control.
const installedPartialRows = [
  ["number-field/root/NumberFieldRoot.test.tsx", 1474, "wheel-1474", "number-otp-input-android"],
  [
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    2474,
    "tab-2474",
    "navigation-menu-rows-android",
  ],
].map(([file, line, scene, replay]) => ({
  file: `src/${file}`,
  line,
  platformEvidence: {
    platform: "android-fabric-api-36",
    status: "passed",
    receipt: `../device/${replay}/observations.json`,
    scene,
  },
}));

module.exports = { installedRows, installedPartialRows };
