import * as React from "react";
import { Image } from "react-native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { describeNativeConformance } from "#api";

export function describeConformance(element, getOptions, fixture) {
  const options = getOptions();
  if (fixture === "NavigationMenu.Content") {
    const render = options.render;
    options.render = async (node) => {
      const result = await render(node);
      // Let the mounted positioner clear its zero-delay initial transition before inspecting the host.
      await act(async () => new Promise((resolve) => requestAnimationFrame(resolve)));
      return result;
    };
  }
  if (fixture === "Avatar.Image") {
    // The web suite primes a cached Image. RN can mount the public image while it loads.
    const testID = "api-avatar-image";
    element = React.cloneElement(element, { keepMounted: true, testID });
    // The RN Jest preset gives Image a component instance without native view methods.
    options.assertDefaultRef = (instance) => {
      expect(instance).toBeInstanceOf(Image);
      expect(instance.props.testID).toBe(testID);
      expect(screen.getByTestId(testID, { includeHiddenElements: true }).props.source).toEqual({
        uri: element.props.src,
      });
    };
  }
  if (fixture === "ScrollArea.Corner") {
    const render = options.render;
    options.render = async (node) => {
      const result = await render(node);
      const viewport = screen.getByTestId("api-scroll-area-viewport", {
        includeHiddenElements: true,
      });
      const horizontal = viewport.queryAll(
        (view) => view.props.horizontal === true && typeof view.props.onScroll === "function",
      );
      expect(horizontal).toHaveLength(1);
      const metrics = {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 1000, height: 1000 },
          layoutMeasurement: { width: 100, height: 100 },
        },
      };
      await fireEvent.scroll(viewport, metrics);
      await fireEvent.scroll(horizontal[0], metrics);
      return result;
    };
  }
  if (fixture === "NumberField.ScrubAreaCursor") {
    const render = options.render;
    options.render = async (node) => {
      const result = await render(node);
      await fireEvent(screen.getByTestId("api-number-field-scrub"), "pointerDown", {
        nativeEvent: {
          pointerId: 7,
          pointerType: "mouse",
          button: 0,
          buttons: 1,
          isPrimary: true,
          clientX: 10,
          clientY: 10,
          pageX: 10,
          pageY: 10,
          offsetX: 10,
          offsetY: 10,
        },
      });
      return result;
    };
  }
  describeNativeConformance(element, options);
}
