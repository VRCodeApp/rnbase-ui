import type { screen } from "@testing-library/react-native";

interface PrivateListKeyEvent {
  type: "keydown";
  nativeEvent: { key: string };
  currentTarget: unknown;
  defaultPrevented: boolean;
  propagationStopped: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

export function deliverPrivateListKey(
  host: ReturnType<typeof screen.getByTestId>,
  key: string,
  currentTarget?: unknown,
): Promise<PrivateListKeyEvent>;
