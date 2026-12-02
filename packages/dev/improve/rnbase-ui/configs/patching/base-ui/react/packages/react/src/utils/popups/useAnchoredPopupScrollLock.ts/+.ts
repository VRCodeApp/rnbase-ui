import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        '"use client" ;',
        "import from react",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/useScrollLock",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "const VIEWPORT_WIDTH_TOLERANCE_PX",
      );
      module.signature(
        "export function useAnchoredPopupScrollLock",
        `export function useAnchoredPopupScrollLock(
  _enabled: boolean,
  _touchOpen: boolean,
  _positionerElement: unknown,
  _referenceElement: unknown,
) `,
      );
      {
        const body = module.body("export function useAnchoredPopupScrollLock");
        body.remove(
          "const [ touchOpenShouldLockScroll",
          "useIsoLayoutEffect ( ( )",
          "useScrollLock ( enabled &&",
        );
      }
    });
  },
});
