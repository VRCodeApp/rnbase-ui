import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Read cancellation from native events and Base UI handler wrappers.",
  `export function isNativeEventPrevented(event: {
  defaultPrevented?: boolean;
  isDefaultPrevented?: () => boolean;
  baseUIHandlerPrevented?: boolean;
}) {
  return (
    event.defaultPrevented === true ||
    event.isDefaultPrevented?.() === true ||
    event.baseUIHandlerPrevented === true
  );
}
`,
);
