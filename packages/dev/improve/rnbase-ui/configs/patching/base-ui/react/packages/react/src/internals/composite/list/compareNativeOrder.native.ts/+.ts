import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Order registered composite items using native hosts when DOM document order is unavailable.",
  `const DOCUMENT_POSITION_DISCONNECTED = 1;
const DOCUMENT_POSITION_FOLLOWING = 4;
const DOCUMENT_POSITION_PRECEDING = 2;

interface NativeCompositeOrder {
  collection: object;
  ordinal: number;
}

export const nativeCompositeOrder = new WeakMap<Element, NativeCompositeOrder>();

// Fabric exposes document order on host refs. A filtered collection can also preserve its
// original registration order across temporary removals on renderers without traversal.
export function compareNativeOrder(a: Element, b: Element): number {
  const position = a.compareDocumentPosition?.(b) ?? 0;
  if (position & DOCUMENT_POSITION_DISCONNECTED) {
    return 0;
  }
  if (position & DOCUMENT_POSITION_FOLLOWING) {
    return -1;
  }
  if (position & DOCUMENT_POSITION_PRECEDING) {
    return 1;
  }
  const first = nativeCompositeOrder.get(a);
  const second = nativeCompositeOrder.get(b);
  return first && second && first.collection === second.collection
    ? first.ordinal - second.ordinal
    : 0;
}
`,
);
