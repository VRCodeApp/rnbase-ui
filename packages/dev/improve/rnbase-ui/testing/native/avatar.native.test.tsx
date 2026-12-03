import * as React from "react";
import { Image } from "react-native";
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

describe("Avatar confirmed warm native requests", () => {
  function avatar(image: React.ComponentProps<typeof Avatar.Image>) {
    return (
      <Avatar.Root>
        <Avatar.Fallback testID="fallback">AB</Avatar.Fallback>
        <Avatar.Image testID="image" alt="Profile" style={{ width: 32, height: 32 }} {...image} />
      </Avatar.Root>
    );
  }

  function nativeImage() {
    return screen.getByTestId("image", includeHiddenElements);
  }

  it.each(["default", "only-if-cached"] as const)(
    "previews an exact confirmed %s source while delivering the real loading and load callbacks",
    async (cache) => {
      const uri = `https://warm-avatar.test/${cache}.png`;
      const source = { uri, cache };
      const queryCache = jest
        .spyOn(Image, "queryCache")
        .mockResolvedValue({ [uri]: "disk/memory" });
      const seed = await render(avatar({ source }));
      expect(nativeImage()).toHaveStyle({ width: 1, height: 1, opacity: 0 });
      expect(screen.getByTestId("fallback")).toBeOnTheScreen();

      await fireEvent(nativeImage(), "load", load);
      await fireEvent(nativeImage(), "load", load);
      expect(queryCache).toHaveBeenCalledTimes(1);
      expect(queryCache).toHaveBeenCalledWith([uri]);
      await seed.unmount();

      const onLoad = jest.fn();
      const onLoadingStatusChange = jest.fn();
      await render(avatar({ source: { ...source }, onLoad, onLoadingStatusChange }));
      const image = nativeImage();
      expect(image).toHaveProp("source", source);
      expect(image).toHaveStyle({ width: 32, height: 32 });
      expect(screen.queryByTestId("fallback")).toBeNull();
      expect(onLoad).not.toHaveBeenCalled();
      expect(onLoadingStatusChange.mock.calls).toEqual([["loading"]]);

      await fireEvent(image, "load", load);
      expect(screen.getByTestId("image")).toBe(image);
      expect(onLoad).toHaveBeenCalledWith(load);
      expect(onLoadingStatusChange.mock.calls).toEqual([["loading"], ["loaded"]]);
      expect(queryCache).toHaveBeenCalledTimes(1);
      queryCache.mockRestore();
    },
  );

  it("uses the loading probe for a cache miss, a new URL, or changed request headers", async () => {
    const uri = "https://warm-avatar.test/matching.png";
    const missed = "https://warm-avatar.test/miss.png";
    const queryCache = jest
      .spyOn(Image, "queryCache")
      .mockResolvedValueOnce({ [uri]: "memory" })
      .mockResolvedValueOnce({});
    const seed = await render(avatar({ source: { uri } }));
    await fireEvent(nativeImage(), "load", load);
    await seed.unmount();
    const miss = await render(avatar({ source: { uri: missed } }));
    await fireEvent(nativeImage(), "load", load);
    await miss.unmount();
    expect(queryCache.mock.calls).toEqual([[[uri]], [[missed]]]);

    const oldOnLoad = jest.fn();
    const switched = await render(avatar({ source: { uri }, onLoad: oldOnLoad }));
    expect(screen.queryByTestId("fallback")).toBeNull();
    const oldHostLoad = nativeImage().props.onLoad;
    await switched.rerender(avatar({ source: { uri, headers: { Authorization: "different" } } }));
    expect(screen.getByTestId("fallback")).toBeOnTheScreen();
    await act(() => oldHostLoad(load));
    expect(oldOnLoad).not.toHaveBeenCalled();
    expect(nativeImage()).toHaveStyle({ opacity: 0 });
    expect(queryCache).toHaveBeenCalledTimes(2);
    await switched.unmount();

    for (const source of [
      { uri: missed },
      { uri: "https://warm-avatar.test/new.png" },
      { uri, headers: { Authorization: "different" } },
    ]) {
      const mounted = await render(avatar({ source }));
      expect(screen.getByTestId("fallback")).toBeOnTheScreen();
      expect(nativeImage()).toHaveStyle({ opacity: 0, width: 1, height: 1 });
      expect(nativeImage()).toHaveProp("source", source);
      await mounted.unmount();
    }
    queryCache.mockRestore();
  });

  it("restores the error fallback and forgets a confirmed source when its new host fails", async () => {
    const uri = "https://warm-avatar.test/evicted.png";
    const source = { uri };
    const queryCache = jest.spyOn(Image, "queryCache").mockResolvedValue({ [uri]: "disk" });
    const seed = await render(avatar({ source }));
    await fireEvent(nativeImage(), "load", load);
    await seed.unmount();

    const onError = jest.fn();
    const onLoadingStatusChange = jest.fn();
    const mounted = await render(avatar({ source, onError, onLoadingStatusChange }));
    const image = nativeImage();
    expect(screen.queryByTestId("fallback")).toBeNull();
    await fireEvent(image, "error", error);
    expect(onError).toHaveBeenCalledWith(error);
    expect(onLoadingStatusChange.mock.calls).toEqual([["loading"], ["error"]]);
    expect(screen.getByTestId("fallback")).toBeOnTheScreen();
    expect(screen.queryByTestId("image", includeHiddenElements)).toBeNull();
    await mounted.unmount();

    await render(avatar({ source }));
    expect(screen.getByTestId("fallback")).toBeOnTheScreen();
    expect(nativeImage()).toHaveStyle({ opacity: 0 });
    queryCache.mockRestore();
  });

  it("restores the ordinary loading probe if a warm host still has no load result", async () => {
    jest.useFakeTimers();
    const uri = "https://warm-avatar.test/slow.png";
    const source = { uri };
    const queryCache = jest.spyOn(Image, "queryCache").mockResolvedValue({ [uri]: "memory" });
    try {
      const seed = await render(avatar({ source }));
      await fireEvent(nativeImage(), "load", load);
      await seed.unmount();

      const onLoad = jest.fn();
      await render(avatar({ source, onLoad }));
      expect(screen.queryByTestId("fallback")).toBeNull();
      const image = nativeImage();
      await act(() => jest.advanceTimersByTime(100));
      expect(screen.getByTestId("fallback")).toBeOnTheScreen();
      expect(nativeImage()).toBe(image);
      expect(image).toHaveStyle({ opacity: 0 });

      await fireEvent(image, "load", load);
      expect(onLoad).toHaveBeenCalledWith(load);
      expect(screen.queryByTestId("fallback")).toBeNull();
    } finally {
      queryCache.mockRestore();
      jest.useRealTimers();
    }
  });
});
