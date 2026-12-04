import * as React from "react";
import { Pressable, ScrollView, Text, TextInput, View, type ViewStyle } from "react-native";
import {
  visuallyHidden,
  visuallyHiddenInput,
  visuallyHiddenInputPinned,
} from "@rnbase-ui/utils/visuallyHidden";
import { Accordion } from "@rnbase-ui/react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Combobox } from "@rnbase-ui/react/combobox";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Drawer } from "@rnbase-ui/react/drawer";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import {
  host,
  PortalHost,
  type PortalHostHandle,
  useNativePopupAvailableSize,
} from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Menu } from "@rnbase-ui/react/menu";
import { Meter } from "@rnbase-ui/react/meter";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { NumberField } from "@rnbase-ui/react/number-field";
import { OTPField } from "@rnbase-ui/react/otp-field";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Progress } from "@rnbase-ui/react/progress";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";
import { Select } from "@rnbase-ui/react/select";
import { Slider } from "@rnbase-ui/react/slider";
import { Tabs } from "@rnbase-ui/react/tabs";
import { Toast } from "@rnbase-ui/react/toast";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { useMediaQuery } from "@rnbase-ui/react/unstable-use-media-query";
import {
  getDefaultFormSubmitter,
  type DefaultFormSubmitter,
} from "@rnbase-ui/utils/getDefaultFormSubmitter";

function recordPoint(event: { nativeEvent: { pageX: number; pageY: number } }) {
  return [event.nativeEvent.pageX, event.nativeEvent.pageY];
}

export function AvailableHeightMenuPopup() {
  const space = useNativePopupAvailableSize();
  return <Menu.Popup style={{ maxWidth: space?.width, maxHeight: space?.height }} />;
}

export function NativeVisuallyHiddenStyles() {
  const hidden: ViewStyle = visuallyHidden;
  const input: ViewStyle = visuallyHiddenInput;
  const pinned: ViewStyle = visuallyHiddenInputPinned;
  return (
    <>
      <View style={hidden} />
      <TextInput style={input} />
      <TextInput style={pinned} />
    </>
  );
}

export function NativeControls({ onText }: { onText: (text: string) => void }) {
  const host = React.useRef<React.ComponentRef<typeof View>>(null);
  const input = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  return (
    <>
      <Field.Root>
        <Field.Control
          ref={input}
          onChangeText={onText}
          render={(props, state) => <TextInput {...props} editable={!state.disabled} />}
        />
      </Field.Root>
      <NumberField.Root
        onValueChange={(value, details) => {
          if (value === null) details.cancel();
        }}
      >
        <NumberField.Group>
          <NumberField.Input
            ref={input}
            onChangeText={onText}
            render={(props) => <TextInput {...props} />}
          />
          <NumberField.Increment ref={host} onPress={recordPoint} />
        </NumberField.Group>
        <NumberField.ScrubArea ref={host} teleportDistance={100}>
          <NumberField.ScrubAreaCursor
            ref={host}
            style={(state) => [{ opacity: state.scrubbing ? 1 : 0 }]}
            render={(props, state) => <View {...props} testID={state.scrubbing ? "cursor" : ""} />}
          />
        </NumberField.ScrubArea>
      </NumberField.Root>
      <OTPField.Root length={1} onValueComplete={onText}>
        <OTPField.Input ref={input} render={(props) => <TextInput {...props} />} />
      </OTPField.Root>
      <Slider.Root
        defaultValue={[20, 80]}
        onValueChange={(values, details) => {
          if (values[0] > values[1]) details.cancel();
        }}
      >
        <Slider.Control ref={host} render={(props) => <View {...props} />}>
          <Slider.Thumb
            ref={host}
            inputRef={host}
            tabIndex={1}
            onKeyDown={(event) => onText(event.nativeEvent.key)}
          />
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>
      <ScrollArea.Root>
        <ScrollArea.Viewport
          ref={scroll}
          onScroll={(event) => onText(String(event.nativeEvent.contentOffset.y))}
          render={(props) => <ScrollView {...props} />}
        />
      </ScrollArea.Root>
      <Progress.Root
        ref={host}
        value={30}
        render={(props, state) => <View {...props} accessibilityLabel={state.status} />}
      />
      <Meter.Root ref={host} value={30} render={(props) => <View {...props} />} />
    </>
  );
}

export function NativeCollections({ onText }: { onText: (text: string) => void }) {
  const host = React.useRef<React.ComponentRef<typeof View>>(null);
  const input = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <>
      <Accordion.Root
        onValueChange={(value, details) => {
          if (!value.length) details.cancel();
        }}
      >
        <Accordion.Item value="one" disabled={false}>
          <Accordion.Trigger
            ref={host}
            onPress={recordPoint}
            render={(props) => <Pressable {...props} />}
          />
        </Accordion.Item>
      </Accordion.Root>
      <Tabs.Root>
        <Tabs.List>
          <Tabs.Tab
            ref={host}
            value="one"
            onPress={recordPoint}
            render={(props, state) => (
              <Pressable {...props} accessibilityState={{ selected: state.active }} />
            )}
          />
        </Tabs.List>
      </Tabs.Root>
      <Toolbar.Root>
        <Toolbar.Button
          ref={host}
          onPress={recordPoint}
          render={(props) => <Pressable {...props} />}
        />
        <Toolbar.Input ref={input} onChangeText={onText} />
      </Toolbar.Root>
      <Select.Root
        value="one"
        onValueChange={(value, details) => {
          if (value === null) details.cancel();
          else onText(value);
        }}
      >
        <Select.Trigger
          ref={host}
          onPress={recordPoint}
          render={(props) => <Pressable {...props} />}
        />
      </Select.Root>
      <Combobox.Root items={["one"]}>
        <Combobox.Input
          ref={input}
          enableNativeAutofill
          autoComplete="country"
          onChangeText={onText}
          render={(props) => <TextInput {...props} />}
        />
      </Combobox.Root>
      <Autocomplete.Root
        onValueChange={(value, details) => {
          if (!value) details.cancel();
          onText(value);
        }}
      >
        <Autocomplete.Input
          ref={input}
          enableNativeAutofill
          autoComplete="postal-code"
          render={(props) => <TextInput {...props} />}
        />
      </Autocomplete.Root>
      <NavigationMenu.Root>
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger
              ref={host}
              onPress={recordPoint}
              render={(props) => <Pressable {...props} />}
            />
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    </>
  );
}

export function NativeOverlays() {
  const host = React.useRef<React.ComponentRef<typeof View>>(null);
  const title = React.useRef<React.ComponentRef<typeof Text>>(null);
  const input = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <>
      <Dialog.Root
        onOpenChange={(open, details) => {
          if (open) details.preventUnmountOnClose();
          details.trigger?.measureInWindow((x) => x.toFixed());
          if (details.reason === "trigger-press" && "pageX" in details.event) {
            details.event.pageX.toFixed();
          }
        }}
      >
        <Dialog.Trigger ref={host} onPress={recordPoint} />
        <Dialog.Portal>
          <Dialog.Popup initialFocus={() => input.current} render={(props) => <View {...props} />}>
            <Dialog.Title ref={title} render={(props) => <Text {...props} />} />
            <TextInput ref={input} />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <AlertDialog.Root>
        <AlertDialog.Trigger ref={host} onPress={recordPoint} />
      </AlertDialog.Root>
      <Drawer.Root>
        <Drawer.Trigger ref={host} onPress={recordPoint} />
      </Drawer.Root>
      <Popover.Root>
        <Popover.Trigger ref={host} onPress={recordPoint} />
        <Popover.Positioner
          anchor={{ getBoundingClientRect: () => ({ x: 0, y: 0, width: 10, height: 10 }) }}
          collisionBoundary={[host, { x: 0, y: 0, width: 200, height: 200 }]}
        />
        <Popover.Viewport ref={host} transitionDuration={300} />
      </Popover.Root>
      <Tooltip.Root>
        <Tooltip.Trigger ref={host} render={(props) => <Pressable {...props} />} />
        <Tooltip.Viewport ref={host} transitionDuration={0} />
      </Tooltip.Root>
      <PreviewCard.Root>
        <PreviewCard.Trigger ref={host} render={(props) => <Pressable {...props} />} />
        <PreviewCard.Positioner
          anchor={{
            contextElement: host.current,
            getBoundingClientRect: () => ({ x: 0, y: 0, width: 120, height: 30 }),
            getClientRects: () => [
              { left: 80, top: 0, right: 120, bottom: 10, width: 40, height: 10 },
              { left: 0, top: 20, right: 60, bottom: 30, width: 60, height: 10 },
            ],
          }}
        />
        <PreviewCard.Viewport ref={host} transitionDuration={10_000} />
      </PreviewCard.Root>
      <Menu.Root>
        <Menu.Trigger ref={host} onPress={recordPoint} />
        <Menu.Viewport ref={host} transitionDuration={200} />
      </Menu.Root>
      <ContextMenu.Root>
        <ContextMenu.Trigger
          ref={host}
          onLongPress={recordPoint}
          render={(props) => <Pressable {...props} />}
        />
      </ContextMenu.Root>
      <Toast.Provider>
        <Toast.Viewport ref={host} render={(props) => <View {...props} />} />
      </Toast.Provider>
    </>
  );
}

export function NativeFormsAndPortals() {
  const portal = React.useRef<PortalHostHandle>(null);
  const drawerPortal = React.useRef<React.ComponentRef<typeof View>>(null);
  return (
    <>
      <PortalHost ref={portal} />
      <NavigationMenu.Portal container={portal} keepMounted />
      <Toast.Portal container={portal} />
      <Drawer.Root>
        <Drawer.Portal ref={drawerPortal} container={portal} keepMounted />
      </Drawer.Root>
      <Form<{ email: string }>
        onFormSubmit={(values, details) => {
          values.email.toLowerCase();
          const reason: "none" = details.reason;
          return reason;
        }}
      >
        <Field.Root name="email">
          <Input value={42} />
          <Field.Error match="valueMissing" />
        </Field.Root>
      </Form>
    </>
  );
}

export function nativeDefaultSubmitter(
  form: React.ComponentRef<typeof Form> | null,
): DefaultFormSubmitter | null {
  // @ts-expect-error The lookup takes a native host ref, not a numeric tag.
  getDefaultFormSubmitter(1);
  return getDefaultFormSubmitter(form);
}

const HostButton = host("button");
const HostInput = host("input");

export function NativeFormHosts() {
  const button = React.useRef<React.ComponentRef<typeof View>>(null);
  const editor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const rejected = (
    // @ts-expect-error Submit inputs expose button props and a View ref.
    <HostInput type="submit" onChangeText={() => {}} />
  );
  return (
    <>
      <HostButton ref={button} form="settings">
        Save
      </HostButton>
      <HostInput ref={button} form="settings" type="submit" value="Save" />
      <HostInput ref={editor} type="password" secureTextEntry onChangeText={() => {}} />
      {rejected}
    </>
  );
}

export function NativeMediaQuery() {
  return useMediaQuery("(min-width: 320px)", {
    matchMedia(query) {
      return {
        matches: query.length > 0,
        addEventListener(_type, notify) {
          notify();
        },
        removeEventListener() {},
      };
    },
  });
}

// @ts-expect-error A native portal container must be a PortalHost handle or its ref.
export const invalidPortal: Toast.Portal.Props = { container: {} };
// @ts-expect-error The Drawer portal destination has a PortalHost handle, not View attributes.
export const invalidDrawerPortal: Drawer.Portal.Props = { container: { testID: "view" } };
// @ts-expect-error The field error only accepts flags present in the field validity state.
export const invalidFieldError: Field.Error.Props = { match: "missing" };
