import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Form } = require("@rnbase-ui/react/form") as typeof import("@rnbase-ui/react/form");
const { host } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { getDefaultFormSubmitter } =
  require("@rnbase-ui/utils/getDefaultFormSubmitter") as typeof import("@rnbase-ui/utils/getDefaultFormSubmitter");
const HostButton = host("button");
const HostInput = host("input");
const surface = 1;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

it("uses Fabric host order and activation for a bare button and an associated input", async () => {
  const form = React.createRef<React.ComponentRef<typeof Form>>();
  const input = React.createRef<React.ComponentRef<typeof HostButton>>();
  const button = React.createRef<React.ComponentRef<typeof HostButton>>();
  type SubmitEvent = Parameters<NonNullable<React.ComponentProps<typeof Form>["onSubmit"]>>[0];
  const submit = jest.fn((event: SubmitEvent) => ({
    form: event.currentTarget,
    submitter: (event.nativeEvent as Event & { submitter?: unknown }).submitter,
  }));

  const controls = {
    button: (
      <Form key="form" id="test-form" ref={form} onSubmit={submit}>
        <HostButton ref={button} testID="bare">
          Default
        </HostButton>
      </Form>
    ),
    input: <HostInput key="input" ref={input} testID="input" type="submit" form="test-form" />,
  };
  const mount = (order: (keyof typeof controls)[]) =>
    React.act(async () =>
      fabric.renderer.render(
        order.map((key) => controls[key]),
        surface,
        null,
        true,
      ),
    );

  await mount(["input", "button"]);
  const inputHost = input.current;
  const buttonHost = button.current;
  expect(form.current).not.toBeNull();
  expect(inputHost).not.toBeNull();
  expect(buttonHost).not.toBeNull();
  expect(getDefaultFormSubmitter(form.current)).toBe(inputHost);
  await fabric.dispatch(surface, "input", "topClick");
  expect(submit.mock.results[0]?.value.form).toBe(form.current);
  expect(submit.mock.results[0]?.value.submitter).toBe(inputHost);

  await mount(["button", "input"]);
  expect(button.current).toBe(buttonHost);
  expect(input.current).toBe(inputHost);
  expect(getDefaultFormSubmitter(form.current)).toBe(buttonHost);
  await fabric.dispatch(surface, "bare", "topClick");
  expect(submit).toHaveBeenCalledTimes(2);
  expect(submit.mock.results[1]?.value.form).toBe(form.current);
  expect(submit.mock.results[1]?.value.submitter).toBe(buttonHost);
});
