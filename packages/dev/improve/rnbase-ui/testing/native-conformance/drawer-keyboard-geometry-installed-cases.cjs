// DrawerVirtualKeyboardProvider rows that installed apps replay with failing controls. Line 4851
// is the upstream suite's Android rotation case. See ../device/drawer-keyboard-geometry.
const receipt = "../device/drawer-keyboard-geometry/drawer-keyboard-geometry.json";
const installedDrawerKeyboardGeometryRows = [
  [2794, "settle", true],
  [4851, "rotate", false],
].map(([line, scene, ios]) => ({
  file: "src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx",
  line,
  platformEvidence: {
    platform: "androidFabric",
    status: "passed",
    receipt,
    scenes: [scene],
    ...(ios ? { ios: { status: "passed", receipt } } : {}),
  },
}));

module.exports = { installedDrawerKeyboardGeometryRows };
