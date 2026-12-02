"use client";
import * as React from "react";
import { useNumberFieldScrubAreaContext } from "../scrub-area/NumberFieldScrubAreaContext";
import type {
  NumberFieldScrubAreaCursorProps,
  NumberFieldScrubAreaCursorState,
} from "./NumberFieldScrubAreaCursor.tsx";

export type {
  NumberFieldScrubAreaCursorProps,
  NumberFieldScrubAreaCursorState,
} from "./NumberFieldScrubAreaCursor.tsx";

export const NumberFieldScrubAreaCursor = React.forwardRef(function NumberFieldScrubAreaCursor(
  _props: NumberFieldScrubAreaCursorProps,
  _ref: React.ForwardedRef<HTMLSpanElement>,
) {
  useNumberFieldScrubAreaContext();
  // Native touch scrubbing has no pointer lock or replacement cursor.
  return null;
});

export namespace NumberFieldScrubAreaCursor {
  export type State = NumberFieldScrubAreaCursorState;
  export type Props = NumberFieldScrubAreaCursorProps;
}
