import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

function rgba(image, width, height) {
  if (image.width === width && image.height === height) return image.data;
  const data = Buffer.alloc(width * height * 4);
  for (let row = 0; row < image.height; row += 1) {
    image.data.copy(data, row * width * 4, row * image.width * 4, (row + 1) * image.width * 4);
  }
  return data;
}

export function screenshotFiles(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".png"))
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
}

function screenshots(directory, lane) {
  const report = JSON.parse(readFileSync(join(directory, `${lane}.json`), "utf8"));
  const folder = join(directory, `${lane}-screenshots`);
  const tests = report.testResults.flatMap((file) => file.assertionResults);
  const names = new Set(screenshotFiles(folder));
  const cases = new Map(tests.map(({ title, status }) => [title, status]));
  if (
    cases.size !== tests.length ||
    names.size !== tests.filter(({ status }) => status === "passed").length
  ) {
    throw new Error(`Duplicate or missing PNG cases in ${lane}.`);
  }
  return { folder, names, cases, browser: report.rnbaseUi.browserCapabilities };
}

function compare(actual, original, output) {
  const width = Math.max(actual.width, original.width);
  const height = Math.max(actual.height, original.height);
  return {
    changedPixels: pixelmatch(
      rgba(actual, width, height),
      rgba(original, width, height),
      output,
      width,
      height,
      { threshold: 0, includeAA: true, diffColor: [255, 0, 0] },
    ),
    pixels: width * height,
    dimensionsChanged: actual.width !== original.width || actual.height !== original.height,
  };
}

function changed(delta) {
  return delta && (delta.changedPixels > 0 || delta.dimensionsChanged);
}

function pairDiff(actual, original) {
  const width = Math.max(actual.width, original.width);
  const height = Math.max(actual.height, original.height);
  const image = new PNG({ width, height });
  return { image, delta: compare(actual, original, image.data) };
}

function saveDiff(directory, folder, route, image) {
  const file = join(directory, folder, route);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, PNG.sync.write(image));
}

function sameDimensions(a, b) {
  return a.width === b.width && a.height === b.height;
}

function pixel(image, x, y) {
  return image.data.readUInt32BE((y * image.width + x) * 4);
}

function repeatableRegion(actual, original, repeatedActual, repeatedOriginal, firstDiff) {
  const images = [actual, original, repeatedActual, repeatedOriginal];
  const width = Math.min(...images.map((image) => image.width));
  const height = Math.min(...images.map((image) => image.height));
  const mask = new PNG({ width, height });
  let count = 0;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      // Pixelmatch marks visible differences red. Its background is grayscale.
      if (
        pixel(firstDiff, x, y) !== 0xff0000ff ||
        pixel(actual, x, y) !== pixel(repeatedActual, x, y) ||
        pixel(original, x, y) !== pixel(repeatedOriginal, x, y)
      ) {
        continue;
      }
      count += 1;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      mask.data.writeUInt32BE(0xff0000ff, (y * width + x) * 4);
    }
  }
  return { mask, count, bounds: count ? { left, top, right, bottom } : undefined };
}

export function compareScreenshots(run) {
  const { directory } = run;
  const packed = screenshots(directory, "regressions");
  const reference = screenshots(directory, "regressions-reference");
  const captures = [packed, reference];
  const repeated = existsSync(join(directory, "regressions-repeat.json"));
  if (repeated)
    captures.push(
      screenshots(directory, "regressions-repeat"),
      screenshots(directory, "regressions-reference-repeat"),
    );
  if (
    captures.some(
      ({ browser }) =>
        packed.browser.product !== browser.product ||
        packed.browser.platform !== browser.platform ||
        packed.browser.devicePixelRatio !== browser.devicePixelRatio,
    )
  ) {
    throw new Error("Visual captures must use the same Chromium version, platform and scale.");
  }
  const report = {
    ...run,
    browser: packed.browser.product,
    identical: 0,
    changed: [],
    packedChanges: [],
    upstreamChanges: [],
    missing: [],
  };
  const routes = [...new Set(captures.flatMap(({ names }) => [...names]))].sort();
  for (const route of routes) {
    if (!captures.every(({ names }) => names.has(route))) {
      report.missing.push(route);
      continue;
    }
    const [actual, original, repeatedActual, repeatedOriginal] = captures.map(({ folder }) =>
      PNG.sync.read(readFileSync(join(folder, route))),
    );
    const { image: diff, delta: packedDelta } = pairDiff(actual, original);
    const repeat = repeated && pairDiff(repeatedActual, repeatedOriginal);
    const packedSelfDelta = repeated ? compare(actual, repeatedActual, null) : undefined;
    const upstreamDelta = repeated ? compare(original, repeatedOriginal, null) : undefined;
    const stablePacked = repeated ? !changed(packedSelfDelta) : undefined;
    const stableUpstream = repeated ? !changed(upstreamDelta) : undefined;
    if (packedSelfDelta && !stablePacked) report.packedChanges.push({ route, ...packedSelfDelta });
    if (upstreamDelta && !stableUpstream) report.upstreamChanges.push({ route, ...upstreamDelta });
    if (changed(packedDelta) || changed(repeat?.delta)) {
      if (changed(packedDelta)) saveDiff(directory, "visual-diffs", route, diff);
      if (changed(repeat?.delta)) saveDiff(directory, "visual-diffs-repeat", route, repeat.image);
      const region =
        repeated && packedDelta.changedPixels > 0
          ? repeatableRegion(actual, original, repeatedActual, repeatedOriginal, diff)
          : undefined;
      const repeatableDimensions =
        repeated &&
        [actual, repeatedActual].every((image) =>
          [original, repeatedOriginal].every(
            (referenceImage) => !sameDimensions(image, referenceImage),
          ),
        );
      if (region?.count) saveDiff(directory, "visual-diffs-repeatable", route, region.mask);
      report.changed.push({
        route,
        ...packedDelta,
        stablePacked,
        stableUpstream,
        actual: [actual.width, actual.height],
        upstream: [original.width, original.height],
        repeat: repeat
          ? {
              ...repeat.delta,
              actual: [repeatedActual.width, repeatedActual.height],
              upstream: [repeatedOriginal.width, repeatedOriginal.height],
            }
          : undefined,
        repeatablePixels: region?.count ?? 0,
        repeatableBounds: region?.bounds,
        repeatableDimensions,
      });
    } else {
      report.identical += 1;
    }
  }
  const caseNames = new Set(captures.flatMap(({ cases }) => [...cases.keys()]));
  report.mismatchedCases = [...caseNames].filter((name) =>
    captures.some(({ cases }) => packed.cases.get(name) !== cases.get(name)),
  );
  report.deterministic = report.changed
    .filter(
      ({ repeatablePixels, repeatableDimensions }) => repeatablePixels > 0 || repeatableDimensions,
    )
    .map(({ route }) => route);
  report.needsRepeat = !repeated && report.changed.length > 0;
  const path = join(directory, "visual-diff.json");
  writeFileSync(path, JSON.stringify(report, null, 2));
  console.log(
    `Visual comparison: ${report.identical} identical, ${report.changed.length} changed (${report.needsRepeat ? "repeat required" : `${report.deterministic.length} deterministic`}), ${report.packedChanges.length} unstable packed captures, ${report.upstreamChanges.length} unstable upstream captures, ${report.missing.length} missing PNGs across ${caseNames.size} cases.\nCase report: ${path}`,
  );
  if (!routes.length || report.missing.length || report.mismatchedCases.length) {
    throw new Error(`Packed and upstream captures have different coverage. See ${path}.`);
  }
  if (report.deterministic.length)
    throw new Error(`Repeated packed and upstream screenshots differ. See ${path}.`);
}
