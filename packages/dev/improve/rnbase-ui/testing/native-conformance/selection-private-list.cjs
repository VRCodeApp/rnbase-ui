const separatorFile = "utils/listbox-separator/ListboxSeparator.test.tsx";
const typeaheadFile = "utils/popups/interactions/useTypeahead.test.tsx";
const webkitFile = "utils/popups/interactions/useListNavigation.webkit.test.tsx";
const nativeSeparator =
  "../node_modules/@rnbase-ui/react/dist/native/utils/listbox-separator/ListboxSeparator.js";

const separatorTitles = {
  "<ListboxSeparator /> › prop: orientation › sets data-orientation to $orientation": [
    "horizontal",
    "vertical",
  ].map(
    (orientation) =>
      `<ListboxSeparator /> › prop: orientation › sets data-orientation to ${orientation}`,
  ),
  "<ListboxSeparator /> › %s › exposes the listbox separator behavior": [
    "Autocomplete",
    "Combobox",
    "Select",
  ].map(
    (name) => `<ListboxSeparator /> › ${name}.Separator › exposes the listbox separator behavior`,
  ),
};

const behaviorCases = {
  [separatorFile]: {
    importReplacements: { "./ListboxSeparator": nativeSeparator },
    coverageScope: "native-internal",
    exactParameterTitles: (_node, title) => separatorTitles[title] ?? [title],
  },
};

const typeaheadTitles = [
  "passes the matching keydown event to onMatch",
  "rapidly focuses list items when they start with the same letter",
  "bails out of rapid focus of first letter if the list contains a string that starts with two of the same letter",
  "starts from the current activeIndex and correctly loops (strict: %s)",
  "capslock characters continue to match",
  "does not depend on locale-sensitive lowercasing",
  "matches when focus is within reference",
  "matches when focus is within floating",
  "onTyping is called with typing activity",
  "onTyping is called when the popup closes without moving focus",
  "skips hidden items when matching with elementsRef",
  "does not let hidden double-letter items block rapid cycling with elementsRef",
  "skips visibility:hidden items when matching with elementsRef",
].map((title) => `useTypeahead › ${title}`);

const dedicatedCases = {
  [typeaheadFile]: { "private-typeahead.native.test.tsx": typeaheadTitles },
};

const typeaheadFocus =
  "The renderer delivers input to the relevant native host and checks the matching item. OS focus ownership and hardware event routing require a device.";
const behaviorResiduals = [
  [
    "capslock characters continue to match",
    "Checks that CapsLock is ignored and an uppercase native character matches. Physical modifier state is a device observation.",
  ],
  ["matches when focus is within reference", typeaheadFocus],
  ["matches when focus is within floating", typeaheadFocus],
  [
    "skips visibility:hidden items when matching with elementsRef",
    "Checks a registered hidden native item that still has a layout slot. React Native styles do not have CSS visibility semantics.",
  ],
].map(([title, remaining]) => ({
  file: `src/${typeaheadFile}`,
  title: `useTypeahead › ${title}`,
  remaining,
}));

function privateListDisposition(file, title) {
  if (file === `src/${webkitFile}`) {
    return {
      status: "browser-only",
      reason:
        "The WebKit fixture supplies stationary browser pointer events over a scrollable DOM popup and checks its WebKit modality guard. Native pointer delivery and ScrollView have a separate host event path.",
    };
  }
  if (file === `src/${typeaheadFile}` && typeaheadTitles.includes(title)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: title.includes("%s")
        ? [false, true].map((strict) => title.replace("%s", String(strict)))
        : [title],
    };
  }
  return undefined;
}

function privateListApiImport(file, fixture, importPath) {
  return file === `src/${separatorFile}` &&
    fixture === "ListboxSeparator" &&
    importPath === "./ListboxSeparator"
    ? nativeSeparator
    : undefined;
}

module.exports = {
  behaviorCases,
  behaviorResiduals,
  dedicatedCases,
  privateListApiImport,
  privateListDisposition,
};
