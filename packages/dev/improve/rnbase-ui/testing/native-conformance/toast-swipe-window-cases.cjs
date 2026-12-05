const scenarios = [
  { id: "secondary", device: "secondary" },
  { id: "primary", device: "primary" },
  { id: "far-release", device: "primary" },
  { id: "window-cancel", device: "primary" },
  { id: "outside-dismiss", device: "primary" },
  { id: "outside-cancel", device: "primary" },
  { id: "finger", device: "touch" },
  { id: "secondary-then-primary", device: "secondary", next: "primary" },
  { id: "secondary-then-finger", device: "secondary", next: "touch" },
  { id: "veto", device: "primary", veto: true },
];
const filter = new RegExp(process.env.RNBASE_TOAST_SWIPE_FILTER ?? ".");
module.exports = scenarios.filter(
  ({ id }) =>
    filter.test(id) && (id !== "veto" || process.env.RNBASE_TOAST_SWIPE_POINTER_EVENTS === "1"),
);
