import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      const body = module.body("function TooltipInteractions");
      body.replace(
        "const dismiss",
        `const dismiss = useDismiss(store, {
    enabled: !disabled,
    referencePress: () => store.select("closeOnClick"),
    hoverEscape: true,
  });`,
      );
    });
  },
});
