// These shared adaptations apply to component families. Only behavior unique to a module
// belongs in the tree mirroring the upstream checkout.
export const nativeRules = [
  {
    matches: /^(?:menu|popover|preview-card|tooltip)\/viewport\/\w+Viewport\.tsx$/,
    patch: new URL("./-general-popup-viewport.ts", import.meta.url),
  },
  {
    matches: /^(?:meter|progress)\/root\/\w+Root\.tsx$/,
    patch: new URL("./-general-range-root.ts", import.meta.url),
  },
  {
    matches: /^(?:meter|progress)\/indicator\/\w+Indicator\.tsx$/,
    patch: new URL("./-general-range-fill.ts", import.meta.url),
  },
  {
    matches: /^menu\/(?:checkbox-|radio-)?item\/Menu(?:Checkbox|Radio)?Item\.tsx$/,
    patch: new URL("./-general-menu-item.ts", import.meta.url),
  },
  {
    matches: /^menu\/(?:checkbox|radio)-item-indicator\/Menu(?:Checkbox|Radio)ItemIndicator\.tsx$/,
    patch: new URL("./-general-menu-item-indicator.ts", import.meta.url),
  },
  {
    matches: /^select\/scroll-(?:up|down)-arrow\/SelectScroll(?:Up|Down)Arrow\.tsx$/,
    patch: new URL("./-general-select-scroll-arrow.ts", import.meta.url),
  },
  {
    matches:
      /^(?:checkbox\/indicator\/CheckboxIndicator|radio\/indicator\/RadioIndicator|tabs\/panel\/TabsPanel)\.tsx$/,
    patch: new URL("./-general-animated-presence.ts", import.meta.url),
  },
  {
    matches: /^(?:dialog|popover|preview-card|tooltip)\/portal\/\w+Portal\.tsx$/,
    patch: new URL("./-general-floating-portal.ts", import.meta.url),
  },
  {
    matches: /^(?:dialog|popover|preview-card)\/backdrop\/\w+Backdrop\.tsx$/,
    patch: new URL("./-general-floating-backdrop.ts", import.meta.url),
  },
  {
    matches: /^dialog\/(?:title|description)\/Dialog(?:Title|Description)\.tsx$/,
    patch: new URL("./-general-dialog-label.ts", import.meta.url),
  },
  {
    matches: /^(?:preview-card|tooltip)\/trigger\/\w+Trigger\.tsx$/,
    patch: new URL("./-general-hover-trigger.ts", import.meta.url),
  },
  {
    matches: /^(?:preview-card|tooltip)\/popup\/\w+Popup\.tsx$/,
    patch: new URL("./-general-hover-popup.ts", import.meta.url),
  },
  {
    matches:
      /^combobox\/(?:chips\/ComboboxChips(?:\.tsx|Context\.ts)|input-group\/ComboboxInputGroup\.tsx)$/,
    patch: new URL("./-general-combobox-input-container.ts", import.meta.url),
  },
  {
    matches: /^combobox\/row\/(?:ComboboxRow\.tsx|ComboboxRowContext\.ts)$/,
    patch: new URL("./-general-combobox-row.ts", import.meta.url),
  },
  {
    matches: /^(?:accordion|collapsible)\/panel\/\w+Panel\.tsx$/,
    patch: new URL("./-general-collapsible-panel.ts", import.meta.url),
  },
  {
    matches: /^toast\/(?:action|close)\/Toast(?:Action|Close)\.tsx$/,
    patch: new URL("./-general-toast-button.ts", import.meta.url),
  },
  {
    matches: /^field\/(?:description|error)\/Field(?:Description|Error)\.tsx$/,
    patch: new URL("./-general-field-message.ts", import.meta.url),
  },
  {
    matches: /^(?:slider\/thumb|tabs\/indicator)\/prehydrationScript\.min\.ts$/,
    patch: new URL("./-general-prehydration.ts", import.meta.url),
  },
] as const;
