const suite = "<Combobox.Root /> › ";
const reopening = "reopening during the close animation › ";
const multiple = "prop: multiple › ";

/** Upstream title to the installed scene that replays it. */
const scenes = Object.fromEntries(
  [
    [
      "input inside popup composition › preserves a typed query when input reopens single-select during the close animation",
      "typed-query",
    ],
    [
      reopening +
        "shows every item when a controlled reopen interrupts a canceled mirrored-selection clear",
      "mirrored-clear",
    ],
    [
      reopening + "keeps the typed filter when items change afterwards (input outside popup)",
      "refetch",
    ],
    [
      reopening + "keeps filtering when typing reopens the popup (input outside popup)",
      "typing-reopens",
    ],
    [
      reopening +
        "does not re-emit a clear when closing again without typing (multiple, input outside popup)",
      "multiple-reclose",
    ],
    [
      reopening + "keeps a keystroke typed into an empty input when items refresh synchronously",
      "sync-refresh",
    ],
    [
      reopening + "releases the frozen query when controlled open reopens the popup",
      "controlled-reopen",
    ],
    [
      reopening +
        "opens blank when the input only mirrors the selection (single, input inside popup)",
      "mirrored-blank",
    ],
    [
      reopening +
        "keeps an input value set in the same batch as a controlled reopen (input inside popup)",
      "preset",
    ],
    [reopening + "shows every item when selection reopens the popup", "selection-reopens"],
    [
      multiple +
        'clears the pending filter with the "input-clear" reason when reopening interrupts the close animation',
      "pending-clear",
    ],
    [
      multiple +
        "releases the frozen query when reopening during the close animation with the input outside the popup",
      "outside-release",
    ],
    [
      multiple +
        "keeps filtered popup content stable when input changes during the close animation",
      "stable-content",
    ],
    [
      multiple + "clears the deferred popup input when reopening during close animation",
      "deferred-clear",
    ],
    [
      multiple +
        "does not emit another clear when controlled input is already empty on interrupted close",
      "controlled-empty",
    ],
  ].map(([title, scene]) => [suite + title, scene]),
);

/** Attaches the installed receipt to a dedicated title that has one. */
function dedicated(title) {
  const scene = scenes[title];
  return scene
    ? {
        title,
        platformEvidence: {
          platform: "android-fabric-api-36",
          status: "passed",
          receipt: "../device/combobox-reopen-android/observations.json",
          scene,
        },
      }
    : title;
}

module.exports = { scenes, dedicated };
