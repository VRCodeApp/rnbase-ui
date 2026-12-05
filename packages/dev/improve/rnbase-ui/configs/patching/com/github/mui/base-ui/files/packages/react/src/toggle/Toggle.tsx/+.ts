import { definePatch } from "#patch";

export default definePatch({
  native(root) {
    const imports = root.findAll({
      rule: { kind: "import_statement", has: { field: "source", regex: "internals/reasons" } },
    });
    const pressed = root.findAll({
      rule: { kind: "pair", has: { field: "key", regex: "aria-pressed" } },
    });
    if (imports.length !== 1 || pressed.length !== 1) throw new Error("Expected Toggle's props");
    const importPosition = imports[0].range().start.index;
    const pointerPosition = pressed[0].range().start.index;
    return root.commitEdits([
      {
        startPos: importPosition,
        endPos: importPosition,
        insertedText: `import { focusNativeGroupedToggle } from "../rn-host";
import { isNativeEventPrevented } from "../internals/nativeEventPrevented.native";
`,
      },
      {
        startPos: pointerPosition,
        endPos: pointerPosition,
        insertedText: `onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
        const { button, pointerType, isPrimary } = event.nativeEvent;
        if (
          groupContext && !disabled && buttonRef.current &&
          pointerType === "mouse" && button === 0 && isPrimary !== false &&
          !isNativeEventPrevented(event)
        ) {
          focusNativeGroupedToggle(buttonRef.current);
        }
      },
      `,
      },
    ]);
  },
});
