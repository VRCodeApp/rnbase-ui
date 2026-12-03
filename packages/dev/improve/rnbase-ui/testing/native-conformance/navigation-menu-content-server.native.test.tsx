import * as React from "react";
import type { ViewProps } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";

function renderChildren({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function renderContent({ testID, accessibilityElementsHidden, children }: ViewProps) {
  return (
    <>
      {[testID, accessibilityElementsHidden ? "hidden" : "visible"].join(" ")} {children}
    </>
  );
}

function NavigationFixture({
  keepMounted,
  server = false,
}: {
  keepMounted?: boolean;
  server?: boolean;
}) {
  const renderPart = server ? renderChildren : undefined;
  return (
    <NavigationMenu.Root render={renderPart}>
      <NavigationMenu.List render={renderPart}>
        <NavigationMenu.Item render={renderPart}>
          <NavigationMenu.Trigger render={renderPart}>Item 1</NavigationMenu.Trigger>
          <NavigationMenu.Content
            keepMounted={keepMounted}
            testID="content-1"
            render={server ? renderContent : undefined}
          >
            <NavigationMenu.Link href="#link-1" render={renderPart}>
              Link 1
            </NavigationMenu.Link>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>
      <NavigationMenu.Portal>
        <NavigationMenu.Positioner>
          <NavigationMenu.Popup>
            <NavigationMenu.Viewport />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  );
}

describe("<NavigationMenu.Content />", () => {
  describe("server-side rendering", () => {
    it("keeps the content mounted (hidden) in the DOM when keepMounted is true", () => {
      expect(renderToStaticMarkup(<NavigationFixture keepMounted server />)).toBe(
        "Item 1content-1 hidden Link 1",
      );
    });

    it("does not keep the content mounted in the DOM when keepMounted is false", () => {
      expect(renderToStaticMarkup(<NavigationFixture server />)).toBe("Item 1");
    });
  });

  it("keeps the content mounted (hidden) post-hydration when keepMounted is true", async () => {
    await render(<NavigationFixture keepMounted />);
    expect(screen.getByText("Item 1")).toBeOnTheScreen();
    expect(screen.queryAllByTestId("content-1", { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.queryByText("Link 1")).toBeNull();
    expect(screen.getByText("Link 1", { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it("does not keep the content mounted post-hydration when keepMounted is false", async () => {
    await render(<NavigationFixture />);
    expect(screen.getByText("Item 1")).toBeOnTheScreen();
    expect(screen.queryByTestId("content-1", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByText("Link 1", { includeHiddenElements: true })).toBeNull();
  });
});
