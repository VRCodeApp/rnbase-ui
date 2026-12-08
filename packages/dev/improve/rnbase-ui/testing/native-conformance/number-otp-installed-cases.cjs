// NumberField and OTPField rows verified on installed Android Fabric.
const keyboardAndPointer = [
  ["otp-field/input/OTPFieldInput.test.tsx", 93, "otp-93"],
  ["otp-field/input/OTPFieldInput.test.tsx", 298, "otp-298"],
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

const installedRows = [...keyboardAndPointer, ...autofill].map(([file, line, scene, replay]) => ({
  file: `src/${file}`,
  line,
  platformEvidence: {
    platform: "android-fabric-api-36",
    status: "passed",
    receipt: `../device/${replay}/observations.json`,
    scene,
  },
}));

module.exports = { installedRows };
