import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from react",
        `import type {
  UseCollapsiblePanelParameters,
  UseCollapsiblePanelReturnValue,
} from "./useCollapsiblePanel.ts";

export type {
  UseCollapsiblePanelParameters,
  UseCollapsiblePanelReturnValue,
} from "./useCollapsiblePanel.ts";`,
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useMergedRefs",
        "import from @base-ui/utils/useAnimationFrame",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/useValueAsRef",
        "import from @base-ui/utils/warn",
        "import from @base-ui/utils/owner",
        "import from ../../internals/types",
        "import from ../../internals/createBaseUIEventDetails",
        "import from ../../internals/reasons",
        "import from ../../internals/useOpenChangeComplete",
        "import from ../../internals/useAnimationsFinished",
        "import from ./CollapsiblePanelDataAttributes",
        "import from ../root/CollapsibleRoot",
        "import from ../../internals/useTransitionStatus",
        "type AnimationType",
        "interface Dimensions",
        "const EMPTY_DIMENSIONS",
      );
      module.signature(
        "export function useCollapsiblePanel",
        `export function useCollapsiblePanel({
  externalRef,
  hiddenUntilFound,
  id,
  keepMounted,
  mounted,
  open,
  transitionStatus,
}: UseCollapsiblePanelParameters): UseCollapsiblePanelReturnValue `,
      );
      {
        const body = module.body("export function useCollapsiblePanel");
        body.remove(
          "const { externalRef",
          "const panelRef",
          "const animationTypeRef",
          "const [ dimensions",
          "const lastMeasuredDimensionsRef",
          "const shouldSkipNextOpenRef",
          "const shouldPreventMountAnimationRef",
          "const shouldPreventActivityResumeAnimationRef",
          "const [ forcePanelIdle",
          "const pendingTemporaryStyleRestoreRef",
          "const mergedPanelRef",
          "const latestOpenRef",
          "const runOnceCloseAnimationsFinish",
          "const hidden",
          "const panelTransitionStatus",
          "const shouldPreventOpenAnimation",
          "const renderedDimensions",
          "const shouldPersistHiddenTransitionStyles",
          "const setDimensions",
          "const restorePendingTemporaryStyle",
          "const setPendingTemporaryStyleRestore",
          "const markActivityResumeAnimationSuppressed",
          "useIsoLayoutEffect ( ( ) => { if ( ! forcePanelIdle",
          "React . useEffect ( ( ) => { return",
          "useIsoLayoutEffect ( ( ) => { if ( ! open",
          "useOpenChangeComplete ( { enabled",
          "React . useEffect ( ( ) => { if",
          "useIsoLayoutEffect ( ( ) => { const",
          "React . useEffect ( function registerBeforeMatchListener ( )",
          "const shouldRender",
        );
        body.replace(
          "return",
          `return {
    height: undefined,
    width: undefined,
    ref: externalRef,
    props: { id, hidden: !open, "aria-hidden": !open || undefined },
    shouldPreventOpenAnimation: false,
    shouldRender: open || mounted || keepMounted || hiddenUntilFound,
    transitionStatus,
  };`,
        );
      }
      module.remove(
        "function getDimensions",
        "function getAnimationType",
        "function hasNonZeroDuration",
        "function setTemporaryStyle",
        "function resetLayoutStyles",
        "export interface UseCollapsiblePanelParameters",
        "export interface UseCollapsiblePanelReturnValue",
      );
    });
  },
});
