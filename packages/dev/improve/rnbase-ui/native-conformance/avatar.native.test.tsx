import * as React from "react";
import { Image, Pressable, Text } from "react-native";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Avatar } from "@rnbase-ui/react/avatar";

const source = { uri: "https://example.test/avatar.png" };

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
});

describe("<Avatar.Fallback />", () => {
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
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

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
