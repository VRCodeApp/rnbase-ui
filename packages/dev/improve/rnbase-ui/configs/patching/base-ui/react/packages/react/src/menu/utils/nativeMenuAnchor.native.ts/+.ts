import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Resolve menu anchoring coordinates from native views and press locations.",
  `export function nativeMenuAnchor(x: number, y: number, size = 0) {
  const rect: DOMRect = {
    x,
    y,
    width: size,
    height: size,
    top: y,
    right: x + size,
    bottom: y + size,
    left: x,
    toJSON: () => ({ x, y, width: size, height: size }),
  };
  return { getBoundingClientRect: () => rect };
}

export const nativeMenuOrigin = nativeMenuAnchor(0, 0);
`,
);
