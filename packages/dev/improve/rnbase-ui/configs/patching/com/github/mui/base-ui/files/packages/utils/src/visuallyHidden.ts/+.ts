import { definePatch, editStatements } from "#patch";

export default definePatch({
  nativeRuntime(root) {
    return editStatements(root, (module) => {
      module.replace(
        "const visuallyHiddenBase",
        `const visuallyHiddenBase = {
  overflow: 'hidden',
  borderWidth: 0,
  padding: 0,
  width: 1,
  height: 1,
  margin: -1,
};`,
      );
      // Fabric treats CSS fixed positioning as relative, which leaves a gap in normal flow.
      module.replace(
        "export const visuallyHidden =",
        `export const visuallyHidden = {
  ...visuallyHiddenBase,
  position: 'absolute',
  margin: 0,
  top: -1,
  left: 0,
};`,
      );
    });
  },
  nativeDeclaration(root) {
    return editStatements(root, (module) => {
      module.replace("import from react", "import type { ViewStyle } from 'react-native';");
      for (const name of ["visuallyHidden", "visuallyHiddenInput", "visuallyHiddenInputPinned"]) {
        module.replace(
          `export declare const ${name} :`,
          `export declare const ${name}: ViewStyle;`,
        );
      }
    });
  },
});
