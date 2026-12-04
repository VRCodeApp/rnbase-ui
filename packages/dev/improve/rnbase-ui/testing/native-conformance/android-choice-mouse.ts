import type { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

export type MousePhase = {
  type: string;
  payload: {
    target: number;
    pointerId?: number;
    timestamp: number;
    touches?: { target: number }[];
    changedTouches?: { target: number }[];
  };
};
export const mouse = require(
  process.env.RNBASE_CHOICE_CLICK_EVENTS ??
    "./android-drawer-text-selection/choice-click-events.json",
) as Record<"default" | "enabled", MousePhase[]>;

export async function dispatchMousePhase(
  fabric: ReturnType<typeof createFabricHarness>,
  surface: number,
  id: string,
  phase: MousePhase,
) {
  const target = fabric.find(surface, id)!.tag;
  const payload = { ...phase.payload, target };
  for (const field of ["touches", "changedTouches"] as const) {
    if (payload[field]) payload[field] = payload[field].map((touch) => ({ ...touch, target }));
  }
  await fabric.dispatch(surface, id, phase.type, payload);
}
