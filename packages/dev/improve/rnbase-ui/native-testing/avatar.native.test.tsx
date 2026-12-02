import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Avatar } from "@rnbase-ui/react/avatar";

const load = { nativeEvent: { source: { width: 20, height: 20, uri: "avatar.png" } } };
const error = { nativeEvent: { error: "Image could not be loaded" } };
const includeHiddenElements = { includeHiddenElements: true };

describe("Avatar native Image lifecycle", () => {
  // AvatarImage.test.tsx and AvatarFallback.test.tsx — transitions, errors, and fallback delay.
  it("shows the fallback until the native Image loads and restores it after removing the image", async () => {
    const change = jest.fn();
    const onLoad = jest.fn();
    const widget = (show: boolean) => (
      <Avatar.Root>
        {show && (
          <Avatar.Image
            testID="image"
            alt="Profile"
            src="https://example.com/avatar.png"
            style={{ width: 24, height: 24 }}
            onLoadingStatusChange={change}
            onLoad={onLoad}
          />
        )}
        <Avatar.Fallback>AB</Avatar.Fallback>
      </Avatar.Root>
    );
    const { rerender } = await render(widget(true));
    expect(screen.getByText("AB")).toBeOnTheScreen();
    expect(screen.queryByRole("img", { name: "Profile" })).toBeNull();
    expect(screen.getByTestId("image", includeHiddenElements)).toHaveStyle({ opacity: 0 });
    await fireEvent(screen.getByTestId("image", includeHiddenElements), "load", load);
    expect(screen.getByRole("img", { name: "Profile" })).toHaveStyle({ width: 24, height: 24 });
    expect(onLoad).toHaveBeenCalledWith(load);
    expect(screen.queryByText("AB")).toBeNull();
    expect(change.mock.calls).toEqual([["loading"], ["loaded"]]);
    await rerender(widget(false));
    expect(screen.getByText("AB")).toBeOnTheScreen();
  });

  it("keeps an errored image mounted behind a delayed fallback and reloads a new source", async () => {
    jest.useFakeTimers();
    try {
      const change = jest.fn();
      const widget = (uri: string) => (
        <Avatar.Root>
          <Avatar.Image
            testID="image"
            alt="Profile"
            source={{ uri }}
            keepMounted
            onLoadingStatusChange={change}
          />
          <Avatar.Fallback delay={100}>AB</Avatar.Fallback>
        </Avatar.Root>
      );
      const { rerender } = await render(widget("https://example.com/first.png"));
      expect(screen.queryByText("AB")).toBeNull();
      await fireEvent(screen.getByTestId("image", includeHiddenElements), "error", error);
      expect(screen.getByTestId("image", includeHiddenElements).props["data-error"]).toBe("");
      expect(screen.queryByRole("img")).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(100);
      });
      expect(screen.getByText("AB")).toBeOnTheScreen();
      await rerender(widget("https://example.com/second.png"));
      const image = screen.getByTestId("image", includeHiddenElements);
      expect(image.props["data-loading"]).toBe("");
      await fireEvent(image, "load", load);
      expect(screen.getByRole("img", { name: "Profile" })).toBeOnTheScreen();
      expect(screen.queryByText("AB")).toBeNull();
      expect(change.mock.calls).toEqual([["loading"], ["error"], ["loading"], ["loaded"]]);
    } finally {
      jest.useRealTimers();
    }
  });

  it("keeps the native image ref and explicit ARIA visibility when the user cancels a load error", async () => {
    const imageRef = jest.fn();
    const change = jest.fn();
    const onError = jest.fn((event: Parameters<NonNullable<Avatar.Image.Props["onError"]>>[0]) =>
      event.preventBaseUIHandler(),
    );
    const result = await render(
      <Avatar.Root>
        <Avatar.Image
          ref={imageRef}
          testID="image"
          aria-hidden={false}
          keepMounted
          src="https://example.com/avatar.png"
          onError={onError}
          onLoadingStatusChange={change}
        />
        <Avatar.Fallback>AB</Avatar.Fallback>
      </Avatar.Root>,
    );
    const image = screen.getByTestId("image");
    const nativeImage = imageRef.mock.calls[0][0];
    expect(nativeImage).not.toBeNull();
    expect(image.props.accessibilityElementsHidden).toBe(false);

    await fireEvent(image, "error", { ...error });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(change.mock.calls).toEqual([["loading"]]);
    expect(image.props["data-loading"]).toBe("");
    expect(screen.getByText("AB")).toBeVisible();

    await fireEvent(image, "load", { ...load });
    expect(screen.getByTestId("image").props.accessibilityElementsHidden).toBe(false);
    expect(change.mock.calls).toEqual([["loading"], ["loaded"]]);
    expect(screen.queryByText("AB")).toBeNull();
    expect(imageRef.mock.calls).toEqual([[nativeImage]]);

    await result.unmount();
    expect(imageRef.mock.calls).toEqual([[nativeImage], [null]]);
  });

  it("loads a native source set without src and removes the default image after error", async () => {
    const change = jest.fn();
    await render(
      <Avatar.Root>
        <Avatar.Image
          testID="image"
          alt="Profile"
          srcSet="https://example.com/avatar.png 1x"
          onLoadingStatusChange={change}
        />
        <Avatar.Fallback>AB</Avatar.Fallback>
      </Avatar.Root>,
    );
    const image = screen.getByTestId("image", includeHiddenElements);
    expect(image.props.srcSet).toBe("https://example.com/avatar.png 1x");
    await fireEvent(image, "error", error);
    expect(screen.queryByTestId("image", includeHiddenElements)).toBeNull();
    expect(screen.getByText("AB")).toBeOnTheScreen();
    expect(change.mock.calls).toEqual([["loading"], ["error"]]);
  });
});
