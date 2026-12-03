// The original Guidepup specs live in the integration lane. These controls exercise the
// public native renderer contracts without assigning speech coverage to the native suite.
const suite = "screen-reader fixture renderer controls";
module.exports = {
  nativeContracts: {
    "screen-reader-device-controls.native.test.tsx": {
      [`${suite} › replays the Actions navigation and filtering after %s (%i)`]: 6,
      [`${suite} › replays the nested navigation loop and restores the parent editor`]: 1,
      [`${suite} › exposes the Fuji label and radio role on the selected option`]: 1,
    },
  },
};
