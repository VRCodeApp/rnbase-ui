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
      "The original asserts the CSS animationend event with keepMounted. The packed iPhone trial samples the fade, observes native Animated completion, and checks the original connected host afterward. Browser CSS and DOM event delivery remain outside the replay.",
    ],
    [
      191,
      animation("Checkbox", "triggers enter animation via data-starting-style when mounting"),
      `${entryResidual} The original assertion that opening never calls element.getAnimations is also browser-specific.`,
    ],
    [
      255,
      animation("Checkbox", "applies data-ending-style before unmount"),
      "The renderer checks the native ending attribute. The iPhone replay observes the retained tag, a fading frame and the later Fabric removal. The immediate DOM attribute query following fireEvent.click and CSS keyframe discovery remain browser coverage.",
    ],
    [
      302,
      animation(
        "Checkbox",
        "removes all indicators in a single commit when multiple checkboxes are unchecked",
      ),
      "The installed Fabric replay reads connectivity for all ten original hosts in each React Profiler commit and calibrates partial removal with one delayed animation. The browser CSS keyframes and DOM query inside the original Profiler remain browser coverage.",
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
      { [fixture]: rows.map(([line, title]) => (file === checkbox ? { line, title } : title)) },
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
