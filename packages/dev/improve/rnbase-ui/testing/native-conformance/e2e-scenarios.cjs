module.exports = [
  {
    title: "e2e › <Field /> › validationMode=onChange › <Field.Control />",
    renderer: "equivalent",
    residual:
      "The iOS simulator verifies native focus, each typed and deleted character, and each reported validation state. Browser key delivery, HTML constraint validation, and fixture URL navigation are separate.",
    exactDeviceRuns: 1,
    exactDeviceEvidence: "../device/upstream-e2e/validation-observations.json",
    relatedDeviceEvidence: "./field-radio-device.md",
  },
  {
    title: "e2e › <Field /> › validationMode=onChange › <Select />",
    renderer: "equivalent",
    residual:
      "The iOS simulator verifies each native option touch and selection. Browser click and focus delivery, HTML constraint validation, and fixture URL navigation are separate.",
    exactDeviceRuns: 1,
    exactDeviceEvidence: "../device/upstream-e2e/validation-observations.json",
    relatedDeviceEvidence: "../device/select/README.md",
  },
  {
    title: "e2e › <Radio /> › loops focus by default",
    renderer: "partial",
    residual:
      "The retained Android 16 emulator verifies neutral Tab entry and OS focus across the exact Right, Left, Left sequence, with matching app focus and checked state. The renderer supplies the initial focus event and observes focus requests. Other device and browser keyboard routes remain separate.",
    exactDeviceRuns: 1,
    exactDeviceEvidence: "../device/upstream-e2e/radio-android-observations.json",
    relatedDeviceEvidence: "./field-radio-device.md",
  },
  {
    title: "e2e › <Slider /> › overlapping thumbs",
    renderer: "partial",
    residual:
      "Browser mouse events and browser hit testing. The exact coordinates were replayed with iOS simulator touch.",
    exactDeviceRuns: 1,
    baselineDeviceRuns: 1,
    baselineDeviceResult: "mismatch",
    exactDeviceEvidence: "../device/upstream-e2e/observations.json",
    relatedDeviceEvidence: "../device/slider-otp/README.md",
  },
  {
    title: "e2e › <Slider /> › overlapping thumbs at max",
    renderer: "partial",
    residual:
      "Browser mouse events and browser hit testing. The exact coordinates were replayed with iOS simulator touch.",
    exactDeviceRuns: 1,
    baselineDeviceRuns: 1,
    baselineDeviceResult: "passed",
    exactDeviceEvidence: "../device/upstream-e2e/observations.json",
    relatedDeviceEvidence: "../device/slider-otp/README.md",
  },
  {
    title: "e2e › <Slider /> › inset thumbs",
    renderer: "partial",
    residual:
      "Browser mouse events and browser hit testing. The exact coordinates were replayed with iOS simulator touch.",
    exactDeviceRuns: 1,
    baselineDeviceRuns: 1,
    baselineDeviceResult: "passed",
    exactDeviceEvidence: "../device/upstream-e2e/observations.json",
    relatedDeviceEvidence: "../device/slider-otp/README.md",
  },
  {
    title: "e2e › <Menu /> › <Menu.LinkItem /> › navigates on click",
    renderer: "partial",
    partialDeviceRuns: 1,
    partialDeviceEvidence: "../device/upstream-e2e/menu-navigation-observations.json",
    residual:
      "iOS touch opened both original paths in Safari through an absolute fixture origin and returned via the system status bar. The native popup retained its open state and needed an extra close before reopening. Relative browser navigation and browser history Back remain outside this replay.",
  },
  {
    title: "e2e › <Menu /> › <Menu.LinkItem /> › navigates on Enter key press",
    renderer: "partial",
    exactDeviceRuns: 1,
    exactDeviceEvidence: "../device/upstream-e2e/menu-android-enter-observations.json",
    relatedDeviceEvidence: "../device/upstream-e2e/menu-navigation-observations.json",
    residual:
      "Android keyboard input focused the trigger and both links in order and opened the original PageTwo path with visible Page two text through an absolute loopback URL. The iOS probe reached the focus request without verified key delivery. Browser-relative navigation and DOM markup remain outside the native replay.",
  },
  {
    title:
      "e2e › <Menu /> › <Menu.LinkItem /> › navigates when rendering React Router Link component",
    renderer: "partial",
    partialDeviceRuns: 1,
    partialDeviceEvidence: "../device/upstream-e2e/menu-navigation-observations.json",
    residual:
      "Delivered iOS touches activated both original paths through a consumer-rendered native Pressable, including the fixture's Back route. The local router response is simulated. React Router's browser Link, page URLs, and browser history remain outside this replay.",
  },
  {
    title:
      "e2e › <NavigationMenu /> › keeps the inline branch open while moving across the submenu gap into the popup",
    renderer: "partial",
    exactDeviceRuns: 1,
    exactDeviceEvidence:
      "../device/upstream-e2e/navigation-hover-android-pointer-observations.json",
    residual:
      "On the pointer-enabled Android Fabric host, native mouse hover opened both menus and kept all three panels visible through the measured 24-step crossing. The default-dispatch host delivered the mouse to its window and exercised the press-opened path.",
    relatedDeviceEvidence: "../device/upstream-e2e/navigation-hover-android-observations.json",
  },
];
