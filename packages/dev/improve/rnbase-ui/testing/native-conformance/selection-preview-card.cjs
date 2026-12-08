const root = "<PreviewCard.Root />";
const positioner = "<PreviewCard.Positioner /> › multiline inline trigger";
const detached = "preview-card/root/PreviewCardRoot.detached-triggers.test.tsx";
const rootFile = "preview-card/root/PreviewCardRoot.test.tsx";
const positionerFile = "preview-card/positioner/PreviewCardPositioner.test.tsx";
const triggerFile = "preview-card/trigger/PreviewCardTrigger.test.tsx";
const geometry = "preview-card-geometry.native.test.tsx";
const lifecycle = "preview-card-lifecycle.native.test.tsx";
const { preview: triggerWindowFocus } =
  require("#hover-trigger-window-return-observations").declarations;

const geometryTitles = [
  "positions the popup relative to the hovered line of a multiline trigger",
  "with delayed opening › uses the latest hovered line",
  "keeps the popup aligned after page scroll",
  "stays anchored to the opened line while already open",
  "re-anchors to a newly entered line while reopening during close transition",
  "positions the popup relative to the side-aligned rect when open is controlled",
  "clears hovered-line coords after close before controlled reopen of the same trigger",
  "ignores stale hovered coords when a controlled trigger switch reuses the popup",
  "uses the hovered line with a custom anchor in a clipped keepMounted portal",
  "positions the popup relative to the side-aligned rect when opened via focus",
  "clears hovered-line coords when opened via focus",
].map((name) => `${positioner} › ${name}`);

const detachedTitles = [
  "handle-backed root ownership › keeps a default-open root open while a detached trigger migrates after the initial commit",
  "multiple triggers within Root › should open again after escape when focusing another trigger",
  "multiple detached triggers › should reposition to a different trigger when reopened with keepMounted=true",
  "multiple detached triggers › opens immediately when entering trigger B during trigger A close transition",
  "multiple detached triggers › still respects trigger B open delay after trigger A close transition finishes",
  "multiple detached triggers › reopens immediately when re-hovering trigger A during its close transition",
  "multiple detached triggers › respects open delay on later same-trigger hovers after close lifecycle finishes",
].map((name) => `${root} › ${name}`);

const rootTitles = [
  "when using $name › dismissal › reopens on hover after Escape closes it",
  "nested preview card interactions › keeps the parent preview card open when press starts in nested popup and ends outside",
  "nested preview card interactions › race condition between close timers and hover-open logic › keeps the parent open and re-opens the child when re-entering after partial close",
  "nested preview card interactions › synchronized closing › parent popup closes as soon as the child popup closes",
  "popup tree membership › closes a nested preview card and its parent when the pointer leaves both",
  "popup tree membership › closes on leave after a nested preview card closes once its portal unmounted while open",
  "popup tree membership › closes on leave while a kept-mounted preview card nested in it is closed",
].map((name) => `${root} › ${name}`);

const dedicatedCases = {
  [positionerFile]: { [geometry]: geometryTitles },
  [detached]: { [lifecycle]: detachedTitles },
  [triggerFile]: { "hover-overlay-window-focus.native.test.tsx": [triggerWindowFocus.title] },
  [rootFile]: {
    "hover-overlay-close-ownership.native.test.tsx": [
      `${root} › close requests › reports the active trigger for an Escape close`,
    ],
    [lifecycle]: rootTitles,
  },
};

const residuals = {
  [positionerFile]: {
    "re-anchors to a newly entered line while reopening during close transition":
      "The renderer reverses a caller-retained native exit and checks new line geometry. The browser CSS transition is specific to web.",
    "positions the popup relative to the side-aligned rect when opened via focus":
      "The renderer delivers a focus event and verifies top placement. An installed Android app opens from Tab with the card 5 above the first of four lines (../device/popover-focus/lines.json, card-lines-focus). Unproven: that the installed check can fail. Its control changed the anchor width but not the y it reads.",
  },
  [detached]: {
    "keeps a default-open root open while a detached trigger migrates after the initial commit":
      "On the retained iPhone, a root-first Fabric commit migrated onto the original detached trigger before the first sampled microtask. The trigger, popup and handle stayed open through the 240 ms checkpoint with zero close requests. The rollback closed the missing-trigger control. The original ReactDOM microtask and passive-subscription order remains unobserved.",
    "opens immediately when entering trigger B during trigger A close transition":
      "Uses the supported native retained exit and measures the immediate handoff. Browser CSS animation playback is web-specific.",
    "still respects trigger B open delay after trigger A close transition finishes":
      "Completes the caller-retained native exit with actionsRef.unmount and checks both delay boundaries. Browser CSS animation completion is web-specific.",
    "reopens immediately when re-hovering trigger A during its close transition":
      "Reverses a caller-retained native exit. The browser CSS animation is web-specific.",
    "respects open delay on later same-trigger hovers after close lifecycle finishes":
      "Completes the caller-retained native exit and observes both delay boundaries. The browser CSS animation is web-specific.",
  },
};

const behaviorResiduals = Object.entries(dedicatedCases).flatMap(([file, mappings]) =>
  Object.values(mappings).flatMap((titles) =>
    titles.flatMap((title) => {
      const remaining = residuals[file]?.[title.split(" › ").at(-1)];
      return remaining ? [{ file: `src/${file}`, title, remaining }] : [];
    }),
  ),
);
dedicatedCases[detached][lifecycle] = detachedTitles.map((title) =>
  title ===
  `${root} › multiple triggers within Root › should open again after escape when focusing another trigger`
    ? {
        title,
        platformEvidence: {
          platform: "androidFabric",
          status: "passed",
          receipt: "../device/popover-focus/popover-focus.json",
          scene: "card-two-triggers",
        },
      }
    : title,
);

// Replayed on an installed Android app. See ../device/popover-focus/README.md.
const installedHover = (scene) => ({
  platform: "androidFabric",
  status: "passed",
  receipt: "../device/popover-focus/hover.json",
  scene,
});
dedicatedCases[rootFile][lifecycle] = rootTitles.map((title) => {
  const scene = {
    "reopens on hover after Escape closes it": "card-reopen",
    "keeps the parent preview card open when press starts in nested popup and ends outside":
      "card-nested-press",
  }[title.split(" › ").at(-1)];
  return scene ? { title, platformEvidence: installedHover(scene) } : title;
});
dedicatedCases[rootFile]["hover-overlay-close-ownership.native.test.tsx"] = dedicatedCases[
  rootFile
]["hover-overlay-close-ownership.native.test.tsx"].map((title) => ({
  title,
  platformEvidence: installedHover("card-escape"),
}));

// Wrapped-line geometry measured on an installed Android app (../device/popover-focus/lines.json).
for (const [file, mappings] of Object.entries(dedicatedCases)) {
  if (file !== positionerFile) continue;
  for (const entries of Object.values(mappings)) {
    for (const [index, entry] of entries.entries()) {
      const title = typeof entry === "string" ? entry : entry.title;
      const scene = {
        "keeps the popup aligned after page scroll": "card-lines-scroll",
        "clears hovered-line coords when opened via focus": "card-lines-hover-focus",
      }[title.split(" › ").at(-1)];
      if (scene) {
        entries[index] = {
          title,
          platformEvidence: {
            platform: "androidFabric",
            status: "passed",
            receipt: "../device/popover-focus/lines.json",
            scene,
          },
        };
      }
    }
  }
}

const nativeContracts = {
  [geometry]: {
    "inlineRect › clears stored coords on focus": 1,
    "inlineRect › creates inline middleware rects from the hovered line": 1,
    "inlineRect › uses the edge-aligned rect for left placements": 1,
    "inlineRect › uses the edge-aligned rect for right placements": 1,
    ...Object.fromEntries(
      [
        "falls back to the measured host when no text layout is available",
        "falls back to the measured host for a single line",
        "falls back to the measured host when text layout contains invalid metrics",
        "stays closed for a delivered touch pointer over wrapped text",
        "preserves an unrelated explicit anchor even when the trigger wraps",
      ].map((title) => [`${positioner} › ${title}`, 1]),
    ),
  },
};

behaviorResiduals.push({
  file: `src/${triggerFile}`,
  ...triggerWindowFocus,
});

module.exports = { dedicatedCases, behaviorResiduals, behaviorGaps: [], nativeContracts };
