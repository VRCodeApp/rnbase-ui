import type { JSX, SyntheticEvent } from "react";

export interface NavigationFixtureProps {
  initiallyOpen?: boolean;
  initialActiveIndex?: number | null;
  labels?: string[];
  totalItems?: number;
  columns?: number;
  renderedColumns?: number;
  mountedItems?: number;
  disableFirstItem?: boolean;
  disabledLabels?: string[];
  hiddenIndices?: number[];
  hiddenButLaidOut?: boolean;
  input?: boolean;
  inputInPopup?: boolean;
  selectOnPress?: boolean;
  onNavigate?: (index: number | null) => void;
  onFocusRequest?: (host: string) => void;
  pointerLeavesToPopup?: boolean;
  selectedIndex?: number | null;
  allowEscape?: boolean;
  loopFocus?: boolean;
  rtl?: boolean;
  virtual?: boolean;
  focusItemOnOpen?: boolean | "auto";
  focusItemOnHover?: boolean;
  openOnArrowKeyDown?: boolean;
  disabledIndices?: number[] | ((index: number) => boolean);
  orientation?: "horizontal" | "vertical" | "both";
  navigateUnmounted?: boolean;
}

export function NavigationFixture(props: NavigationFixtureProps): JSX.Element;

export function MouseNavigationFixture(
  props: Pick<NavigationFixtureProps, "focusItemOnOpen" | "focusItemOnHover" | "selectedIndex"> & {
    clipped?: boolean;
    stockOnly: boolean;
    onNavigate: (index: number | null, event?: SyntheticEvent) => void;
    onOpening: (event: unknown) => void;
  },
): JSX.Element;

export function WindowNavigationFixture(
  props: Omit<NavigationFixtureProps, "onNavigate" | "disabledIndices"> & {
    onNavigate?: (index: number | null, event?: SyntheticEvent) => void;
    disabledIndices?: number[];
  },
): JSX.Element;

export function SelectionNavigationFixture(props: {
  mounted: boolean;
  selectedOverride?: number | null;
  onNavigate: (index: number | null, event?: SyntheticEvent) => void;
}): JSX.Element;
