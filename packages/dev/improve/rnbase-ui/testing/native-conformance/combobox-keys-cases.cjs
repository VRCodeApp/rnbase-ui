const rootFile = "src/combobox/root/ComboboxRoot.test.tsx";
const autocompleteFile = "src/autocomplete/root/AutocompleteRoot.test.tsx";
const popupInput = "<Combobox.Root /> › input inside popup composition › ";

const evidence = (scene, status = "passed", platform = "android-and-ios-fabric") => ({
  platform,
  status,
  receipt: "../device/combobox-keys/observations.json",
  scene,
});

/** Upstream title to the installed scene that completes it. */
const scenes = {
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

const popupFocus =
  "Installed Android passes this case on some runs, but the editor of a keepMounted popup intermittently does not take focus after a mouse open, with or without this change. ";
const popupTouch =
  "The iPhone reproduces the values after a tap on the popup editor. It cannot show the trigger taking focus.";

const partial = (file, title, scene, status, platform, remaining) => ({
  file,
  title,
  remaining,
  platformEvidence: evidence(scene, status, platform),
});

/** Rows the installed replay narrows without completing. */
const residuals = [
  partial(
    autocompleteFile,
    "<Autocomplete.Root /> › keyboard interactions › closes popup on Tab after selecting with Enter and typing again",
    "tab-after-enter",
    "passed",
    "android-fabric-api-36",
    "Installed Android passes the whole case. On the iPhone a hardware Tab inserts a tab character into the editor, as it does in a plain TextInput, and the list stays open.",
  ),
  partial(
    autocompleteFile,
    "<Autocomplete.Root /> › input inside popup composition › commits a keyboard selection, restores trigger focus, and preserves it on reopen",
    "popup-enter",
    "passed",
    "android-and-ios-fabric",
    popupFocus + popupTouch,
  ),
  partial(
    autocompleteFile,
    "<Autocomplete.Root /> › input inside popup composition › preserves the typed value when the popup is dismissed with Escape",
    "popup-escape",
    "passed",
    "android-and-ios-fabric",
    popupFocus + popupTouch,
  ),
  ...[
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
      "Installed Android passes with the read-only key capability. The iPhone's read-only editor never takes focus, so no hardware key reaches it, and an Android bridge without that capability remains open.",
    ),
  ),
];

module.exports = { scenes, dedicated, residuals };
