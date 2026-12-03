import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before("import from react", '"use client";');
      module.replace(
        "import from @base-ui/utils/addEventListener",
        `import { AccessibilityInfo, Appearance, useWindowDimensions } from "react-native";

import type { UseMediaQueryOptions, UseMediaQueryState } from "./index.ts";

export type { UseMediaQueryOptions, UseMediaQueryState } from "./index.ts";

export type NativeMatchMedia = (query: string) => {
  readonly matches: boolean;
  addEventListener(type: "change", listener: () => void): void;
  removeEventListener(type: "change", listener: () => void): void;
};

function subscribeToAppearance(notify: () => void) {
  const subscription = Appearance.addChangeListener(notify);
  return () => subscription.remove();
}

function evaluate(
  query: string,
  values: Record<string, string | number | null>,
): boolean | undefined {
  const alternatives = query.toLowerCase().split(",");
  let supported = false;
  for (const alternative of alternatives) {
    const clause = alternative.trim();
    const negated = clause.startsWith("not ");
    const terms = clause.replace(/^(?:not |only )/, "").split(/\\s+and\\s+/);
    let valid = true;
    const matches = terms.map((term) => {
      if (term === "screen" || term === "all") {
        return true;
      }
      if (term === "print") {
        return false;
      }
      const match = term.match(/^\\(\\s*(?:(min|max)-)?([a-z-]+)\\s*:\\s*([^)]*?)\\s*\\)$/);
      if (!match || !Object.hasOwn(values, match[2])) {
        valid = false;
        return false;
      }
      const [, limit, feature, setting] = match;
      const value = values[feature];
      if (typeof value !== "number") {
        return !limit && value === setting;
      }
      const numeric = setting.match(/^(\\d+(?:\\.\\d+)?)(px|em|rem|dpi|dppx)?$/);
      if (!numeric) {
        valid = false;
        return false;
      }
      const [, number, unit] = numeric;
      const target =
        Number(number) * (unit === "em" || unit === "rem" ? 16 : unit === "dpi" ? 1 / 96 : 1);
      return limit === "min"
        ? value >= target
        : limit === "max"
          ? value <= target
          : value === target;
    });
    if (valid) {
      supported = true;
      if (matches.every(Boolean) !== negated) {
        return true;
      }
    }
  }
  return supported ? false : undefined;
}`,
      );
      module.remove("import from use-sync-external-store/shim");
      module.signature(
        "export function useMediaQuery",
        "export function useMediaQuery(query: string, options: UseMediaQueryOptions): boolean ",
      );
      {
        const body = module.body("export function useMediaQuery");
        body.remove("const supportMatchMedia", "query = query .");
        body.replace(
          "const { defaultMatches",
          "const { defaultMatches = false, matchMedia, noSsr, ssrMatchMedia } = options;",
        );
        body.replace(
          "const getDefaultSnapshot",
          `const normalized = query.replace(/^@media\\s*/, "");

const { width, height, scale } = useWindowDimensions();

// React Native's useColorScheme has no server snapshot. Keep the same native
// subscription while allowing the caller's media snapshot options on a server.
const colorScheme = React.useSyncExternalStore(
  subscribeToAppearance,
  Appearance.getColorScheme,
  () => null,
);

const wantsMotion = matchMedia === undefined && normalized.includes("prefers-reduced-motion");

const [reducedMotion, setReducedMotion] = React.useState<boolean>();

React.useEffect(() => {
    if (!wantsMotion) {
      return undefined;
    }
    let live = true;
    let receivedChange = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      receivedChange = true;
      setReducedMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (live && !receivedChange) {
        setReducedMotion(enabled);
      }
    });
    return () => {
      live = false;
      subscription.remove();
    };
  }, [wantsMotion]);

const nativeMatch =
    (matchMedia === undefined
      ? evaluate(normalized, {
          width,
          height,
          resolution: scale,
          orientation: width > height ? "landscape" : "portrait",
          "prefers-color-scheme": colorScheme,
          "prefers-reduced-motion":
            reducedMotion === undefined ? null : reducedMotion ? "reduce" : "no-preference",
        })
      : undefined) ?? defaultMatches;

const explicit = React.useMemo(() => matchMedia?.(normalized), [matchMedia, normalized]);

const subscribe = React.useCallback(
    (notify: () => void) => {
      explicit?.addEventListener("change", notify);
      return () => explicit?.removeEventListener("change", notify);
    },
    [explicit],
  );

const getSnapshot = () => explicit?.matches ?? nativeMatch;`,
        );
        body.replace(
          "const getServerSnapshot",
          `const getServerSnapshot = () =>
    noSsr ? getSnapshot() : (ssrMatchMedia?.(normalized).matches ?? defaultMatches);`,
        );
        body.remove("const [ getSnapshot", "const match", "if ( process .");
        body.replace(
          "return",
          "return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);",
        );
      }
      module.remove("export interface UseMediaQueryOptions", "export interface UseMediaQueryState");
    });
  },
});
