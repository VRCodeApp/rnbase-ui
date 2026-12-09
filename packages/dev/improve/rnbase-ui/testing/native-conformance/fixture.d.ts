import type * as React from "react";
import type { render } from "@testing-library/react-native";

export function renderFixture(element: React.ReactElement): Promise<
  Awaited<ReturnType<typeof render>> & {
    user: unknown;
    setProps(props: object): Promise<void>;
  }
>;
