const value = "<Slider.Value /> › server-side rendering";
const thumb = "<Slider.Thumb />";
const combobox = "<Combobox.Root /> › server-side rendering";
const externalWindowLabel =
  "Combobox.createItems › integration › resolves a server-rendered defaultValue label from the external window";
const locale = [
  `${value} › hydrates directly inside Root without a mismatch, then uses the runtime locale`,
  `${value} › hydrates inside a Suspense boundary without a mismatch, then uses the runtime locale`,
];
const thumbText = `${thumb} › ARIA attributes › formats aria-valuetext with en-US until hydrated, then with the runtime locale`;
const positions = [
  `${thumb} › server-side rendering › single thumb`,
  `${thumb} › server-side rendering › multiple thumbs`,
];
const cancellation = `${thumb} › prop: thumbAlignment › disconnects its ResizeObserver when the slider unmounts during the mount measurement`;

const sliderValue = "slider/value/SliderValue.test.tsx";
const sliderThumb = "slider/thumb/SliderThumb.test.tsx";
const fieldRoot = "field/root/FieldRoot.test.tsx";
const fieldControl = "field/control/FieldControl.test.tsx";
const fieldAutofocus =
  "<Field.Control /> › should sync focused state when autoFocus is used with SSR";
const checkboxRoot = "checkbox/root/CheckboxRoot.test.tsx";
const fieldLabelCases = [
  "<Field.Root /> › does not set `aria-labelledby` during SSR when Field.Label is absent",
  "<Field.Root /> › keeps `aria-labelledby` valid when toggling from Checkbox.Root to Select.Root after hydration",
  "<Field.Root /> › removes `aria-labelledby` when Field.Label is removed after hydration",
];
const checkboxGroup = "checkbox-group/CheckboxGroup.test.tsx";
const checkboxGroupIds =
  "<CheckboxGroup /> › Field.Label › keeps checkbox ids unique in a shared Field.Root during SSR (nativeButton=%s)";
const checkboxLabel =
  "<Checkbox.Root /> › id › defers an explicit id until hydration but keeps Field.Label associated during SSR (nativeButton=%s)";
const fieldCheckboxFixture = "field-checkbox-server.native.test.tsx";

module.exports = {
  dedicatedCases: {
    "combobox/items/createItems.test.tsx": {
      "combobox-server-accessibility.native.test.tsx": [externalWindowLabel],
    },
    [sliderValue]: { "slider-server.native.test.tsx": locale },
    "slider/root/SliderRoot.test.tsx": {
      "slider-server.native.test.tsx": [
        "<Slider.Root /> › server-side rendering › does not link Slider.Label before hydration",
      ],
    },
    [sliderThumb]: {
      "slider-server.native.test.tsx": [thumbText, ...positions],
      "slider-measurement-cancellation.native.test.tsx": [cancellation],
    },
    "combobox/root/ComboboxRoot.test.tsx": {
      "combobox-server-accessibility.native.test.tsx": [
        `${combobox} › sets combobox aria attributes on the input`,
        `${combobox} › sets combobox aria attributes on the trigger when input is inside popup`,
        `${combobox} › does not link Combobox.Label to trigger before hydration`,
      ],
    },
    [fieldRoot]: { [fieldCheckboxFixture]: fieldLabelCases },
    "select/root/SelectRoot.test.tsx": {
      [fieldCheckboxFixture]: [
        "<Select.Root /> › server-side rendering › does not link Select.Label before hydration",
      ],
    },
    [fieldControl]: { "field-server-autofocus.native.test.tsx": [fieldAutofocus] },
    [checkboxGroup]: { [fieldCheckboxFixture]: [checkboxGroupIds] },
    [checkboxRoot]: { [fieldCheckboxFixture]: [checkboxLabel] },
  },
  behaviorGaps: [
    {
      file: `src/${sliderThumb}`,
      title: `${thumb} › server-side rendering › renders the inline pre-hydration script for edge-aligned thumbs`,
      status: "browser-only",
      reason: "Asserts that the edge-aligned thumb emits an HTML script before browser hydration.",
    },
    {
      file: `src/${sliderThumb}`,
      title: `${thumb} › server-side rendering › renders a single pre-hydration script with the last thumb`,
      status: "browser-only",
      reason: "Asserts that the final thumb contains the single inline script in the server DOM.",
    },
  ],
  behaviorResiduals: [
    {
      file: "src/combobox/items/createItems.test.tsx",
      title: externalWindowLabel,
      remaining:
        "The React server dispatcher resolves the selected label for the native editor, and a fresh stock TextInput displays it. The original reads the value of an HTML input parsed from the server response.",
    },
    {
      file: `src/${checkboxGroup}`,
      title: checkboxGroupIds,
      remaining:
        "Both server-rendered nativeButton variants give the label, parent checkbox and two child actions four distinct IDs. The browser also counts three hidden input IDs when nativeButton is false.",
    },
    {
      file: `src/${fieldControl}`,
      title: fieldAutofocus,
      remaining:
        "React server rendering exposes the native autoFocus prop. A fresh native mount covers focus state from initial TextInput registration and from a delivered focus event. The HTML autofocus attribute, browser focus before hydration, and hydration of the same focused DOM node remain browser-specific.",
    },
    ...fieldLabelCases.slice(1).map((title) => ({
      file: `src/${fieldRoot}`,
      title,
      remaining:
        "The native server render and fresh mount cover the corresponding accessibility links and live control or label changes. The original hydrates the same browser tree.",
    })),
    {
      file: `src/${checkboxRoot}`,
      title: checkboxLabel,
      remaining:
        "Both nativeButton variants defer the explicit ID on the server and link to the mounted label. The native label registers after mount, so the server props carry no label link. The original checks HTML label-for linkage to the hidden input or button before hydrating the same tree.",
    },
    ...[...locale.map((title) => [sliderValue, title]), [sliderThumb, thumbText]].map(
      ([file, title]) => ({
        file: `src/${file}`,
        title,
        remaining:
          "The native server render uses en-US and a fresh native mount uses the runtime locale. The original also hydrates the same server tree.",
      }),
    ),
    ...positions.map((title) => ({
      file: `src/${sliderThumb}`,
      title,
      remaining:
        "The server and fresh native hosts expose the expected logical start percentages. The original inspects the browser's resolved pixel coordinates.",
    })),
    {
      file: `src/${sliderThumb}`,
      title: cancellation,
      remaining:
        "The renderer unmounts on the measured indicator commit and verifies that delayed native layout callbacks cannot re-show it. There is no DOM ResizeObserver on this native path.",
    },
  ],
};
