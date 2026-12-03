import { definePatch, editStatements, requireNode } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        'import { useTransitionStatus } from "../../internals/useTransitionStatus" ;',
        "import { useNativeCollapsibleTransition } from './useNativeCollapsibleTransition.native';",
      );
      const body = module.body("export function useCollapsibleRoot");
      body.replace(
        "const { mounted",
        "const { mounted, retainExit, setMounted, transitionStatus } = useNativeCollapsibleTransition(open);",
      );
      body.replace(
        "return React . useMemo",
        `return React.useMemo(
    () => ({ defaultPanelId, disabled, handleTrigger, mounted, open, panelId, retainExit,
      setMounted, setOpen, setPanelIdState, transitionStatus }),
    [defaultPanelId, disabled, handleTrigger, mounted, open, panelId, retainExit,
      setMounted, setOpen, setPanelIdState, transitionStatus],
  );`,
      );
      const result = root
        .findAll({ rule: { kind: "interface_declaration" } })
        .find((node) => node.field("name")?.text() === "UseCollapsibleRootReturnValue");
      const declaration = requireNode(result, "UseCollapsibleRootReturnValue");
      const fields = requireNode(declaration.field("body"), "UseCollapsibleRootReturnValue body");
      const index = fields.range().start.index - declaration.range().start.index + 1;
      const source = declaration.text();
      module.replace(
        "export interface UseCollapsibleRootReturnValue",
        "export " +
          source.slice(0, index) +
          "\n  retainExit: () => () => void;" +
          source.slice(index),
      );
    });
  },
});
