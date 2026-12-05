import { execFileSync } from "node:child_process";
import type { projectPopupWindow } from "#popup-window-fabric";

export const popupYogaStyles = [
  "display",
  "position",
  "flexDirection",
  "flexWrap",
  "alignItems",
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
  "flex",
  "flexShrink",
] as const;

export function derivePopupYogaLayout(
  yoga: string,
  tree: ReturnType<typeof projectPopupWindow>,
  size: readonly [number, number],
  styles: readonly string[] = popupYogaStyles,
) {
  const rows: string[] = [];
  function add(node: typeof tree, parent: number) {
    const values = styles.flatMap((key) => {
      const value = node.props[key];
      if (value == null) return [];
      if (typeof value !== "string" && typeof value !== "number") {
        throw new Error(`Unsupported Yoga value for ${key}`);
      }
      return [[key, value]];
    });
    rows.push([node.tag, parent, values.length, ...values.flat()].join(" "));
    for (const child of node.children) add(child, node.tag);
  }
  add(tree, 0);
  const result = execFileSync(yoga, {
    input: [size.join(" ") + " " + rows.length, ...rows].join("\n"),
    encoding: "utf8",
  });
  return Object.fromEntries(
    result
      .trim()
      .split("\n")
      .map((line) => {
        const [tag, ...box] = line.split(" ").map(Number);
        return [tag, box];
      }),
  );
}
