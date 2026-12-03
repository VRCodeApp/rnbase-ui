import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useMediaQuery } from "@rnbase-ui/react/unstable-use-media-query";

// Keep the pinned native hooks active when the server dispatcher enters this module.
jest.unmock("react-native/Libraries/Utilities/useColorScheme");
jest.unmock("react-native/Libraries/Utilities/useWindowDimensions");

const query = "(min-width: 600px)";

function Match({ options }: { options: useMediaQuery.Options }) {
  return String(useMediaQuery(query, options));
}

describe("useMediaQuery", () => {
  beforeAll(() => {
    const native = jest.requireActual<typeof import("@rnbase-ui/react/unstable-use-media-query")>(
      "../../../../../../npm/@rnbase-ui/react/dist/native/unstable-use-media-query/index.native.js",
    );
    expect(useMediaQuery).toBe(native.useMediaQuery);
  });

  it("uses ssrMatchMedia for the server snapshot", () => {
    const ssrMatchMedia = jest.fn(() => ({ matches: true }));

    expect(renderToStaticMarkup(<Match options={{ ssrMatchMedia }} />)).toBe("true");
    expect(ssrMatchMedia).toHaveBeenCalledWith(query);
  });

  it("uses the client matchMedia result as the server snapshot when noSsr is set", () => {
    const subscription = {
      matches: true,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    const matchMedia = jest.fn(() => subscription);
    const options = { matchMedia, defaultMatches: false };

    expect(renderToStaticMarkup(<Match options={{ ...options, noSsr: true }} />)).toBe("true");
    expect(renderToStaticMarkup(<Match options={options} />)).toBe("false");
    expect(matchMedia).toHaveBeenCalledWith(query);
    expect(subscription.addEventListener).not.toHaveBeenCalled();
    expect(subscription.removeEventListener).not.toHaveBeenCalled();
  });
});
