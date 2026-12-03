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
              source={imageSource}
              testID="image"
              onLoadingStatusChange={onLoadingStatusChange}
            />
            <Avatar.Fallback>JD</Avatar.Fallback>
          </Avatar.Root>
        );
      }
      const { rerender } = await render(<Test imageSource={source} />);
      await deliverImageEvent("load");
      expect(screen.queryByText("JD")).toBeNull();

      await rerender(<Test imageSource={missing} />);
      expect(screen.getByTestId("image", { includeHiddenElements: true })).toHaveProp(
        "data-loading",
        "",
      );
      expect(screen.getByText("JD")).toBeVisible();
      await deliverImageEvent("error");
      expect(screen.getByTestId("image", { includeHiddenElements: true })).toHaveProp(
        "data-error",
        "",
      );
      expect(onLoadingStatusChange.mock.calls.map(([status]) => status)).toEqual([
        "loading",
        "loaded",
        "loading",
        "error",
      ]);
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

    it("does not apply the not-loaded state attributes without keepMounted", async () => {
      const onLoadingStatusChange = jest.fn();
      await render(
        <Avatar.Root>
          <Avatar.Image
            source={source}
            testID="image"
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
      await deliverImageEvent("error");
      expect(screen.queryByTestId("image", { includeHiddenElements: true })).toBeNull();
      expect(screen.getByText("JD")).toBeVisible();
      expect(onLoadingStatusChange.mock.calls.map(([status]) => status)).toEqual([
        "loading",
        "loaded",
        "error",
      ]);
    });

    it("does not apply data-ending-style with keepMounted", async () => {
      const nextSource = { uri: "https://example.test/avatar-next.png" };
      function Test({ imageSource }: { imageSource: typeof source }) {
        return (
          <Avatar.Root>
            <Avatar.Image keepMounted source={imageSource} testID="image" />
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
    });
  });
});

describe("<Avatar.Fallback />", () => {
  function ToggleImage() {
    const [showImage, setShowImage] = React.useState(false);
    return (
      <>
        <Pressable role="button" onPress={() => setShowImage(true)}>
          <Text>Show image</Text>
        </Pressable>
        <Avatar.Root>
          <Avatar.Image source={showImage ? source : undefined} testID="image" />
          <Avatar.Fallback testID="fallback">AC</Avatar.Fallback>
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
      await render(<ToggleImage />);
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
