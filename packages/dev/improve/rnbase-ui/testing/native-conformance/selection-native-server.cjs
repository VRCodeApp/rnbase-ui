const value = "<Slider.Value /> › server-side rendering";
const thumb = "<Slider.Thumb />";
const combobox = "<Combobox.Root /> › server-side rendering";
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

module.exports = {
  dedicatedCases: {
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
      ],
    },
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
