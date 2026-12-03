import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.body("export function validateMinimumDistance").replace(
        "for ( let i",
        `for (let i = 0; i < values.length - 1; i += 1) {
    const distance = Math.abs(values[i] - values[i + 1]);
    // Subtracting a decimal pair can round a valid gap just below the required step.
    // Keep the comparison strict for gaps that differ by a meaningful part of a step.
    const subtractionTolerance =
      Number.EPSILON * Math.max(Math.abs(values[i]), Math.abs(values[i + 1]), minDistance);
    const tolerance = Math.min(subtractionTolerance, step / 4);
    if (!(distance >= minDistance || (distance > 0 && distance + tolerance >= minDistance))) {
      return false;
    }
  }`,
      );
    });
  },
});
