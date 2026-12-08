import { createModule } from "#patch";

export default createModule(
  "Tell React Native's release leave apart from a pointer that left.",
  `"use client";

import type { PointerEvent } from "react-native";

type Sample = PointerEvent["nativeEvent"] & { timeStamp?: number };

let release: Sample | null = null;

export function recordNativeMouseRelease(sample: Sample) {
  if (sample.pointerType === "mouse") release = sample;
}

/**
 * React Native on Android treats a pointer as hovering only after a hover move. Android answers a
 * button release with a hover enter, so the next press of a mouse that has not moved since ends like
 * a finger's contact: \`pointerup\`, then \`pointerout\` and \`pointerleave\` from the same sample, with
 * the pointer still over the view. A browser sends no leave there.
 */
export function isNativeReleaseLeave(event: PointerEvent) {
  const leave = event.nativeEvent as Sample;
  return release != null && leave.pointerType === "mouse" && leave.buttons === 0 &&
    Number.isFinite(leave.timeStamp) && leave.timeStamp === release.timeStamp &&
    leave.pointerId === release.pointerId &&
    leave.clientX === release.clientX && leave.clientY === release.clientY;
}
`,
);
