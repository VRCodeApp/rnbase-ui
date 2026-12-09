// Rows an installed Android app replays with a failing control. Each was partial for evidence that
// the replay now supplies, so its residual no longer applies. See ../device/dialog-toast.
const popup = "src/dialog/popup/DialogPopup.test.tsx";
const root = "src/dialog/root/DialogRoot.test.tsx";
const toastRoot = "src/toast/root/ToastRoot.test.tsx";
const viewport = "src/toast/viewport/ToastViewport.test.tsx";
const each = (prefix) => ["contained", "detached", "multi"].map((kind) => `${prefix}-${kind}`);

const installedDialogToastRows = [
  [popup, 107, ["dialog-final-false-modal"]],
  [popup, 125, ["dialog-final-false-nonmodal"]],
  [popup, 167, ["dialog-contents-initial"]],
  [
    popup,
    367,
    [
      "dialog-return-select",
      "dialog-return-menu",
      "dialog-return-select-keep",
      "dialog-return-menu-unfocused",
    ],
  ],
  [popup, 399, ["dialog-no-default-popover-return"]],
  [root, 1185, each("dialog-remove")],
  [root, 1472, ["dialog-sibling-remount"]],
  [root, 1506, ["dialog-popover-after-nested"]],
  [root, 2125, ["dialog-scroll-trap"]],
  [root, 2173, ["dialog-confirm-return"]],
  [root, 2245, ["dialog-no-nonmodal-leak"]],
  [toastRoot, 648, ["toast-index-key-focus"]],
  [toastRoot, 737, ["toast-portal-escape"]],
  [viewport, 503, ["toast-f6-nowhere"]],
  [viewport, 1262, ["toast-blur-focus-timer"]],
  [viewport, 1390, ["toast-window-resume"]],
  [viewport, 1456, ["toast-hover-blur-leave"]],
  [viewport, 1505, ["toast-viewport-blur-window"]],
  [viewport, 1643, ["toast-skip-exiting"]],
  [viewport, 1680, ["toast-limit-zero-return"]],
  [viewport, 1705, ["toast-close-all-return"]],
  [viewport, 1813, ["toast-onclose-replacement"]],
].map(([file, line, scenes]) => ({
  file,
  line,
  platformEvidence: {
    platform: "androidFabric",
    status: "passed",
    receipt: "../device/dialog-toast/dialog-toast.json",
    scenes,
  },
}));

// DialogPopup.test.tsx:193 cycles Tab on both platforms. See ../device/dialog-tab-trap-ios.
installedDialogToastRows.push({
  file: popup,
  line: 193,
  platformEvidence: {
    platform: "androidFabric",
    status: "passed",
    receipt: "../device/dialog-toast/dialog-toast.json",
    scenes: ["dialog-contents-trap"],
    ios: {
      status: "passed",
      receipt: "../device/dialog-tab-trap-ios/dialog-tab-trap-ios.json",
      scenes: ["button"],
    },
  },
});

installedDialogToastRows.push({
  file: toastRoot,
  line: 1454,
  platformEvidence: {
    platform: "androidFabric",
    status: "passed",
    receipt: "../device/dialog-toast/toast-swipe-ignore.json",
    scenes: ["toast-swipe-ignore"],
    ios: {
      status: "passed",
      receipt: "../device/toast-swipe-ignore-ios/observations.json",
    },
  },
});

// FloatingFocusManager rows that need the installed app's Android focus and Escape key. The
// package packed for them includes two port fixes the earlier replays could not reach.
installedDialogToastRows.push(
  ...[
    ["focus/FloatingFocusManager", 2270, ["floating-hover-esc-return"]],
    ["focus/FloatingFocusManager", 2289, ["floating-hover-no-reopen"]],
    ["focus/FloatingFocusManager", 2409, ["floating-restore-removed"]],
    ["focus/FloatingFocusManager", 2671, ["floating-last-connected"]],
    ["interactions/useFocus", 17, ["floating-use-focus-17"]],
    ["interactions/useHoverTriggerInteraction", 365, ["floating-use-hover-365"]],
    ["interactions/useHoverTriggerInteraction", 475, ["floating-use-hover-475"]],
    ["interactions/useHoverTriggerInteraction", 512, ["floating-use-hover-512"]],
    ["interactions/useHoverTriggerInteraction", 541, ["floating-use-hover-541"]],
  ].map(([name, line, scenes]) => ({
    file: `src/utils/popups/${name}.test.tsx`,
    line,
    platformEvidence: {
      platform: "androidFabric",
      status: "passed",
      receipt: "../device/dialog-toast/floating-focus.json",
      scenes,
    },
  })),
);

installedDialogToastRows.push(
  ...[
    [toastRoot, 1245, ["toast-secondary-swipe"]],
    [viewport, 641, ["toast-hover-leave-focused"]],
    [viewport, 905, ["toast-onfocus-redirect"]],
    [viewport, 934, ["toast-onfocus-closes-last"]],
    [viewport, 1355, ["toast-tab-disabled-origin"]],
    [viewport, 1923, ["toast-hover-window-regain"]],
    [viewport, 1975, ["toast-escape-limited-next"]],
    [viewport, 2017, ["toast-escape-onclose-closes"]],
    [viewport, 2063, ["toast-escape-onclose-adds"]],
  ].map(([file, line, scenes]) => ({
    file,
    line,
    platformEvidence: {
      platform: "androidFabric",
      status: "passed",
      receipt: "../device/dialog-toast/toast-extra.json",
      scenes,
    },
  })),
);

module.exports = { installedDialogToastRows };
