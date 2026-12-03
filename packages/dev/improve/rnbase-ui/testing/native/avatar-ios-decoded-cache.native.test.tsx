import * as React from "react";
import {
  PixelRatio,
  Text,
  TurboModuleRegistry,
  type ImageSourcePropType,
  type TurboModule,
} from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { Avatar as AvatarType } from "@rnbase-ui/react/avatar";

const warmUri = "https://example.com/decoded-alpha.png";
const coldUri = "https://example.com/cold.png";
const hit = jest.fn((uri: string) => (uri === warmUri ? "decoded-claim" : null));
const mockFallbackMount = jest.fn();
const load = { nativeEvent: { source: { width: 96, height: 96, uri: warmUri } } };
const error = { nativeEvent: { error: "Image unavailable" } };
const includeHiddenElements = { includeHiddenElements: true };

// Only the capability is mocked. Use the packed public component and the
// registered native host name, with the stock RN renderer and view config.
let Avatar: typeof AvatarType;
beforeAll(() => {
  const get = TurboModuleRegistry.get;
  jest
    .spyOn(TurboModuleRegistry, "get")
    .mockImplementation((name) =>
      name === "RnbaseAvatarDecodedCache"
        ? ({ claimNetworkImage: hit } as TurboModule & { claimNetworkImage: typeof hit })
        : get(name),
    );
  Avatar = require("@rnbase-ui/react/avatar").Avatar;
});
afterAll(() => jest.restoreAllMocks());
beforeEach(() => jest.clearAllMocks());

function FallbackContent() {
  React.useLayoutEffect(() => {
    mockFallbackMount();
  }, []);
  return <Text>JD</Text>;
}

function fixture(source: ImageSourcePropType, callbacks: Partial<AvatarType.Image.Props> = {}) {
  return (
    <Avatar.Root>
      <Avatar.Image
        alt="Jane Doe"
        testID="image"
        source={source}
        style={{ width: 96, height: 96 }}
        {...callbacks}
      />
      <Avatar.Fallback>
        <FallbackContent />
      </Avatar.Fallback>
    </Avatar.Root>
  );
}

it("mounts the full-size accessible image without a fallback while native load is still pending", async () => {
  const onLoad = jest.fn();
  const onLoadingStatusChange = jest.fn();
  await render(
    fixture({ uri: warmUri, cache: "only-if-cached" }, { onLoad, onLoadingStatusChange }),
  );

  expect(hit).toHaveBeenCalledWith(warmUri, 96, 96, PixelRatio.get());
  const image = screen.getByRole("img", { name: "Jane Doe" });
  expect(image.type).toBe("RnbaseAvatarDecodedImage");
  expect(image).toHaveStyle({ width: 96, height: 96 });
  expect(image.props.source).toEqual([{ uri: warmUri, cache: "only-if-cached" }]);
  expect(screen.queryByText("JD")).toBeNull();
  expect(mockFallbackMount).toHaveBeenCalledTimes(0);
  expect(onLoad).toHaveBeenCalledTimes(0);
  expect(onLoadingStatusChange.mock.calls).toEqual([["loading"]]);

  await fireEvent(image, "load", load);
  expect(screen.getByRole("img", { name: "Jane Doe" })).toBe(image);
  expect(onLoad).toHaveBeenCalledWith(load);
  expect(onLoadingStatusChange.mock.calls).toEqual([["loading"], ["loaded"]]);
  expect(screen.queryByText("JD")).toBeNull();
  expect(mockFallbackMount).toHaveBeenCalledTimes(0);
});

it("exposes the fallback for a cold or failed request and ignores a replaced request's callbacks", async () => {
  const onLoad = jest.fn();
  const onError = jest.fn();
  const view = await render(fixture({ uri: warmUri }, { onLoad, onError }));
  const staleLoad = screen.getByRole("img", { name: "Jane Doe" }).props.onLoad;
  await view.rerender(fixture({ uri: coldUri }, { onLoad, onError }));

  expect(screen.getByText("JD")).toBeOnTheScreen();
  expect(screen.queryByRole("img")).toBeNull();
  const cold = screen.getByTestId("image", includeHiddenElements);
  expect(cold).toHaveStyle({ width: 1, height: 1, opacity: 0 });
  await act(() => staleLoad(load));
  expect(onLoad).toHaveBeenCalledTimes(0);
  await fireEvent(cold, "error", error);
  expect(onError).toHaveBeenCalledWith(error);
  expect(screen.getByText("JD")).toBeOnTheScreen();
});

it("restores the fallback when a claim is lost before the stock load arrives", async () => {
  await render(fixture({ uri: warmUri }));
  const image = screen.getByRole("img");
  await fireEvent(image, "decodedClaimMiss");
  expect(screen.getByText("JD")).toBeOnTheScreen();
  expect(screen.queryByRole("img")).toBeNull();
  await fireEvent(image, "load", load);
  expect(screen.getByRole("img", { name: "Jane Doe" })).toBe(image);
});

it("restores the fallback if neither the miss event nor the stock load arrives", async () => {
  jest.useFakeTimers();
  try {
    await render(fixture({ uri: warmUri }));
    expect(screen.getByRole("img")).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(100));
    expect(screen.getByText("JD")).toBeOnTheScreen();
    expect(screen.queryByRole("img")).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

it.each([
  [{ uri: warmUri, cache: "reload" }, undefined],
  [{ uri: warmUri, headers: { Authorization: "test" } }, undefined],
  [{ uri: warmUri }, { style: { width: "100%", height: 96 } }],
  [{ uri: warmUri }, { blurRadius: 2 }],
] satisfies [ImageSourcePropType, Partial<AvatarType.Image.Props> | undefined][])(
  "keeps unsupported request and layout shapes on the stock loading path",
  async (source, props) => {
    await render(fixture(source, props));
    expect(hit).toHaveBeenCalledTimes(0);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText("JD")).toBeOnTheScreen();
  },
);
