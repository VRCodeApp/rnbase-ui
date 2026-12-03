const nativeModule = (path) => `../../../../../../../npm/@rnbase-ui/react/dist/native/${path}`;
const partsFile = "combobox/utils/parts.test.ts";
const pressFile = "combobox/utils/handleInputPress.test.ts";
const storeFile = "combobox/store.test.tsx";

const contextModules = [
  "root/ComboboxRootContext",
  "portal/ComboboxPortalContext",
  "item/ComboboxItemContext",
  "group/ComboboxGroupContext",
  "positioner/ComboboxPositionerContext",
];

const behaviorCases = {
  ...Object.fromEntries(
    contextModules.map((module) => [
      `combobox/${module}.test.tsx`,
      {
        coverageScope: "native-internal",
        importReplacements: {
          [`./${module.split("/").at(-1)}`]: nativeModule(`combobox/${module}.js`),
        },
      },
    ]),
  ),
  "combobox/root/utils/index.test.ts": {
    coverageScope: "native-internal",
    importReplacements: {
      "../../../internals/filter": nativeModule("internals/filter.js"),
      "./index": nativeModule("combobox/root/utils/index.js"),
    },
  },
  [partsFile]: {
    coverageScope: "native-internal",
    only: ["Combobox part utilities › returns no index after removing the only chip"],
    importReplacements: { "./parts": nativeModule("combobox/utils/parts.native.js") },
  },
};

const nativeFile = "combobox-private-parts.native.test.tsx";
const partsTitles = [
  "Combobox part utilities › does nothing when the highlighted item is not rendered",
  "Combobox part utilities › clicks the rendered highlighted item with the originating event",
];
const pressTitle = "handleInputPress › handles an event whose target is not an Element";

const storeSuite = "combobox store synchronization";
const anchorTitle = `${storeSuite} › interaction anchor › follows the input, and returns to it after a trigger press or a change of open state`;
const hydrationTitle = `${storeSuite} › keeps form value ownership across hydration`;
const storeTitles = [
  "publishes an inline transition in a single store transaction",
  "settles inputOwnsFormValue through the useStore path when inline is set",
  "exposes real commands to a descendant ref callback on the first commit",
  "gives form value ownership to the hidden input when the input is inside the popup",
].map((title) => `${storeSuite} › ${title}`);
storeTitles.push(hydrationTitle, anchorTitle);

const dedicatedCases = {
  [storeFile]: { "combobox-private-store.native.test.tsx": storeTitles },
  [partsFile]: { [nativeFile]: partsTitles },
  [pressFile]: { [nativeFile]: [pressTitle] },
};

const behaviorResiduals = [
  {
    file: `src/${storeFile}`,
    title: storeTitles[2],
    remaining:
      "The installed native trigger handler receives ArrowDown from its host ref callback before ancestor layout effects. The opening command carries the originating event. The browser dispatches a DOM KeyboardEvent while this fixture calls the native host prop at the same commit phase.",
  },
  {
    file: `src/${storeFile}`,
    title: storeTitles[3],
    remaining:
      "StrictMode ref replay leaves the unnamed popup editor and one native Form registry entry owned by the root's trigger. That entry survives popup editor detach and reattach. The original counts an aria-hidden HTML input in the document.",
  },
  {
    file: `src/${storeFile}`,
    title: hydrationTitle,
    remaining:
      "The React server prepares one named external Autocomplete editor. A fresh native mount registers that stock editor as the sole Form owner and submits its latest value. The named HTML input count and same-tree browser hydration remain browser-specific.",
  },
  {
    file: `src/${storeFile}`,
    title: anchorTitle,
    remaining:
      "Observes the native input host's identity in the store on mount, open, close, and re-open after clearPositioning. The native renderer delivers press and Escape rather than browser mouse dispatch and physical input.",
  },
  {
    file: `src/${partsFile}`,
    title: partsTitles[1],
    remaining:
      "The registered native item receives the exact originating Enter payload and selects once. The native adapter carries provenance directly without the web helper's transient selection-event ref and HTMLElement click.",
  },
  {
    file: `src/${pressFile}`,
    title: pressTitle,
    remaining:
      "A numeric native host target focuses the stored input once and leaves a closed popup closed. The browser prevents the DOM pointer default for a Text node. The native handler has no such default to cancel.",
  },
];

function privateComboboxDisposition(file, title) {
  const cases = dedicatedCases[file.replace(/^src\//, "")];
  if (cases && Object.values(cases).some((titles) => titles.includes(title))) {
    return { coverageScope: "native-internal" };
  }
  return undefined;
}

module.exports = { behaviorCases, behaviorResiduals, dedicatedCases, privateComboboxDisposition };
