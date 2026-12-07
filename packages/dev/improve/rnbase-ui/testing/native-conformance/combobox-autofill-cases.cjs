const nativeFile = "combobox-autofill.native.test.tsx";
const combobox = "combobox/root/ComboboxRoot.test.tsx";
const autocomplete = "autocomplete/root/AutocompleteRoot.test.tsx";
const createItems = "combobox/items/createItems.test.tsx";

const provider =
  "Android provider discovery, dataset selection, and dispatch through an installed Fabric app remain unverified.";
const hiddenInput =
  "The named HTML hidden input and its simulated change remain browser assertions.";

const comboboxSuite = "<Combobox.Root />";
const autocompleteSuite = "<Autocomplete.Root />";
const createItemsSuite = "Combobox.createItems › integration";

const lockTitles = ["inside Field", "outside Field"].flatMap((location) =>
  ["readOnly", "disabled"].map(
    (lock) => `${comboboxSuite} › ignores Android autofill when ${lock} ${location}`,
  ),
);

/** @type {[path: string, line: number, suite: string, name: string, html: string, variants?: string[]][]} */
const originals = [
  [
    combobox,
    1770,
    comboboxSuite + " › selection behavior › single",
    "should not auto-close during browser autofill",
    hiddenInput,
  ],
  [combobox, 4565, comboboxSuite, "should handle browser autofill", hiddenInput],
  [
    combobox,
    4600,
    comboboxSuite,
    "ignores hidden-input autofill when $lockState $label",
    "All four rows exercise registration removal and ignore a late Android event. The HTML hidden editor's value and lock attributes remain browser assertions.",
    lockTitles,
  ],
  [
    combobox,
    4663,
    comboboxSuite,
    "shows all items when opening after browser autofill",
    hiddenInput,
  ],
  [
    combobox,
    4702,
    comboboxSuite,
    "does not open or filter the popup on browser autofill with insertReplacementText",
    "The Android event carries the new spelling of the selected label. Firefox's visible-input InputEvent.insertReplacementText classification remains a browser assertion.",
    [`${comboboxSuite} › keeps the autofilled spelling without opening or filtering the popup`],
  ],
  [combobox, 4744, comboboxSuite, "should handle browser autofill with object values", hiddenInput],
  [
    combobox,
    4794,
    comboboxSuite,
    "should handle browser autofill with object values when autofill uses the label",
    hiddenInput,
  ],
  [
    combobox,
    4855,
    comboboxSuite,
    "matches browser autofill against an item rendered label for primitive values regardless of case",
    "The native list supplies the registered rendered label. A change on the HTML control and DOM-rendered label registration remain browser assertions.",
  ],
  [
    combobox,
    4891,
    comboboxSuite,
    "matches browser autofill by serialized value before an earlier rendered label",
    "The native list supplies the colliding label. The HTML control change and DOM registration order remain browser assertions.",
  ],
  [
    combobox,
    4927,
    comboboxSuite,
    "matches browser autofill when an earlier item has no rendered label",
    "The native registry can skip an empty label. The HTML control change and browser text extraction from an empty item remain browser assertions.",
  ],
  [
    combobox,
    4962,
    comboboxSuite,
    "matches browser autofill against an item rendered label when using the items prop",
    "The native list registers rendered labels after its closed mount. The HTML hidden control and DOM-rendered labels remain browser assertions.",
  ],
  [
    combobox,
    5005,
    comboboxSuite,
    "does not force-mount the list when autofill matches a serialized value with the items prop",
    "The renderer checks the list host is absent even in its hidden tree. The HTML document query remains a browser assertion.",
  ],
  [
    combobox,
    5043,
    comboboxSuite,
    "marks the field dirty and validates after successful autofill",
    "Native validation sees the committed value and the editor reports dirty state. The hidden HTML input and DOM data-dirty attribute remain browser assertions.",
  ],
  [
    combobox,
    5084,
    comboboxSuite,
    "does not update field state when autofill is canceled",
    "Canceling from the mounted popup editor preserves the native field error and dirty state. The HTML hidden input can receive autofill while the popup editor is absent. Android requires a mounted editor.",
  ],
  [
    combobox,
    5127,
    comboboxSuite,
    "does not mark the field dirty when input autofill is canceled",
    "Canceling from the mounted popup editor preserves pristine state. The HTML hidden input can receive autofill while the popup editor is absent. Android requires a mounted editor.",
  ],
  [
    combobox,
    14424,
    comboboxSuite + " › coverage edge cases",
    "ignores scalar browser autofill in multiple mode",
    hiddenInput,
  ],
  [
    combobox,
    14439,
    comboboxSuite + " › coverage edge cases",
    "ignores unmatched browser autofill in single mode",
    hiddenInput,
  ],
  [
    autocomplete,
    536,
    autocompleteSuite,
    "should handle browser autofill",
    "The mounted editor updates the native field with the autofilled scalar. The HTML Field hidden-control route remains a browser assertion.",
  ],
  [
    autocomplete,
    567,
    autocompleteSuite,
    "ignores hidden-input autofill when readOnly",
    "The native read-only editor releases its registration and rejects a late event. The HTML Field hidden-control route remains a browser assertion.",
  ],
  [
    autocomplete,
    699,
    autocompleteSuite,
    "ignores hidden-input autofill when disabled",
    "The native disabled editor releases its registration and rejects a late event. The HTML Field hidden-control route remains a browser assertion.",
  ],
  [
    createItems,
    1149,
    createItemsSuite,
    "matches browser autofill against %s",
    hiddenInput,
    ["the serialized derived value", "a derived label"].map(
      (label) => `${createItemsSuite} › matches browser autofill against ${label}`,
    ),
  ],
];

/** @type {Record<number, string | undefined>} */
const nativeNames = {
  4600: "ignores Android autofill when %s %s",
  4702: "keeps the autofilled spelling without opening or filtering the popup",
  4744: "should handle browser autofill with object values%s",
  4794: "should handle browser autofill with object values%s",
  5084: "%s",
  5127: "%s",
  567: "ignores hidden-input autofill when %s",
  699: "ignores hidden-input autofill when %s",
};

const installedScenes = {
  [combobox]: {
    1770: ["open-stays"],
    4600: [
      "combo-readOnly-field",
      "combo-readOnly-plain",
      "combo-disabled-field",
      "combo-disabled-plain",
    ],
    4702: ["replacement"],
    4744: ["object-value"],
    4794: ["object-label"],
    4855: ["rendered-case"],
    4891: ["serialized-first"],
    4927: ["empty-label"],
    4962: ["items-rendered"],
    5005: ["no-force-mount"],
    5043: ["field-dirty"],
    14424: ["multiple"],
    14439: ["unmatched"],
  },
  [createItems]: { 1149: ["derived-value", "derived-label"] },
  [autocomplete]: { 567: ["auto-readOnly"], 699: ["auto-disabled"] },
};

function installedPickerEvidence(file, line) {
  const scenes = installedScenes[file]?.[line];
  if (scenes) {
    return { receipt: "../device/combobox-autofill-android/observations.json", scenes };
  }
  const receipt = "../device/android-autofill-provider/combobox-list.json";
  if (file === autocomplete && line === 536) return { receipt, scene: "autocomplete" };
  if (file === combobox && line === 4565) return { receipt, scene: "combobox-selection" };
  if (file === combobox && line === 4663) return { receipt, scene: "combobox-list" };
}

function dedicated(file) {
  return {
    [nativeFile]: originals
      .filter(([path]) => path === file)
      .map(([, line, suite, name, , variants]) => {
        const title = `${suite} › ${name}`;
        const nativeName = nativeNames[line];
        const parameterTitles = variants ?? (nativeName ? [title] : undefined);
        const evidence = installedPickerEvidence(file, line);
        return {
          line,
          title,
          ...(evidence && {
            platformEvidence: {
              platform: "android-fabric-api-36",
              status: "passed",
              ...evidence,
            },
          }),
          ...(nativeName && { nativeTitle: `${suite} › ${nativeName}` }),
          ...(parameterTitles && { parameterTitles: () => parameterTitles }),
        };
      }),
  };
}

const declarations = originals.map(([path, , suite, name]) => ({
  file: `src/${path}`,
  title: `${suite} › ${name}`,
}));
const residuals = originals.flatMap(([path, line, , , html], index) =>
  installedPickerEvidence(path, line)
    ? []
    : [{ ...declarations[index], remaining: `${html} ${provider}` }],
);

const nativeContracts = {
  [nativeFile]: {
    ...Object.fromEntries(
      [
        "discards an unmatched fill before an unrelated list mounts",
        "preserves controlled selection and open state until their owners update them",
        "keeps a closed popup editor unregistered",
        "leaves ordinary typing and paste on the input-change path",
        "keeps the stock TextInput when the bridge is unavailable or the input does not opt in",
      ].map((title) => [`${comboboxSuite} › ${title}`, 1]),
    ),
    [`${autocompleteSuite} › keeps the field pristine when the autofilled input value is canceled`]: 1,
  },
};

module.exports = { dedicated, declarations, residuals, nativeContracts };
