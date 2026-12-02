export function isNativeEventPrevented(event: {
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
