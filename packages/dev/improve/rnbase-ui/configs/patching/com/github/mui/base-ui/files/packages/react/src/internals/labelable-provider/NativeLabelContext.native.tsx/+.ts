import { createModule } from "#patch";

export default createModule(
  "Collect native label text and relay label presses across separate views.",
  `import * as React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { useIsHydrating } from "../../utils/useIsHydrating";
import { useLabelableId, type UseLabelableIdParameters } from "./useLabelableId";

type LabelAction = (event: React.MouseEvent, activate: boolean) => void;

export const NativeLabelContext = React.createContext<{
  label: string | undefined;
  setLabel: React.Dispatch<React.SetStateAction<string | undefined>>;
  actions: Map<string, LabelAction>;
  hint: string | undefined;
  setMessages: React.Dispatch<React.SetStateAction<Map<symbol, string>>>;
} | null>(null);

export function NativeLabelProvider({ children }: { children?: React.ReactNode }) {
  const parentHint = React.useContext(NativeLabelContext)?.hint;
  const [label, setLabel] = React.useState<string>();
  const [actions] = React.useState(() => new Map<string, LabelAction>());
  const [messages, setMessages] = React.useState(() => new Map<symbol, string>());
  const context = React.useMemo(
    () => ({
      label,
      setLabel,
      actions,
      hint: [parentHint, ...messages.values()].filter(Boolean).join(" ") || undefined,
      setMessages,
    }),
    [label, actions, messages, parentHint],
  );

  return <NativeLabelContext.Provider value={context}>{children}</NativeLabelContext.Provider>;
}

export function useNativeFieldMessage({
  render,
  children,
  visible = true,
  announce = false,
}: {
  render?: unknown;
  children?: React.ReactNode;
  visible?: boolean;
  announce?: boolean;
}) {
  const setMessages = React.useContext(NativeLabelContext)?.setMessages;
  const [key] = React.useState(() => Symbol());
  const lastAnnounced = React.useRef<string | undefined>(undefined);
  const renderedChildren = React.isValidElement<{ children?: React.ReactNode }>(render)
    ? render.props.children
    : undefined;
  const message = visible ? getNativeLabelText(renderedChildren ?? children) : undefined;

  React.useLayoutEffect(() => {
    setMessages?.((current) => {
      if (current.get(key) === message) {
        return current;
      }
      const next = new Map(current);
      if (message) {
        next.set(key, message);
      } else {
        next.delete(key);
      }
      return next;
    });
  }, [key, message, setMessages]);

  React.useLayoutEffect(
    () => () => {
      setMessages?.((current) => {
        if (!current.has(key)) {
          return current;
        }
        const next = new Map(current);
        next.delete(key);
        return next;
      });
    },
    [key, setMessages],
  );

  React.useEffect(() => {
    if (announce && message && message !== lastAnnounced.current && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(message);
    }
    lastAnnounced.current = message;
  }, [announce, message]);

  return { accessibilityLiveRegion: announce && visible ? "polite" : undefined };
}

export function useNativeLabelableId(params: UseLabelableIdParameters) {
  const registeredId = useLabelableId(params);
  const hydrating = useIsHydrating();
  // Share the provider's initial ID during server rendering and hydration.
  // Once mounted, each control owns its explicit native action target.
  return hydrating ? registeredId : params.id ?? registeredId;
}

export function useNativeLabelAction(
  id: string | undefined,
  enabled: boolean,
  action: (event: React.MouseEvent) => void,
  focusTarget?: React.RefObject<HTMLElement | null>,
) {
  const context = React.useContext(NativeLabelContext);
  const actions = context?.actions;
  React.useLayoutEffect(() => {
    if (!id || !enabled || !actions) {
      return undefined;
    }
    const handle: LabelAction = (event, activate) => {
      if (focusTarget && !activate) {
        focusTarget.current?.focus?.();
      } else {
        action(event);
      }
    };
    actions.set(id, handle);
    return () => {
      if (actions.get(id) === handle) {
        actions.delete(id);
      }
    };
  }, [actions, id, enabled, action, focusTarget]);
  return context?.label;
}

export function getNativeLabelText(children: React.ReactNode): string | undefined {
  return (
    React.Children.toArray(children)
      .map((child) => {
        if (typeof child === "string" || typeof child === "number") {
          return String(child);
        }
        if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
          return getNativeLabelText(child.props.children);
        }
        return undefined;
      })
      .filter(Boolean)
      .join(" ") || undefined
  );
}
`,
);
