import * as React from "react";
import { Image } from "react-native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { describeNativeConformance } from "#api";

export function describeConformance(element, getOptions, fixture) {
  const options = getOptions();
  const native = process.env.RNBASE_API_FABRIC ? require("#api-fabric") : null;
  if (native) options.findRenderHost = native.findRenderHost;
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
    // The upstream API fixture starts with a decoded image.
    const testID = "api-avatar-image";
    element = React.cloneElement(element, { keepMounted: true, "data-testid": testID });
    const render = options.render;
    options.render = async (node) => {
      const result = await render(node);
      if (node.type === element.type && !node.props.render) {
        const id = node.props.testID ?? node.props["data-testid"];
        if (native) {
          await native.fabric.dispatch(native.surface, id, "topLoad", {
            source: { uri: node.props.src },
          });
        } else {
          const image = screen.getByTestId(id, { includeHiddenElements: true });
          await fireEvent(image, "load", { nativeEvent: { source: { uri: node.props.src } } });
        }
        await act(async () => new Promise((resolve) => requestAnimationFrame(resolve)));
      }
      return result;
    };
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
      const metrics = {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 1000, height: 1000 },
          layoutMeasurement: { width: 100, height: 100 },
        },
      };
      if (native) {
        await native.setScrollAreaMetrics(metrics.nativeEvent);
      } else {
        const viewport = screen.getByTestId("api-scroll-area-viewport", {
          includeHiddenElements: true,
        });
        const horizontal = viewport.queryAll(
          (view) => view.props.horizontal === true && typeof view.props.onScroll === "function",
        );
        expect(horizontal).toHaveLength(1);
        await fireEvent.scroll(viewport, metrics);
        await fireEvent.scroll(horizontal[0], metrics);
      }
      return result;
    };
  }
  if (fixture === "NumberField.ScrubAreaCursor") {
    const render = options.render;
    options.render = async (node) => {
      const result = await render(node);
      const event = {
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
      };
      if (native) {
        await native.fabric.dispatch(
          native.surface,
          "api-number-field-scrub",
          "topPointerDown",
          event,
        );
      } else {
        await fireEvent(screen.getByTestId("api-number-field-scrub"), "pointerDown", {
          nativeEvent: event,
        });
      }
      return result;
    };
  }
  describeNativeConformance(element, options);
}
