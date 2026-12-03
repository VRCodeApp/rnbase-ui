const checkbox = "checkbox/indicator/CheckboxIndicator.test.tsx";
const radio = "radio/indicator/RadioIndicator.test.tsx";
const fixture = "choice-indicator-animation.native.test.tsx";
const withPart = (part, title) => `<${part}.Indicator /> › ${title}`;
const animation = (part, title) => withPart(part, `animations › ${title}`);

const keepMountedResidual =
  "Native Animated reports finished and reaches opacity zero while the same keepMounted host remains. CSS keyframes and the DOM animationend event remain browser-specific. OS paint was not measured.";
const entryResidual =
  "The starting state is committed and native Animated reports completion at opacity one. The CSS opacity transition and DOM transitionend remain browser-specific. OS paint was not measured.";
const exitResidual =
  "The renderer observes the ending state on the original host and detaches it after native Animated reports completion. CSS keyframe execution and OS paint remain separate.";

const originals = {
  [checkbox]: [
    [
      131,
      withPart("Checkbox", "should remove the indicator when the animation finishes"),
      keepMountedResidual,
    ],
    [
      191,
      animation("Checkbox", "triggers enter animation via data-starting-style when mounting"),
      `${entryResidual} The original assertion that opening never calls element.getAnimations is also browser-specific.`,
    ],
    [255, animation("Checkbox", "applies data-ending-style before unmount"), exitResidual],
    [
      302,
      animation(
        "Checkbox",
        "removes all indicators in a single commit when multiple checkboxes are unchecked",
      ),
      "Ten real native Animated completions detach all ten hosts in one renderer commit. Browser CSS keyframes, the DOM host-count probe, and OS paint remain separate.",
    ],
  ],
  [radio]: [
    [
      57,
      withPart("Radio", "should remove the indicator when the animation finishes"),
      keepMountedResidual,
    ],
    [
      123,
      animation("Radio", "triggers enter animation via data-starting-style when mounting"),
      entryResidual,
    ],
    [182, animation("Radio", "applies data-ending-style before unmount"), exitResidual],
  ],
};

module.exports = {
  dedicatedCases: Object.fromEntries(
    Object.entries(originals).map(([file, rows]) => [
      file,
      { [fixture]: rows.map(([, title]) => title) },
    ]),
  ),
  behaviorResiduals: Object.entries(originals).flatMap(([file, rows]) =>
    rows.map(([line, title, remaining]) => ({ file: `src/${file}`, line, title, remaining })),
  ),
  nativeContracts: {
    [fixture]: {
      "keeps an entering indicator animating after its starting state clears": 1,
      "cancels an interrupted %s indicator exit": 2,
    },
  },
};
