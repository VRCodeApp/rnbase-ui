const rootFile = "src/combobox/root/ComboboxRoot.test.tsx";
const autocompleteFile = "src/autocomplete/root/AutocompleteRoot.test.tsx";
const chipRemoveFile = "src/combobox/chip-remove/ComboboxChipRemove.test.tsx";
const popupInput = "<Combobox.Root /> › input inside popup composition › ";

const evidence = (scene, status = "passed", platform = "android-and-ios-fabric") => ({
  platform,
  status,
  receipt: "../device/combobox-keys/observations.json",
  scene,
});

/** Upstream title to the installed scene that completes it. */
const scenes = {
  "<Autocomplete.Root /> › keyboard interactions › closes popup on Tab after selecting with Enter and typing again":
    "tab-after-enter",
  [popupInput + "selects with the keyboard, restores focus, and resets the query on reopen"]:
    "select-restore",
  [popupInput +
  "clears a single-select query and restores the selection when reopening during the close animation"]:
    "reopen-during-close",
  "<Combobox.Root /> › prop: multiple › keeps filtered popup content stable while closing with input inside popup":
    "filtered-exit",
  "<Combobox.Root /> › prop: autoHighlight › asynchronous items › discards the request when a controlled close is interrupted":
    "async-interrupted",
};

/** Attaches the installed receipt to a dedicated title that has one. */
function dedicated(title) {
  const scene = scenes[title];
  return scene ? { title, platformEvidence: evidence(scene) } : title;
}

const partial = (file, title, scene, status, platform, remaining) => ({
  file,
  title,
  remaining,
  platformEvidence: evidence(scene, status, platform),
});

/** Rows the installed replay narrows without completing. */
const residuals = [
  ["should browse the items with the arrow keys when readOnly", "read-only-browse"],
  ["should report arrow-key highlights as keyboard-driven when readOnly", "read-only-browse"],
  ["should not commit a value with Enter on a highlighted item when readOnly", "read-only-enter"],
].map(([title, scene]) =>
  partial(
    rootFile,
    `<Combobox.Root /> › prop: readOnly › ${title}`,
    scene,
    "passed",
    "android-fabric-api-36",
    "Installed Android passes with the read-only key capability. On the iPhone, editable={false} disables the UITextField, which then cannot become first responder, so no hardware key reaches it. React Native has no native read-only mode that keeps the field focusable, and none was built. An Android bridge without that capability also remains open.",
  ),
);

/** Completed generated rows that carry the installed receipt. */
const installedRows = [
  [441, "popup-enter"],
  [488, "popup-escape"],
]
  .map(([line, scene]) => ({ file: autocompleteFile, line, platformEvidence: evidence(scene) }))
  .concat(
    [
      [rootFile, 870, "escape-query"],
      [chipRemoveFile, 181, "remove-focus"],
      [chipRemoveFile, 202, "remove-open"],
    ].map(([file, line, scene]) => ({ file, line, platformEvidence: evidence(scene) })),
  );

// Chip keys, trigger typeahead, mouse vetoes and Clear motion have their own installed replay.
for (const [file, line, scene, platform = "android-fabric-api-36"] of [
  ["chips/ComboboxChips.test.tsx", 96, "chips-96"],
  ["chips/ComboboxChips.test.tsx", 134, "chips-134"],
  ["chips/ComboboxChips.test.tsx", 306, "chips-306"],
  ["input/ComboboxInput.test.tsx", 611, "input-611"],
  ["input/ComboboxInput.test.tsx", 1114, "input-1114"],
  ["chip/ComboboxChip.test.tsx", 36, "chip-36", "android-and-ios-fabric"],
  ["chip/ComboboxChip.test.tsx", 243, "chip-243", "android-and-ios-fabric"],
  ["chip/ComboboxChip.test.tsx", 276, "chip-276", "android-and-ios-fabric"],
  ["chip/ComboboxChip.test.tsx", 318, "chip-318", "android-and-ios-fabric"],
  ["chip/ComboboxChip.test.tsx", 365, "chip-365-down and chip-365-up"],
  ["chip/ComboboxChip.test.tsx", 450, "chip-450", "android-and-ios-fabric"],
  ["chip/ComboboxChip.test.tsx", 476, "chip-476"],
  ["trigger/ComboboxTrigger.test.tsx", 1058, "trigger-1058-unmounted and trigger-1058-mounted"],
  ["trigger/ComboboxTrigger.test.tsx", 1100, "trigger-1100"],
  ["clear/ComboboxClear.test.tsx", 256, "clear-256"],
  ["clear/ComboboxClear.test.tsx", 312, "clear-312"],
]) {
  installedRows.push({
    file: `src/combobox/${file}`,
    line,
    platformEvidence: {
      platform,
      status: "passed",
      receipt: "../device/combobox-chips/observations.json",
      scene,
    },
  });
}

module.exports = { scenes, dedicated, residuals, installedRows };
