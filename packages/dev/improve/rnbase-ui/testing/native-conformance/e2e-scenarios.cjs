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
      "OS Tab entry and focus ownership across the exact Right, Left, Left sequence. The renderer supplies the initial focus event and observes native focus requests.",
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
    residual:
      "Relative browser URL navigation, page markup, and browser Back. The native replay observes exact Linking requests and uses local fixture routes.",
  },
  {
    title: "e2e › <Menu /> › <Menu.LinkItem /> › navigates on Enter key press",
    renderer: "partial",
    residual:
      "OS keyboard delivery and focus ownership, relative browser URL navigation, and page markup. The native replay observes focus requests and a Linking request.",
  },
  {
    title:
      "e2e › <Menu /> › <Menu.LinkItem /> › navigates when rendering React Router Link component",
    renderer: "partial",
    residual:
      "React Router's browser Link and history. A consumer-rendered native link activates the same paths and local Back flow.",
  },
  {
    title:
      "e2e › <NavigationMenu /> › keeps the inline branch open while moving across the submenu gap into the popup",
    renderer: "partial",
    residual:
      "Measured OS layout, pointer hit testing, and physical hover across the gap. The native replay delivers 24 points through the committed host tree.",
    relatedDeviceEvidence: "../device/navigation-menu/README.md",
  },
];
