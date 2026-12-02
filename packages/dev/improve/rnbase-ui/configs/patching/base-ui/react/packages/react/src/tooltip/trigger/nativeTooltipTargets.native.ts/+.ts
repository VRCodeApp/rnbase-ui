import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Identify native tooltip targets from view refs.",
  `"use client";

import * as React from "react";
import { findNodeHandle, type View } from "react-native";

const triggers = new WeakSet<Element>();
const triggerTags = new Map<number, Element>();

export function useNativeTooltipTriggerRegistration(disabled: boolean) {
  return React.useCallback(
    (element: Element | null) => {
      if (disabled || !element) {
        return undefined;
      }
      const tag = findNodeHandle(element as unknown as React.ComponentRef<typeof View>);
      triggers.add(element);
      if (tag != null) {
        triggerTags.set(tag, element);
      }
      return () => {
        triggers.delete(element);
        if (tag != null && triggerTags.get(tag) === element) {
          triggerTags.delete(tag);
        }
      };
    },
    [disabled],
  );
}

export function getNativeTooltipTarget(event: { target?: unknown }) {
  const { target } = event;
  if (typeof target === "number") {
    return triggerTags.get(target) ?? null;
  }
  return target && typeof target === "object" ? (target as Element) : null;
}

export function closestNativeTooltipTrigger(target: Element | null) {
  for (let current = target; current; current = current.parentElement) {
    if (triggers.has(current)) {
      return current;
    }
  }
  return null;
}

export function containsNativeTooltipTarget(parent: Element | null, child: Element | null) {
  for (let current = child; current; current = current.parentElement) {
    if (current === parent) {
      return true;
    }
  }
  return false;
}
`,
);
