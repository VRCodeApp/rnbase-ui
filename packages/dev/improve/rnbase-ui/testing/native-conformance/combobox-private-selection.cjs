const nativeModule = (path) => `../../../../../../../npm/@rnbase-ui/react/dist/native/${path}`;
const partsFile = "combobox/utils/parts.test.ts";
const pressFile = "combobox/utils/handleInputPress.test.ts";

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

const dedicatedCases = {
  [partsFile]: { [nativeFile]: partsTitles },
  [pressFile]: { [nativeFile]: [pressTitle] },
};

const behaviorResiduals = [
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
