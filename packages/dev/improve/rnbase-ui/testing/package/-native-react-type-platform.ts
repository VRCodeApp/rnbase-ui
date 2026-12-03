import assert from "node:assert/strict";

type Replacement = readonly [before: string, after: string];
type Adaptation = {
  hosts?: string;
  events?: string;
  edits?: readonly Replacement[];
};

const highlightEdits: readonly Replacement[] = [
  [
    "Hover can report a MouseEvent without pointer-specific methods.",
    "Hover can report mouse data without a pointer ID.",
  ],
  ["details.event.getCoalescedEvents();", "details.event.pointerId;"],
  ["details.event instanceof PointerEvent", "'pointerId' in details.event"],
  [
    "expectType<KeyboardEvent, typeof details.event>",
    "expectType<KeyboardEvent | FallbackEvent, typeof details.event>",
  ],
];

const link: Adaptation = {
  hosts: "Pressable",
  edits: [
    ["the native `<a>` props", "the native Pressable props"],
    [
      "expectType<string | undefined, typeof props.href>(props.href);",
      "expectType<React.ComponentProps<typeof Pressable>['onPress'], typeof props.onPress>(props.onPress);",
    ],
    ["<a {...props} />", "<Pressable {...props} />"],
  ],
};

const textInput: Adaptation = {
  hosts: "TextInput",
  edits: [
    ["the native `<input>` props", "the native TextInput props"],
    ["props.disabled", "props.editable"],
    ["<input {...props} />", "<TextInput {...props} />"],
  ],
};

const nativeInputRef: Adaptation = {
  hosts: "TextInput",
  edits: [
    ["HTMLTextAreaElement", "React.ComponentRef<typeof TextInput>"],
    ["<textarea />", "<TextInput multiline />"],
  ],
};

const publicInputRef: Adaptation = {
  hosts: "type TextInput",
  edits: [["HTMLInputElement", "React.ComponentRef<typeof TextInput>"]],
};

const adaptations: Record<string, Adaptation> = {
  "packages/react/src/autocomplete/root/AutocompleteRoot.spec.tsx": {
    events: "MouseEvent, PointerEvent, KeyboardEvent, Event",
    edits: highlightEdits,
  },
  "packages/react/src/avatar/Avatar.spec.tsx": {
    hosts: "Image, Text",
    edits: [
      ["native responsive/loading `<img>` props", "native Image props"],
      ["<span {...props} />", "<Text {...props} />"],
      ['<img alt="" {...props} />', '<Image alt="" {...props} />'],
    ],
  },
  "packages/react/src/button/Button.spec.tsx": {
    hosts: "Pressable, Text",
    edits: [
      ["<span />", "<Text />"],
      ["<div {...props} />", "<Pressable {...props} />"],
    ],
  },
  "packages/react/src/combobox/root/ComboboxRoot.spec.tsx": {
    events: "MouseEvent, PointerEvent, TouchEvent, KeyboardEvent, Event",
    edits: [
      [
        "MouseEvent | PointerEvent | TouchEvent | KeyboardEvent, typeof details.event",
        "MouseEvent | PointerEvent | TouchEvent | KeyboardEvent | FallbackEvent, typeof details.event",
      ],
      [
        "expectType<MouseEvent, typeof details.event>",
        "expectType<MouseEvent | FallbackEvent, typeof details.event>",
      ],
      ...highlightEdits,
    ],
  },
  "packages/react/src/direction-provider/DirectionProvider.spec.tsx": {
    hosts: "View",
    edits: [["<div />", "<View />"]],
  },
  "packages/react/src/drawer/root/DrawerRoot.spec.tsx": {
    events: "PointerEvent, TouchEvent, KeyboardEvent",
    edits: [
      ["PointerEvent | TouchEvent", "PointerEvent | TouchEvent | FallbackEvent"],
      ["const event: KeyboardEvent", "const event: KeyboardEvent | FallbackEvent"],
    ],
  },
  "packages/react/src/field/control/FieldControl.spec.tsx": nativeInputRef,
  "packages/react/src/form/Form.spec.tsx": {
    hosts: "View",
    edits: [
      ["the native `<form>` props", "the native View props"],
      ["typeof props.noValidate>(props.noValidate)", "typeof props.accessible>(props.accessible)"],
      ["<form {...props} />", "<View {...props} />"],
    ],
  },
  "packages/react/src/input/Input.spec.tsx": nativeInputRef,
  "packages/react/src/menu/link-item/MenuLinkItem.spec.tsx": link,
  "packages/react/src/menu/radio-group/MenuRadioGroup.spec.tsx": {
    hosts: "type View",
    edits: [["HTMLDivElement", "React.ComponentRef<typeof View>"]],
  },
  "packages/react/src/menu/root/MenuRoot.spec.tsx": {
    hosts: "type View",
    events: "MouseEvent, PointerEvent, KeyboardEvent, Event",
    edits: [["HTMLElement", "React.ComponentRef<typeof View>"], ...highlightEdits],
  },
  "packages/react/src/menu/utils/menuTreeEvents.spec.ts": {
    events: "MouseEvent",
  },
  "packages/react/src/navigation-menu/link/NavigationMenuLink.spec.tsx": link,
  "packages/react/src/number-field/input/NumberFieldInput.spec.tsx": textInput,
  "packages/react/src/number-field/root/NumberFieldRoot.spec.tsx": {
    events:
      "WheelEvent, PointerEvent, MouseEvent, TouchEvent, InputEvent, FocusEvent, Event, KeyboardEvent",
    edits: [
      ["expectType<WheelEvent,", "expectType<WheelEvent | FallbackEvent,"],
      ["const wheelEvent: WheelEvent", "const wheelEvent: WheelEvent | FallbackEvent"],
      ["const event: WheelEvent", "const event: WheelEvent | FallbackEvent"],
      [
        "PointerEvent | MouseEvent | TouchEvent",
        "PointerEvent | MouseEvent | TouchEvent | FallbackEvent",
      ],
      ["const event: PointerEvent =", "const event: PointerEvent | FallbackEvent ="],
    ],
  },
  "packages/react/src/otp-field/input/OTPFieldInput.spec.tsx": textInput,
  "packages/react/src/otp-field/root/OTPFieldRoot.spec.tsx": {
    events: "ClipboardEvent, KeyboardEvent, InputEvent, FocusEvent, Event",
    edits: [["const event: KeyboardEvent", "const event: KeyboardEvent | FallbackEvent"]],
  },
  "packages/react/src/preview-card/trigger/PreviewCardTrigger.spec.tsx": link,
  "packages/react/src/slider/root/SliderRoot.spec.tsx": {
    events: "PointerEvent, TouchEvent, WheelEvent, KeyboardEvent, MouseEvent, InputEvent, Event",
    edits: [
      ["PointerEvent | TouchEvent", "PointerEvent | TouchEvent | FallbackEvent"],
      [
        "PointerEvent | MouseEvent | TouchEvent",
        "PointerEvent | MouseEvent | TouchEvent | FallbackEvent",
      ],
      ["const event: KeyboardEvent", "const event: KeyboardEvent | FallbackEvent"],
    ],
  },
  "packages/react/src/toast/createToastManager.spec.tsx": {
    edits: [
      [
        "import { createToastManager } from './createToastManager';",
        "import { Toast } from '@rnbase-ui/react/toast';\n\nconst { createToastManager } = Toast;",
      ],
    ],
  },
  "packages/react/src/toast/useToastManager.spec.tsx": {
    edits: [
      [
        "import { useToastManager } from './useToastManager';",
        "import { Toast } from '@rnbase-ui/react/toast';\n\nconst { useToastManager } = Toast;",
      ],
    ],
  },
  "packages/react/src/toolbar/link/ToolbarLink.spec.tsx": link,
  "packages/react/src/tooltip/trigger/TooltipTrigger.spec.tsx": {
    hosts: "Pressable, TextInput",
    edits: [
      [
        "// `props: any` will error",
        "declare const inputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>;\n\n// `props: any` will error",
      ],
      ['<button type="button" {...props} />', "<Pressable {...props} />"],
      ["<input {...props} />", "<TextInput ref={inputRef} testID={props.testID} />"],
    ],
  },
  "packages/react/src/use-render/useRender.spec.tsx": {
    hosts: "Pressable, Text, View",
    edits: [
      ["<div>Test</div>", "<View><Text>Test</Text></View>"],
      ["<div />", "<View />"],
      ['<button type="button">Click</button>', "<Pressable><Text>Click</Text></Pressable>"],
      ['<button type="button" aria-label="Submit" />', '<Pressable accessibilityLabel="Submit" />'],
      ["className: 'btn-primary'", "style: { opacity: 1 }"],
      ["onClick:", "onPress:"],
    ],
  },
  "packages/react/src/utils/popups/createEventEmitter.spec.ts": {
    events: "MouseEvent, KeyboardEvent",
    edits: [
      ["const popupEvents", "declare const mouseEvent: MouseEvent;\n\nconst popupEvents"],
      ["new MouseEvent('mouseleave')", "mouseEvent"],
    ],
  },
  "test/public-types/autocomplete.tsx": publicInputRef,
  "test/public-types/combobox.tsx": publicInputRef,
  "test/public-types/index.tsx": {
    hosts: "TextInput, View",
    edits: [
      ["HTMLDivElement", "React.ComponentRef<typeof View>"],
      ["HTMLHRElement", "React.ComponentRef<typeof View>"],
      ["HTMLInputElement", "React.ComponentRef<typeof TextInput>"],
      ["HTMLButtonElement", "React.ComponentRef<typeof View>"],
      ["<div />", "<View />"],
      ["<hr />", '<View accessibilityRole="separator" />'],
    ],
  },
  "test/public-types/menu.tsx": {
    hosts: "Text, type TextInput, type View",
    events: "Event",
    edits: [
      ["React.useRef<Element>", "React.useRef<React.ComponentRef<typeof View>>"],
      ["HTMLDivElement", "React.ComponentRef<typeof View>"],
      ["HTMLInputElement", "React.ComponentRef<typeof TextInput>"],
      ["HTMLButtonElement", "React.ComponentRef<typeof View>"],
      ["<span>{payload?.id}</span>", "<Text>{payload?.id}</Text>"],
    ],
  },
  "test/public-types/use-render.tsx": {
    hosts: "Pressable, type View",
    edits: [
      ["RenderedElementType extends Element", "RenderedElementType"],
      ["HTMLButtonElement", "React.ComponentRef<typeof View>"],
      ["HTMLDivElement", "React.ComponentRef<typeof View>"],
      [
        `<button type="button" {...props} data-expanded={currentState?.expanded ? '' : undefined} />`,
        "<Pressable {...props} accessibilityState={{ expanded: currentState.expanded }} />",
      ],
      [
        "type: 'button',\n      'aria-expanded': state.expanded,",
        "accessibilityState: { expanded: state.expanded },",
      ],
    ],
  },
};

export function adaptNativeFixture(file: string, source: string, eventModule: string) {
  const adaptation = adaptations[file];
  if (!adaptation) return source;
  const { hosts, events, edits = [] } = adaptation;
  for (const [before, after] of edits) {
    assert.ok(source.includes(before), `${file} no longer contains ${JSON.stringify(before)}`);
    source = source.replaceAll(before, after);
  }

  if (events) {
    const aliases = {
      Event: "NativeEvent",
      ClipboardEvent: "NativeEvent",
      FocusEvent: "NativeFocusEvent",
      InputEvent: "NativeInputEvent",
      KeyboardEvent: "KeyEvent",
      MouseEvent: "NativeMouseEvent",
      PointerEvent: "NativePointerEvent",
      TouchEvent: "NativeTouchEvent",
      WheelEvent: "NativeScrollEvent",
    };
    const names = events.split(", ") as (keyof typeof aliases)[];
    // Keep the exact pinned assertions while changing their expected payload types.
    const tokens = [...names, "FallbackEvent"];
    const used = new Set<string>();
    source = source.replace(new RegExp(`\\b(${tokens.join("|")})\\b`, "g"), (name: string) => {
      const replacement = name === "FallbackEvent" ? name : aliases[name as keyof typeof aliases];
      used.add(replacement);
      return replacement;
    });
    source = `import type { ${[...used].join(", ")} } from "${eventModule}";\n` + source;
  }
  if (hosts) source = `import { ${hosts} } from "react-native";\n` + source;
  if (adaptation === link) source = 'import type * as React from "react";\n' + source;
  return source;
}
