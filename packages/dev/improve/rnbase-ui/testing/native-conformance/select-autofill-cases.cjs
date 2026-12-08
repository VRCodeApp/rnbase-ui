const file = "select/root/SelectRoot.test.tsx";
const fixture = "select-autofill.native.test.tsx";
const suite = "<Select.Root />";
const nativeSuite = `${suite} › Android list autofill`;

const cases = [
  [
    1256,
    "should handle browser autofill",
    "Android selects the advertised option index while the popup is closed. The HTML control name and simulated text change are browser assertions.",
  ],
  [
    1289,
    "ignores browser autofill in multiple mode",
    "Android gates the target to AUTOFILL_TYPE_NONE and ignores a single-index list dataset. The HTML scalar change is browser-specific.",
  ],
  [
    1318,
    "leaves the value untouched when autofill matches no item",
    "The Android target rejects out-of-range indexes and the renderer drops an identity absent from the catalog. Browser text mismatch is a separate assertion.",
  ],
  [
    1377,
    "should pass autoComplete to the hidden input",
    "The Android ViewStructure exposes the configured Android hint. The HTML input name and autocomplete attributes remain browser assertions.",
  ],
  [
    1399,
    "should handle browser autofill with object values",
    "The Android index maps to the configured object's stable identity. The HTML control's serialized text match remains browser-specific.",
  ],
  [
    1447,
    "should handle browser autofill with object values when autofill uses the label",
    "Android advertises the label corresponding to the object identity. A provider interprets the label and supplies an index. HTML text matching remains browser-specific.",
  ],
  [
    1499,
    "matches browser autofill against an item rendered label for primitive values regardless of case",
    "The Android catalog advertises the configured label and the indexed delivery selects the corresponding value. The JVM rejects scalar text, including lowercase rendered labels. Case-insensitive matching against rendered text remains browser-only.",
  ],
  [
    1532,
    "matches browser autofill by serialized value before an earlier rendered label",
    "The advertised index resolves to its stable value even when an earlier option's label collides. The browser's scalar serialized-value precedence remains browser-only.",
  ],
  [
    1568,
    "matches browser autofill when an earlier item has no rendered label",
    "The Android catalog falls back to the earlier option's identity for its label and can address the later option. Searching rendered HTML labels remains browser-only.",
  ],
  [
    1601,
    "marks the field dirty and validates after successful autofill",
    "The packed Android renderer validates the committed value once and sets dirty state. The triggering HTML input change remains browser-specific.",
  ],
  [
    1640,
    "does not update field state when autofill is canceled",
    "React cancels the attempted update before validation or error clearing. The triggering HTML input change remains browser-specific.",
  ],
  [
    1842,
    "ignores hidden-input autofill when $lockState $label",
    "All four rows verify an inactive Android target and a queued event guard. The empty HTML input and its simulated change remain browser assertions.",
  ],
];

const installedProviderLines = new Set([1256, 1377, 1399, 1447, 1601, 1640]);
// Rows whose every native assertion an installed provider replay covers.
const installedScenes = new Map([
  [1289, ["select-ignored", "multiple"]],
  [1318, ["select-ignored", "unmatched"]],
  [1601, ["select-field", "field"]],
  [1640, ["select-field", "veto"]],
]);

const parameterTitles = {
  1399: [`${nativeSuite} › should handle browser autofill with object values`],
  1447: [
    `${nativeSuite} › should handle browser autofill with object values when autofill uses the label`,
  ],
  1842: ["inside Field", "outside Field"].flatMap((location) =>
    ["readOnly", "disabled"].map(
      (lock) => `${nativeSuite} › ignores hidden-input autofill when ${lock} ${location}`,
    ),
  ),
};

const nativeTitles = {
  1399: "should handle browser autofill with object values%s",
  1447: "should handle browser autofill with object values%s",
  1842: "ignores hidden-input autofill when %s %s",
};

module.exports = {
  file,
  declarations: cases.map(([, name]) => ({ file: `src/${file}`, title: `${suite} › ${name}` })),
  dedicated: {
    [fixture]: cases.map(([line, name]) => ({
      line,
      title: `${suite} › ${name}`,
      nativeTitle: `${nativeSuite} › ${nativeTitles[line] ?? name}`,
      ...(installedScenes.has(line) && {
        platformEvidence: {
          platform: "android-fabric-api-36",
          status: "passed",
          receipt: `../device/android-autofill-provider/${installedScenes.get(line)[0]}.json`,
          scene: installedScenes.get(line)[1],
        },
      }),
      ...(parameterTitles[line] && { parameterTitles: () => parameterTitles[line] }),
    })),
  },
  residuals: cases
    .filter(([line]) => !installedScenes.has(line))
    .map(([line, name, remaining]) => ({
      file: `src/${file}`,
      title: `${suite} › ${name}`,
      remaining: installedProviderLines.has(line)
        ? `${remaining} An installed API 36 Fabric app received an index from the Android system dataset picker.`
        : `${remaining} Provider discovery, dataset selection, and installed Fabric delivery remain unverified.`,
    })),
  nativeContracts: {
    [fixture]: {
      [`${nativeSuite} › keeps controlled value and Field state until the owner commits`]: 1,
      [`${nativeSuite} › retires a previous catalog without replacing the public trigger`]: 1,
      [`${nativeSuite} › excludes catalog-disabled choices and rejects ambiguous identities`]: 1,
      [`${suite} › keeps ordinary focus, keyboard, press and item selection independent of autofill`]: 1,
      [`${suite} › keeps an unconfigured or custom-rendered trigger on its ordinary host`]: 1,
    },
  },
};
