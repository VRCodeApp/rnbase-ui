// DialogRoot rows that installed Android and iPhone apps replay with failing controls. See
// ../device/dialog-completion.
const installedDialogCompletionRows = [
  [705, "drag"],
  [1267, "restart"],
  [1338, "dismiss"],
].map(([line, scene]) => ({
  file: "src/dialog/root/DialogRoot.test.tsx",
  line,
  platformEvidence: {
    platform: "androidFabric",
    status: "passed",
    receipt: "../device/dialog-completion/dialog-completion.json",
    scenes: ["contained", "detached", "multi"].map((kind) => `${scene}:${kind}`),
    ios: { status: "passed", receipt: "../device/dialog-completion/dialog-completion.json" },
  },
}));

module.exports = { installedDialogCompletionRows };
