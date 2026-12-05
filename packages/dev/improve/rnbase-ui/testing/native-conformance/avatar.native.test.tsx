import * as React from "react";
import { Animated, Image, Pressable, Text } from "react-native";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Avatar } from "@rnbase-ui/react/avatar";

const source = { uri: "https://example.test/avatar.png" };

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});

async function deliverImageEvent(event: "load" | "error", imageSource = source) {
  const nativeEvent =
    event === "load"
      ? { source: { ...imageSource, width: 12, height: 12 } }
      : { error: "Could not load image" };
  await fireEvent(screen.getByTestId("image", { includeHiddenElements: true }), event, {
    nativeEvent,
  });
}

function DelayedFallback({ delay }: { delay?: number }) {
  return (
    <Avatar.Root>
      <Avatar.Image />
      <Avatar.Fallback delay={delay}>AC</Avatar.Fallback>
    </Avatar.Root>
  );
}

describe("<Avatar.Image />", () => {
  it("passes native image props to the rendered image", async () => {
    const srcSet = `${source.uri} 1x, https://example.test/avatar@2x.png 2x`;
    await render(
      <Avatar.Root>
        <Avatar.Image
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          testID="image"
          src={source.uri}
          srcSet={srcSet}
        />
      </Avatar.Root>,
    );

    await deliverImageEvent("load");
    expect(screen.getByTestId("image").props).toMatchObject({
      crossOrigin: "anonymous",
      referrerPolicy: "no-referrer",
      srcSet,
      source,
    });
  });

  it("passes responsive image props to the loading probe", async () => {
    const fallback = { uri: "https://example.test/fallback.png" };
    const srcSet = `${source.uri} 1x, https://example.test/avatar@2x.png 2x`;
    await render(
      <Avatar.Root>
        <Avatar.Image src={fallback.uri} srcSet={srcSet} testID="image" />
        <Avatar.Fallback>JD</Avatar.Fallback>
      </Avatar.Root>,
    );

    const probe = screen.getByTestId("image", { includeHiddenElements: true });
    expect(probe).not.toBeVisible();
    expect(probe.props).toMatchObject({ source: fallback, srcSet });
    expect(screen.getByText("JD")).toBeVisible();
  });

  it("shows the image when only srcSet is provided", async () => {
    const srcSet = `${source.uri} 1x`;
    await render(
      <Avatar.Root>
        <Avatar.Image testID="image" srcSet={srcSet} />
        <Avatar.Fallback>JD</Avatar.Fallback>
      </Avatar.Root>,
    );

    await deliverImageEvent("load");
    expect(screen.getByTestId("image")).toHaveProp("srcSet", srcSet);
    expect(screen.queryByText("JD")).toBeNull();
  });

  describe("prop: onLoadingStatusChange", () => {
    async function expectStatusAfterEvent(event: "load" | "error", status: "loaded" | "error") {
      const onLoadingStatusChange = jest.fn();
      await render(
        <Avatar.Root>
          <Avatar.Image
            source={source}
            testID="image"
            onLoadingStatusChange={onLoadingStatusChange}
          />
        </Avatar.Root>,
      );
      await waitFor(() => expect(onLoadingStatusChange).toHaveBeenCalledWith("loading"));

      await deliverImageEvent(event);

      await waitFor(() => {
        expect(onLoadingStatusChange.mock.calls.map(([value]) => value)).toEqual([
          "loading",
          status,
        ]);
      });
    }

    it("fires when the image loads", async () => {
      await expectStatusAfterEvent("load", "loaded");
    });

    it("fires when the image errors", async () => {
      await expectStatusAfterEvent("error", "error");
    });

    it("fires for cached image errors without emitting idle", async () => {
      const status = jest.fn();
      const onError = jest.fn();
      const cacheOnly = { ...source, cache: "only-if-cached" as const };
      await render(
        <Avatar.Root>
          <Avatar.Image
            testID="image"
            source={cacheOnly}
            onLoadingStatusChange={status}
            onError={onError}
          />
          <Avatar.Fallback>JD</Avatar.Fallback>
        </Avatar.Root>,
      );
      const probe = screen.getByTestId("image", { includeHiddenElements: true });
      expect(probe).toHaveProp("source", cacheOnly);
      expect(status.mock.calls).toEqual([["loading"]]);
      const nativeEvent = { error: "Error decoding image data" };
      await fireEvent(probe, "error", { nativeEvent });
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0][0].nativeEvent).toBe(nativeEvent);
      expect(status.mock.calls).toEqual([["loading"], ["error"]]);
      expect(screen.getByText("JD")).toBeVisible();
    });
  });

  describe("prop: keepMounted", () => {
    it("mounts the image while loading without preloading it", async () => {
      const prefetch = jest.spyOn(Image, "prefetch");
      const getSize = jest.spyOn(Image, "getSize");
      await render(
        <Avatar.Root>
          <Avatar.Image keepMounted source={source} testID="image" />
          <Avatar.Fallback>JD</Avatar.Fallback>
        </Avatar.Root>,
      );

      const image = screen.getByTestId("image", { includeHiddenElements: true });
      expect(image).toHaveProp("source", source);
      expect(image).toHaveProp("data-loading", "");
      expect(screen.getByText("JD")).toBeVisible();
      expect(prefetch).not.toHaveBeenCalled();
      expect(getSize).not.toHaveBeenCalled();
    });

    it("loads the image without a detached preload", async () => {
      const prefetch = jest.spyOn(Image, "prefetch");
      const getSize = jest.spyOn(Image, "getSize");
      const onLoad = jest.fn();
      await render(
        <Avatar.Root>
          <Avatar.Image keepMounted source={source} testID="image" alt="Jane Doe" onLoad={onLoad} />
          <Avatar.Fallback>JD</Avatar.Fallback>
        </Avatar.Root>,
      );

      const image = screen.getByTestId("image", { includeHiddenElements: true });
      expect(image).toHaveProp("source", source);
      await deliverImageEvent("load");
      expect(screen.getByRole("img", { name: "Jane Doe" })).toBe(image);
      expect(screen.queryByText("JD")).toBeNull();
      expect(onLoad).toHaveBeenCalledTimes(1);
      expect(prefetch).not.toHaveBeenCalled();
      expect(getSize).not.toHaveBeenCalled();
    });

    it("does not override source props in a render callback", async () => {
      const srcSet = `${source.uri} 1x`;
      await render(
        <Avatar.Root>
          <Avatar.Image
            keepMounted
            render={({ children: _children, ...props }) => (
              <Image alt="" testID="image" source={source} srcSet={srcSet} {...props} />
            )}
          />
          <Avatar.Fallback>JD</Avatar.Fallback>
        </Avatar.Root>,
      );

      const image = screen.getByTestId("image", { includeHiddenElements: true });
      expect(image).toHaveProp("source", source);
      expect(image).toHaveProp("srcSet", srcSet);
      await deliverImageEvent("load");
      expect(screen.getByTestId("image")).toBe(image);
      expect(screen.queryByText("JD")).toBeNull();
    });

    it("resets the status when the source changes to an unloaded one", async () => {
      const onLoadingStatusChange = jest.fn();
      const missing = { uri: "https://example.test/missing-avatar.png" };
      function Test({ imageSource }: { imageSource: typeof source }) {
        return (
          <Avatar.Root>
            <Avatar.Image
              keepMounted
              src={imageSource.uri}
              style={() => ({ width: 96, height: 96, opacity: 0.75 })}
              testID="image"
              onLoadingStatusChange={onLoadingStatusChange}
            />
            <Avatar.Fallback>JD</Avatar.Fallback>
          </Avatar.Root>
        );
      }
      const { rerender } = await render(<Test imageSource={source} />);
      await deliverImageEvent("load");
      const loaded = screen.getByTestId("image");
      expect(loaded).toHaveStyle({ width: 96, height: 96, opacity: 0.75 });
      expect(screen.queryByText("JD")).toBeNull();

      await rerender(<Test imageSource={missing} />);
      const pending = screen.getByTestId("image", { includeHiddenElements: true });
      expect(pending).not.toBe(loaded);
      expect(loaded).not.toBeOnTheScreen();
      expect(pending).toHaveProp("source", missing);
      expect(pending).toHaveProp("data-loading", "");
      expect(pending).toHaveStyle({ width: 96, height: 96, opacity: 0 });
      expect(pending).toHaveProp("accessible", false);
      expect(screen.queryByTestId("image")).toBeNull();
      expect(screen.getByText("JD")).toBeVisible();
      await deliverImageEvent("error", missing);
      expect(screen.getByTestId("image", { includeHiddenElements: true })).toBe(pending);
      expect(pending).toHaveProp("data-error", "");
      expect(pending).toHaveStyle({ width: 96, height: 96, opacity: 0 });
      expect(pending).toHaveProp("accessible", false);
      expect(pending).not.toHaveProp("data-starting-style");
      expect(pending).not.toHaveProp("data-ending-style");
      expect(screen.queryByTestId("image")).toBeNull();
      expect(screen.getByText("JD")).toBeVisible();
      expect(onLoadingStatusChange.mock.calls.map(([status]) => status)).toEqual([
        "loading",
        "loaded",
        "loading",
        "error",
      ]);
    });

    it("allows a stock default source to draw while the request is loading", async () => {
      const defaultSource = { uri: "https://example.test/placeholder.png" };
      await render(
        <Avatar.Root>
          <Avatar.Image
            keepMounted
            source={source}
            defaultSource={defaultSource}
            style={{ width: 96, height: 96, opacity: 0.75 }}
            testID="image"
          />
        </Avatar.Root>,
      );
      const pending = screen.getByTestId("image", { includeHiddenElements: true });
      expect(pending).toHaveProp("defaultSource", defaultSource);
      expect(pending).toHaveStyle({ width: 96, height: 96, opacity: 0.75 });
      expect(pending).toHaveProp("accessible", false);
    });

    it("resets the status when a rendered image changes source", async () => {
      const onLoadingStatusChange = jest.fn();
      const nextSource = { uri: "https://example.test/avatar-next.png" };

      function Test({ imageSource }: { imageSource: typeof source }) {
        return (
          <Avatar.Root>
            <Avatar.Image
              keepMounted
              onLoadingStatusChange={onLoadingStatusChange}
              render={<Image alt="" source={imageSource} testID="image" />}
            />
            <Avatar.Fallback>JD</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { rerender } = await render(<Test imageSource={source} />);
      await deliverImageEvent("load");
      await waitFor(() => expect(screen.queryByText("JD")).toBeNull());
      onLoadingStatusChange.mockClear();

      await rerender(<Test imageSource={nextSource} />);
      await waitFor(() => expect(onLoadingStatusChange).toHaveBeenCalledWith("loading"));
      expect(screen.getByText("JD")).toBeOnTheScreen();

      await deliverImageEvent("load", nextSource);
      await waitFor(() => expect(screen.queryByText("JD")).toBeNull());
      expect(onLoadingStatusChange.mock.calls.map(([status]) => status)).toEqual([
        "loading",
        "loaded",
      ]);
    });

    async function expectLoadedStatusAfterRenderChange(
      ImageHost: React.ElementType<React.ComponentProps<typeof Image>>,
    ) {
      const onLoadingStatusChange = jest.fn();

      function Test({ opacity }: { opacity: number }) {
        return (
          <Avatar.Root>
            <Avatar.Image
              keepMounted
              onLoadingStatusChange={onLoadingStatusChange}
              render={<ImageHost alt="" source={source} style={{ opacity }} testID="image" />}
            />
            <Avatar.Fallback>JD</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { rerender } = await render(<Test opacity={0.5} />);
      await deliverImageEvent("load");
      await waitFor(() => expect(screen.queryByText("JD")).toBeNull());
      onLoadingStatusChange.mockClear();

      await rerender(<Test opacity={0.75} />);
      expect(screen.getByTestId("image")).toHaveStyle({ opacity: 0.75 });
      expect(screen.queryByText("JD")).toBeNull();
      expect(onLoadingStatusChange).not.toHaveBeenCalled();
    }

    it("preserves loaded status when the render element changes", async () => {
      await expectLoadedStatusAfterRenderChange(Image);
    });

    it("keeps the status reported by an element that does not forward a ref", async () => {
      const DetachedRefImage = React.forwardRef<
        React.ComponentRef<typeof Image>,
        React.ComponentPropsWithoutRef<typeof Image>
      >(function DetachedRefImage(props, _ref) {
        return <Image {...props} />;
      });
      await expectLoadedStatusAfterRenderChange(DetachedRefImage);
    });
  });

  describe("animations", () => {
    it("triggers enter animation via data-starting-style when mounting", async () => {
      const opacity = new Animated.Value(0);
      const finish = jest.fn();
      function AnimatedAvatar({
        starting,
        ...props
      }: React.ComponentProps<typeof Image> & { starting: boolean }) {
        React.useLayoutEffect(() => {
          if (!starting) return;
          Animated.timing(opacity, { toValue: 1, duration: 64, useNativeDriver: false }).start(
            finish,
          );
        }, [starting]);
        return <Animated.Image {...props} style={[props.style, { opacity }]} />;
      }
      function Test() {
        const [show, setShow] = React.useState(false);
        return (
          <>
            <Pressable role="button" onPress={() => setShow(true)}>
              <Text>Show image</Text>
            </Pressable>
            <Avatar.Root>
              <Avatar.Image
                source={show ? source : undefined}
                testID="image"
                render={({ children: _children, ...props }, state) => (
                  <AnimatedAvatar {...props} starting={state.transitionStatus === "starting"} />
                )}
              />
              <Avatar.Fallback>JD</Avatar.Fallback>
            </Avatar.Root>
          </>
        );
      }

      await render(<Test />);
      expect(screen.queryByTestId("image", { includeHiddenElements: true })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Show image" }));
      const image = screen.getByTestId("image", { includeHiddenElements: true });
      expect(image).not.toHaveProp("data-starting-style");
      expect(screen.getByText("JD")).toBeVisible();
      await deliverImageEvent("load");
      expect(image).toHaveProp("data-starting-style", "");
      expect(image).toHaveStyle({ opacity: 0 });
      expect(finish).not.toHaveBeenCalled();

      await act(() => jest.advanceTimersByTime(96));
      expect(finish).toHaveBeenCalledTimes(1);
      expect(finish).toHaveBeenCalledWith({ finished: true });
      expect(screen.getByTestId("image")).toBe(image);
      expect(image).toHaveStyle({ opacity: 1 });
      expect(image).not.toHaveProp("data-starting-style");
      expect(screen.queryByText("JD")).toBeNull();
    });

    it("applies data-ending-style before unmount", async () => {
      const opacity = new Animated.Value(1);
      const finished = jest.fn();
      const onExit = jest.fn((complete: () => void) => {
        const animation = Animated.timing(opacity, {
          toValue: 0,
          duration: 64,
          useNativeDriver: false,
        });
        animation.start((result) => {
          finished(result);
          if (result.finished) complete();
        });
        return () => animation.stop();
      });
      const status = jest.fn();

      function Test() {
        const [show, setShow] = React.useState(true);
        return (
          <>
            <Pressable role="button" onPress={() => setShow(false)}>
              <Text>Hide image</Text>
            </Pressable>
            <Avatar.Root>
              <Avatar.Image
                source={show ? source : undefined}
                testID="image"
                onLoadingStatusChange={status}
                onExit={onExit}
                render={({ children: _children, ...props }) => (
                  <Animated.Image
                    {...props}
                    style={[props.style, { opacity, width: 24, height: 24 }]}
                  />
                )}
              />
              <Avatar.Fallback>JD</Avatar.Fallback>
            </Avatar.Root>
          </>
        );
      }

      await render(<Test />);
      await deliverImageEvent("load");
      const image = screen.getByTestId("image");
      expect(image).toBeVisible();
      await fireEvent.press(screen.getByRole("button", { name: "Hide image" }));

      expect(screen.getByTestId("image", { includeHiddenElements: true })).toBe(image);
      expect(image).toHaveProp("source", source);
      expect(image).toHaveProp("data-ending-style", "");
      expect(image).toHaveStyle({ width: 24, height: 24, opacity: 1 });
      expect(image).not.toHaveProp("data-error");
      expect(image).not.toHaveProp("data-loading");
      expect(screen.getByText("JD")).toBeVisible();
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(finished).not.toHaveBeenCalled();

      await act(() => jest.advanceTimersByTime(96));
      expect(finished).toHaveBeenCalledWith({ finished: true });
      expect(finished).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("image", { includeHiddenElements: true })).toBeNull();
      expect(screen.getByText("JD")).toBeVisible();
      expect(status.mock.calls).toEqual([["loading"], ["loaded"], ["error"]]);
    });

    it("keeps a replacement request alive throughout the old image's exit", async () => {
      const pending = { uri: "https://example.test/next.png" };
      const status = jest.fn();
      const onLoad = jest.fn();
      const onError = jest.fn();
      const cleanup = jest.fn();
      const onExit = jest.fn((_complete: () => void) => cleanup);
      const loaded = { nativeEvent: { source: { ...source, width: 12, height: 12 } } };
      const failed = { nativeEvent: { error: "Could not load image" } };
      const hidden = { includeHiddenElements: true };
      const imageRef = jest.fn();

      function Test({ imageSource }: { imageSource: typeof source }) {
        return (
          <Avatar.Root>
            <Avatar.Image
              source={imageSource}
              testID={imageSource === source ? "first" : "next"}
              ref={imageRef}
              onLoadingStatusChange={status}
              onLoad={onLoad}
              onError={onError}
              onExit={onExit}
            />
            <Avatar.Fallback>JD</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { rerender } = await render(<Test imageSource={source} />);
      const first = screen.getByTestId("first", hidden);
      await fireEvent(first, "load", loaded);
      const oldError = first.props.onError;
      const firstRef = imageRef.mock.lastCall?.[0];
      await rerender(<Test imageSource={pending} />);

      const replacement = screen.getByTestId("next", hidden);
      expect(screen.getByTestId("first", hidden)).toBe(first);
      expect(first).toHaveProp("data-ending-style", "");
      expect(first).toHaveProp("source", source);
      expect(imageRef.mock.lastCall?.[0]).toBe(firstRef);
      expect(replacement).toHaveProp("source", pending);
      expect(replacement).not.toBeVisible();
      expect(screen.getByText("JD")).toBeVisible();

      await act(() => oldError(failed));
      expect(onError).not.toHaveBeenCalled();
      expect(status.mock.calls).toEqual([["loading"], ["loaded"], ["loading"]]);

      const complete = onExit.mock.calls[0][0];
      await act(() => complete());
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("first", hidden)).toBeNull();
      expect(screen.getByTestId("next", hidden)).toBe(replacement);
      expect(imageRef.mock.lastCall?.[0]).not.toBe(firstRef);

      await fireEvent(replacement, "load", {
        nativeEvent: { source: { ...pending, width: 12, height: 12 } },
      });
      expect(screen.getByTestId("next")).toBe(replacement);
      expect(replacement).toBeVisible();
      expect(onLoad).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("JD")).toBeNull();
      expect(status.mock.calls).toEqual([["loading"], ["loaded"], ["loading"], ["loaded"]]);
    });

    it("cleans up interrupted exits and ignores retired requests and completions", async () => {
      const pending = { uri: "https://example.test/next.png" };
      const hidden = { includeHiddenElements: true };
      const loaded = { nativeEvent: { source: { ...source, width: 12, height: 12 } } };
      const failed = { nativeEvent: { error: "Could not load image" } };
      const cleanup = jest.fn();
      const onExit = jest.fn((_complete: () => void) => cleanup);
      const onLoad = jest.fn();
      const status = jest.fn();

      function Test({ id, imageSource }: { id: string; imageSource: typeof source }) {
        return (
          <Avatar.Root>
            <Avatar.Image
              onExit={onExit}
              onLoadingStatusChange={status}
              render={<Image source={imageSource} testID={id} onLoad={onLoad} />}
            />
            <Avatar.Fallback>JD</Avatar.Fallback>
          </Avatar.Root>
        );
      }

      const { rerender, unmount } = await render(<Test id="first" imageSource={source} />);
      const first = screen.getByTestId("first", hidden);
      await fireEvent(first, "load", loaded);
      const firstLoad = first.props.onLoad;
      await rerender(<Test id="retired" imageSource={pending} />);
      const retiredLoad = screen.getByTestId("retired", hidden).props.onLoad;
      await rerender(<Test id="returning" imageSource={source} />);

      const returning = screen.getByTestId("returning", hidden);
      expect(returning).not.toBe(first);
      expect(returning).not.toBeVisible();
      expect(screen.queryByTestId("retired", hidden)).toBeNull();
      expect(first).toHaveProp("data-ending-style", "");
      expect(onExit).toHaveBeenCalledTimes(1);

      await act(() => {
        firstLoad(loaded);
        retiredLoad({ nativeEvent: { source: { ...pending, width: 12, height: 12 } } });
      });
      expect(onLoad).toHaveBeenCalledTimes(1);
      expect(status.mock.calls).toEqual([["loading"], ["loaded"], ["loading"]]);

      await fireEvent(returning, "load", loaded);
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("first", hidden)).toBeNull();
      expect(screen.getByTestId("returning")).toBe(returning);
      expect(returning).toHaveProp("data-starting-style", "");
      expect(screen.queryByText("JD")).toBeNull();

      const completeFirstExit = onExit.mock.calls[0][0];
      await fireEvent(returning, "error", failed);
      expect(returning).toHaveProp("data-ending-style", "");
      expect(onExit).toHaveBeenCalledTimes(2);
      await act(() => completeFirstExit());
      expect(screen.getByTestId("returning", hidden)).toBe(returning);
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(status.mock.calls).toEqual([
        ["loading"],
        ["loaded"],
        ["loading"],
        ["loaded"],
        ["error"],
      ]);

      const completeSecondExit = onExit.mock.calls[1][0];
      await unmount();
      expect(cleanup).toHaveBeenCalledTimes(2);
      await act(() => completeSecondExit());
      expect(status).toHaveBeenCalledTimes(5);
    });

    it("does not apply the not-loaded state attributes without keepMounted", async () => {
      const onLoadingStatusChange = jest.fn();
      const onExit = jest.fn((_complete: () => void) => {});
      await render(
        <Avatar.Root>
          <Avatar.Image
            source={source}
            testID="image"
            onExit={onExit}
            onLoadingStatusChange={onLoadingStatusChange}
          />
          <Avatar.Fallback>JD</Avatar.Fallback>
        </Avatar.Root>,
      );

      const image = screen.getByTestId("image", { includeHiddenElements: true });
      expect(image).not.toHaveProp("data-loading");
      expect(image).not.toHaveProp("data-error");
      await deliverImageEvent("load");
      expect(image).toBeVisible();
      expect(image).not.toHaveProp("data-loading");
      expect(image).not.toHaveProp("data-error");
      const staleLoad = image.props.onLoad;
      await deliverImageEvent("error");
      expect(screen.getByTestId("image", { includeHiddenElements: true })).toBe(image);
      expect(image).toHaveProp("data-ending-style", "");
      expect(image).not.toHaveProp("data-error");
      expect(image).not.toHaveProp("data-loading");
      expect(screen.getByText("JD")).toBeVisible();
      await act(() => staleLoad({ nativeEvent: { source: { ...source, width: 12, height: 12 } } }));
      expect(onLoadingStatusChange.mock.calls.map(([status]) => status)).toEqual([
        "loading",
        "loaded",
        "error",
      ]);
      await act(() => onExit.mock.calls[0][0]());
      expect(screen.queryByTestId("image", { includeHiddenElements: true })).toBeNull();
    });

    it("does not apply data-ending-style with keepMounted", async () => {
      const nextSource = { uri: "https://example.test/avatar-next.png" };
      const onExit = jest.fn();
      function Test({ imageSource }: { imageSource: typeof source }) {
        return (
          <Avatar.Root>
            <Avatar.Image keepMounted source={imageSource} testID="image" onExit={onExit} />
            <Avatar.Fallback>JD</Avatar.Fallback>
          </Avatar.Root>
        );
      }
      const { rerender } = await render(<Test imageSource={source} />);
      await deliverImageEvent("load");
      expect(screen.getByTestId("image")).not.toHaveProp("data-loading");

      await rerender(<Test imageSource={nextSource} />);
      const nextImage = screen.getByTestId("image", { includeHiddenElements: true });
      expect(nextImage).toHaveProp("source", nextSource);
      expect(nextImage).not.toHaveProp("data-ending-style");
      expect(nextImage).toHaveProp("data-loading", "");
      expect(onExit).not.toHaveBeenCalled();
    });
  });
});

describe("<Avatar.Fallback />", () => {
  function ToggleImage({ onFallbackEnding }: { onFallbackEnding?: () => void }) {
    const [showImage, setShowImage] = React.useState(false);
    return (
      <>
        <Pressable role="button" onPress={() => setShowImage(true)}>
          <Text>Show image</Text>
        </Pressable>
        <Avatar.Root>
          <Avatar.Image source={showImage ? source : undefined} testID="image" />
          <Avatar.Fallback
            testID="fallback"
            style={(state) => {
              if (state.imageLoadingStatus === "loaded") onFallbackEnding?.();
              return {};
            }}
          >
            AC
          </Avatar.Fallback>
        </Avatar.Root>
      </>
    );
  }

  it("keeps fallback mounted and image unmounted while the image is loading", async () => {
    await render(<ToggleImage />);
    expect(screen.queryByTestId("image", { includeHiddenElements: true })).toBeNull();
    const fallback = screen.getByTestId("fallback");
    expect(fallback).toBeVisible();

    await userEvent.setup().press(screen.getByRole("button", { name: "Show image" }));
    expect(screen.getByTestId("fallback")).toBe(fallback);
    expect(fallback).toBeVisible();
    const probe = screen.getByTestId("image", { includeHiddenElements: true });
    expect(probe).toHaveStyle({ position: "absolute", opacity: 0, width: 1, height: 1 });
    expect(probe).not.toBeVisible();
  });

  describe("regression", () => {
    it("keeps only one of image or fallback mounted when switching to image", async () => {
      const onFallbackEnding = jest.fn();
      await render(<ToggleImage onFallbackEnding={onFallbackEnding} />);
      expect(screen.queryByTestId("image", { includeHiddenElements: true })).toBeNull();
      expect(screen.getByTestId("fallback")).toBeVisible();

      await userEvent.setup().press(screen.getByRole("button", { name: "Show image" }));
      const probe = screen.getByTestId("image", { includeHiddenElements: true });
      expect(probe).not.toBeVisible();
      expect(screen.getByTestId("fallback")).toBeVisible();

      await deliverImageEvent("load");
      expect(screen.getByTestId("image")).toBe(probe);
      expect(probe).toBeVisible();
      expect(screen.queryByTestId("fallback", { includeHiddenElements: true })).toBeNull();
      expect(onFallbackEnding).not.toHaveBeenCalled();
    });
  });

  it("should not render the children if the image loaded", async () => {
    await render(
      <Avatar.Root>
        <Avatar.Image source={source} testID="image" />
        <Avatar.Fallback testID="fallback" />
      </Avatar.Root>,
    );
    await deliverImageEvent("load");
    await waitFor(() => expect(screen.queryByTestId("fallback")).toBeNull());
  });

  it("should render the fallback if the image fails to load", async () => {
    await render(
      <Avatar.Root>
        <Avatar.Image source={source} testID="image" />
        <Avatar.Fallback>AC</Avatar.Fallback>
      </Avatar.Root>,
    );
    await deliverImageEvent("error");
    await waitFor(() => expect(screen.queryByText("AC")).not.toBeNull());
  });

  it("shows the fallback when a loaded image is unmounted", async () => {
    function Example() {
      const [showImage, setShowImage] = React.useState(true);
      return (
        <>
          <Pressable role="button" onPress={() => setShowImage(false)}>
            <Text>Hide image</Text>
          </Pressable>
          <Avatar.Root>
            {showImage && <Avatar.Image source={source} testID="image" />}
            <Avatar.Fallback testID="fallback">AC</Avatar.Fallback>
          </Avatar.Root>
        </>
      );
    }

    const user = userEvent.setup();
    await render(<Example />);
    await deliverImageEvent("load");
    await waitFor(() => expect(screen.queryByTestId("fallback")).toBeNull());
    expect(screen.getByTestId("image")).not.toBeNull();

    await user.press(screen.getByRole("button", { name: "Hide image" }));

    await waitFor(() => expect(screen.getByTestId("fallback")).not.toBeNull());
    expect(screen.queryByTestId("image", { includeHiddenElements: true })).toBeNull();
  });

  describe("prop: delay", () => {
    it("shows the fallback when the delay has elapsed", async () => {
      await render(<DelayedFallback delay={100} />);
      expect(screen.queryByText("AC")).toBeNull();

      await act(() => jest.advanceTimersByTime(100));

      expect(screen.queryByText("AC")).not.toBeNull();
    });

    it("shows the fallback immediately when delay is 0", async () => {
      await render(<DelayedFallback delay={0} />);
      expect(screen.queryByText("AC")).not.toBeNull();
    });

    it("shows the fallback when delay changes to 0", async () => {
      const { rerender } = await render(<DelayedFallback delay={100} />);
      expect(screen.queryByText("AC")).toBeNull();

      await rerender(<DelayedFallback delay={0} />);

      expect(screen.queryByText("AC")).not.toBeNull();
    });

    it("keeps the fallback visible when delay changes from undefined to a number", async () => {
      const { rerender } = await render(<DelayedFallback />);
      expect(screen.queryByText("AC")).not.toBeNull();

      await rerender(<DelayedFallback delay={100} />);

      expect(screen.queryByText("AC")).not.toBeNull();
    });

    it("keeps the fallback visible across a number -> undefined -> number delay change", async () => {
      const { rerender } = await render(<DelayedFallback delay={100} />);
      expect(screen.queryByText("AC")).toBeNull();

      await rerender(<DelayedFallback />);
      expect(screen.queryByText("AC")).not.toBeNull();

      await rerender(<DelayedFallback delay={100} />);
      expect(screen.queryByText("AC")).not.toBeNull();
    });
  });
});
