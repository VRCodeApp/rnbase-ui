import { createModule } from "#patch";

export default createModule(
  "Resolve snap points against the measured native viewport.",
  `import { clamp } from "@base-ui/utils/clamp";
import { closestSnapPointIndex, type ResolvedDrawerSnapPoint } from "../root/useDrawerSnapPoints";

const SNAP_VELOCITY_THRESHOLD = 0.5;
const SNAP_VELOCITY_MULTIPLIER = 300;
const MAX_SNAP_VELOCITY = 4;

export function resolveNativeDrawerSnap(
  points: ResolvedDrawerSnapPoint[],
  currentOffset: number,
  popupHeight: number,
  sequential: boolean,
  distance: number,
  velocity: number,
  releaseVelocity: number,
  canDismiss: boolean,
) {
  const direction = Math.sign(distance);
  const reversed = Math.abs(distance) >= 10 && releaseVelocity * direction < 0;
  const directionalVelocity = reversed ? velocity : releaseVelocity;
  const fast = Math.abs(directionalVelocity) >= SNAP_VELOCITY_THRESHOLD;
  const dragTarget = clamp(currentOffset + distance, 0, popupHeight);
  const orderedPoints = sequential ? [...points].sort((a, b) => a.offset - b.offset) : points;
  const offsets = orderedPoints.map((point) => point.offset);
  const projection =
    !sequential && fast
      ? clamp(directionalVelocity, -MAX_SNAP_VELOCITY, MAX_SNAP_VELOCITY) * SNAP_VELOCITY_MULTIPLIER
      : 0;
  let target = clamp(dragTarget + projection, 0, popupHeight);
  let nearest = orderedPoints[closestSnapPointIndex(offsets, target)];

  if (sequential && fast && directionalVelocity * direction > 0) {
    const currentIndex = closestSnapPointIndex(offsets, currentOffset);
    const adjacent = orderedPoints[currentIndex + direction];
    if (adjacent && (adjacent.offset - target) * direction > 0) {
      nearest = adjacent;
      target = adjacent.offset;
    } else if (!adjacent && direction > 0) {
      return canDismiss ? null : nearest;
    }
  }

  if (
    canDismiss &&
    ((!sequential && directionalVelocity >= SNAP_VELOCITY_THRESHOLD && distance > 0) ||
      popupHeight - target < Math.abs(target - nearest.offset))
  ) {
    return null;
  }

  return nearest;
}
`,
);
