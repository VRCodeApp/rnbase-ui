/**
 * The native modal owns a separate surface, so background scroll cannot receive its gestures.
 * Nonmodal layers keep scrolling enabled and track window coordinates as the anchor moves.
 */
export function useAnchoredPopupScrollLock(
  _enabled: boolean,
  _touchOpen: boolean,
  _positionerElement: unknown,
  _referenceElement: unknown,
) {}
