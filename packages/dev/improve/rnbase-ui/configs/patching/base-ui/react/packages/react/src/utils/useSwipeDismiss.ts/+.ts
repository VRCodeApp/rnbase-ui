import { definePatch, type Node } from "@-/dev.improve.rnbase-ui.configs/patch";

const pointerCaptureGuard = "tryPointerCapture";

export default definePatch({
  shared(root, file, { edits }) {
    const findFunction = (name: string) =>
      root.find({
        rule: { kind: "function_declaration", has: { field: "name", regex: `^${name}$` } },
      });
    const upstream = findFunction("safelyChangePointerCapture");
    const extracted = findFunction(pointerCaptureGuard);
    const upstreamCall = "pointerCaptureMethod.call(element, pointerId)";
    const callbackCall = "changePointerCapture()";
    const wrappedCall = `${pointerCaptureGuard}(() => ${upstreamCall})`;
    function findGuard(fn: Node | null, call: string) {
      return fn?.find({
        rule: {
          pattern: {
            context: `try {
        ${call};
      } catch (error) {
        if (error && typeof error === 'object' && 'name' in error && error.name === 'NotFoundError') {
          return;
        }
        throw error;
      }`,
            selector: "try_statement",
            strictness: "cst",
          },
        },
      });
    }

    if (
      extracted &&
      findGuard(extracted, callbackCall) &&
      upstream?.find({ rule: { pattern: wrappedCall } })
    ) {
      return;
    }

    const guard = findGuard(upstream, upstreamCall);
    const call = guard?.find({ rule: { pattern: upstreamCall } });
    if (!upstream || !guard || !call || extracted) {
      throw new Error(
        `Pointer capture patch drift in ${file}: expected the upstream safelyChangePointerCapture guard for NotFoundError`,
      );
    }

    // Share the pinned upstream try/catch and keep its original method lookup and binding.
    const callbackGuard = guard.commitEdits([call.replace(callbackCall)]);
    const start = upstream.range().start.index;
    edits.push({
      startPos: start,
      endPos: start,
      insertedText: `export function ${pointerCaptureGuard}(changePointerCapture: () => void) {\n  ${callbackGuard}\n}\n\n`,
    });
    edits.push(guard.replace(`${wrappedCall};`));
  },
});
