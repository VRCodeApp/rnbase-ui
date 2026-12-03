import * as React from "react";
import { Image, type ImageProps } from "react-native";
import { Avatar } from "@rnbase-ui/react/avatar";
import { renderToStaticMarkup } from "react-dom/server";
import { fireEvent, render, screen } from "@testing-library/react-native";

const src =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// Serialize the native image props through the public render callback.
function ServerImage(props: ImageProps) {
  return React.createElement("img", {
    src: props.source ? Image.resolveAssetSource(props.source)?.uri : undefined,
    alt: props.accessibilityLabel,
    "aria-hidden": props.accessibilityElementsHidden,
  });
}

describe("<Avatar.Image />", () => {
  describe("prop: keepMounted", () => {
    it("renders the image in the server HTML and resolves cached images on hydration", async () => {
      const serverImage = jest.fn((props: ImageProps) => <ServerImage {...props} />);
      const status = jest.fn();
      function avatar(server: boolean) {
        return (
          <Avatar.Root render={server ? ({ children }) => <>{children}</> : undefined}>
            <Avatar.Image
              keepMounted
              src={src}
              alt="Jane Doe"
              testID="image"
              onLoadingStatusChange={status}
              render={server ? serverImage : undefined}
            />
            <Avatar.Fallback render={server ? ({ children }) => <>{children}</> : undefined}>
              JD
            </Avatar.Fallback>
          </Avatar.Root>
        );
      }
      const markup = renderToStaticMarkup(avatar(true));
      expect(markup).toContain("JD");
      expect(markup).toContain("<img ");
      expect(markup).toContain(`src="${src}"`);
      expect(markup).toContain('aria-hidden="true"');
      expect(serverImage).toHaveBeenCalledTimes(1);
      expect(serverImage).toHaveBeenCalledWith(
        expect.objectContaining({
          source: { uri: src },
          accessibilityLabel: "Jane Doe",
          accessibilityElementsHidden: true,
          importantForAccessibility: "no-hide-descendants",
          "data-loading": "",
        }),
        expect.objectContaining({ imageLoadingStatus: "loading" }),
      );
      expect(status).not.toHaveBeenCalled();

      await render(avatar(false));
      const image = screen.getByTestId("image", { includeHiddenElements: true });
      expect(screen.queryByRole("img")).toBeNull();
      expect(screen.getByText("JD")).toBeVisible();
      await fireEvent(image, "load", {
        nativeEvent: { source: { uri: src, width: 1, height: 1 } },
      });
      expect(screen.getByRole("img", { name: "Jane Doe" })).toBe(image);
      expect(image).toHaveProp("source", { uri: src });
      expect(screen.queryByText("JD")).toBeNull();
      expect(status.mock.calls.map(([value]) => value)).toEqual(["loading", "loaded"]);
    });
  });
});
