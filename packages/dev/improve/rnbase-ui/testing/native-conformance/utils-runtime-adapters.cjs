function replace(text, original, replacement, count = 1) {
  if (text.split(original).length !== count + 1) {
    throw new Error(`Utility fixture expected ${count} copies of ${original}`);
  }
  return text.replaceAll(original, replacement);
}

function adaptSource(file, text) {
  if (file === "store/ReactStore.test.tsx") {
    text = replace(
      text,
      "import { act, createRenderer, screen }",
      "import { act, createRenderer, screen, textOf }",
    );
    text = replace(text, "<output data-testid=", "<Text testID=", 2);
    text = replace(text, "</output>", "</Text>", 2);
    text = replace(text, "output.textContent", "textOf(output)", 6);
    // These values are only compared by reference identity in the originals.
    text = replace(text, "document.createElement('div')", "Object.freeze({})", 3);
    text = `import { Text } from "react-native";\n${text}`;
  }
  if (file === "useMergedRefs.test.tsx") {
    text = replace(text, "outerRef.current!.textContent", "outerRef.current!.props.children");
    text = replace(text, "<div", "<Text", 5);
    text = replace(text, "</div>", "</Text>", 2);
    text = replace(text, 'data-testid="hasRef"', 'testID="hasRef"');
    text = replace(
      text,
      "const { leftRef, rightRef, ...other }",
      "const { leftRef, rightRef, id, ...other }",
    );
    text = replace(text, "{...other} ref={handleRef}", "{...other} nativeID={id} ref={handleRef}");
    text = replace(text, '<Text id="test"', '<Text nativeID="test"');
    text = replace(text, "current!.id", "current!.props.nativeID", 5);
    text = replace(text, "setup(ref.id)", "setup(ref.props.nativeID)");
    text = replace(text, "setup2(ref.id)", "setup2(ref.props.nativeID)");
    text = `import { Text } from "react-native";\n${text}`;
  }
  if (file === "useAnimationFrame.test.ts") {
    text = replace(
      text,
      "    const firstId = AnimationFrame.request",
      `    const cancelFrame = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
    const firstId = AnimationFrame.request`,
    );
    text = replace(
      text,
      "    callbacks[0]?.(0);",
      `    expect(cancelFrame.mock.calls).toEqual([[1]]);
    expect(callbacks).toHaveLength(2);

    // The native scheduler releases the first frame after its last subscriber cancels.
    callbacks[0](0);
    expect(secondCallback).not.toHaveBeenCalled();
    callbacks[1](0);`,
    );
  }
  return text
    .replaceAll("from '@mui/internal-test-utils';", 'from "#utils-runtime-react";')
    .replaceAll("from '@testing-library/react';", 'from "#utils-runtime-react";');
}

module.exports = { adaptSource, replace };
