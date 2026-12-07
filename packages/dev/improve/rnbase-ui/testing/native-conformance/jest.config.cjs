const path = require("node:path");

module.exports = {
  preset: "@react-native/jest-preset",
  moduleNameMapper: {
    "^@babel/runtime/helpers/(.*)$": path.join(
      path.dirname(require.resolve("@babel/runtime/package.json")),
      "helpers/$1",
    ),
  },
  testEnvironment: "node",
  watchman: false,
  restoreMocks: true,
  testTimeout: 30_000,
  testResultsProcessor: require.resolve("#jest-results"),
  rootDir: __dirname,
  testPathIgnorePatterns: [
    ...(process.env.RNBASE_DETACHED_ACTIVE_EXCHANGE
      ? []
      : ["/detached-active-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_PRIVATE_REFERENCE_DISMISS_EXCHANGE
      ? []
      : ["/private-reference-dismiss-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_PRIVATE_DISMISS_EXCHANGE
      ? []
      : ["/private-dismiss-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SHARED_POPUP_GEOMETRY_EXCHANGE
      ? []
      : ["/shared-popup-geometry-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TYPEAHEAD_EXCHANGE
      ? []
      : ["/private-typeahead-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TOOLTIP_DISABLED_TARGET_EXCHANGE
      ? []
      : ["/tooltip-disabled-target-window\\.native\\.test\\.tsx$"]),
    "/node_modules/",
    ...(process.env.RNBASE_HOVER_TRIGGER_BLOCK_EXCHANGE
      ? []
      : ["/hover-trigger-block-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SAFE_POLYGON_EXCHANGE
      ? []
      : ["/safe-polygon-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMPOSITE_MOUNT_EXCHANGE
      ? []
      : ["/composite-mount-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPOVER_TOOLBAR_EXCHANGE
      ? []
      : ["/popover-toolbar-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SELECT_TEXT_ALIGNMENT_EXCHANGE
      ? []
      : ["/select-text-alignment-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SELECT_ARROW_GEOMETRY_EXCHANGE
      ? []
      : ["/select-(arrow-geometry|aligned-growth)-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SLIDER_KEY_EXCHANGE
      ? []
      : ["/slider-(?:focus|progress)-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SLIDER_BUTTONS_EXCHANGE
      ? []
      : ["/slider-buttons-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TABS_POINTER_EXCHANGE
      ? []
      : ["/tabs-pointer-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_NUMBER_FIELD_CARET_EXCHANGE
      ? []
      : ["/number-field-caret-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_NUMBER_FIELD_PASTE_EXCHANGE
      ? []
      : ["/number-field-paste-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_IME_REOPEN_EXCHANGE
      ? []
      : ["/popup-ime-reopen-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SHARED_POPUP_IME_EXCHANGE
      ? []
      : ["/shared-popup-ime-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_NUMBER_FIELD_SCRUB_EXCHANGE
      ? []
      : ["/number-field-scrub-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_NUMBER_FIELD_SCRUB_SCROLL_EXCHANGE
      ? []
      : ["/number-field-scrub-scroll-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_NUMBER_FIELD_INCREMENT_EXCHANGE
      ? []
      : ["/number-field-increment-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_DIALOG_EXCHANGE
      ? []
      : ["/combobox-dialog-pattern-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TOAST_FOCUS_EXCHANGE
      ? []
      : ["/toast-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TOAST_SWIPE_EXCHANGE
      ? []
      : ["/toast-swipe-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TOAST_WINDOW_TIMER_EXCHANGE
      ? []
      : ["/toast-window-timer\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_OTP_EDITOR_EXCHANGE
      ? []
      : ["/otp-editor-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_GRID_EXCHANGE
      ? []
      : ["/combobox-grid-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_READ_ONLY_EXCHANGE
      ? []
      : ["/combobox-read-only-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TOOLBAR_FOCUS_EXCHANGE
      ? []
      : ["/toolbar-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_SCROLL_EXCHANGE
      ? []
      : ["/popup-list-scroll-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_HOVER_WRAPPER_OWNERSHIP_EXCHANGE
      ? []
      : ["/hover-wrapper-ownership\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TOOLTIP_RETAINED_HOVER_EXCHANGE
      ? []
      : ["/tooltip-retained-hover-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_CLIENT_POINT_OWNERSHIP_EXCHANGE
      ? []
      : ["/private-client-point-ownership-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_CLIENT_POINT_SIBLINGS_EXCHANGE
      ? []
      : ["/private-client-point-siblings-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_MOUSE_LEAVE_EXCHANGE
      ? []
      : ["/popup-list-mouse-leave-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_PRIVATE_LIST_MOUSE_EXCHANGE
      ? []
      : ["/private-list-mouse-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_PRIVATE_LIST_SELECTION_EXCHANGE
      ? []
      : ["/private-list-selection-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_OUTSIDE_MOUSE_EXCHANGE
      ? []
      : ["/popup-list-outside-mouse-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENU_HELD_DIALOG_EXCHANGE
      ? []
      : ["/menu-held-dialog-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_HELD_RELEASE_EXCHANGE
      ? []
      : ["/combobox-held-release-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_CONTEXT_MENU_RELEASE_EXCHANGE
      ? []
      : ["/context-menu-release-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_CONTEXT_MENU_POINTER_EXCHANGE
      ? []
      : ["/context-menu-pointer-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_ORDINARY_MENU_RELEASE_EXCHANGE
      ? []
      : ["/ordinary-menu-release-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENU_PAGE_SCROLL_EXCHANGE
      ? []
      : ["/menu-page-scroll-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_CONTEXT_MENU_TAB_EXCHANGE
      ? []
      : ["/context-menu-tab-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_FINAL_FOCUS_EXCHANGE
      ? []
      : ["/popup-final-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_RETENTION_EXCHANGE
      ? []
      : ["/shared-popup-retention-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_FILTER_LIST_FOCUS_EXCHANGE
      ? []
      : ["/filterable-list-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_FILTER_POPUP_FOCUS_EXCHANGE
      ? []
      : ["/filter-popup-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_FILTER_RESTING_MOUSE_EXCHANGE
      ? []
      : ["/filter-resting-mouse-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_HOVER_POPUP_ESCAPE_EXCHANGE
      ? []
      : ["/hover-popup-escape-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_HOVER_TRIGGER_WINDOW_RETURN_EXCHANGE
      ? []
      : ["/hover-trigger-window-return\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_HOVER_POPUP_DISMISS_FOCUS_EXCHANGE
      ? []
      : ["/hover-popup-dismissal-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_RETAINED_FILTER_EDITOR_EXCHANGE
      ? []
      : ["/retained-filter-editor-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_INITIAL_FOCUS_EXCHANGE
      ? []
      : ["/popup-initial-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_DRAWER_POPUP_KEY_EXCHANGE
      ? []
      : ["/drawer-popup-key-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_PRIVATE_EMOJI_GRID_EXCHANGE
      ? []
      : ["/private-emoji-grid-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_PRIVATE_FLOATING_INITIAL_FOCUS_EXCHANGE
      ? []
      : ["/private-floating-initial-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPOVER_CHILD_FOCUS_EXCHANGE
      ? []
      : ["/popover-child-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_DIALOG_FOCUS_OWNERSHIP_EXCHANGE
      ? []
      : ["/dialog-focus-ownership-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_DIALOG_PROGRAMMATIC_FOCUS_EXCHANGE
      ? []
      : ["/dialog-programmatic-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENU_FOCUS_OWNERSHIP_EXCHANGE
      ? []
      : ["/menu-focus-ownership-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_DIALOG_SCROLL_TRAP_EXCHANGE
      ? []
      : ["/dialog-scroll-trap-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_PRESS_FOCUS_EXCHANGE
      ? []
      : ["/popup-press-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_REFERENCE_FOCUS_OUT_EXCHANGE
      ? []
      : ["/popup-reference-focus-out-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_RETURN_POLICY_EXCHANGE
      ? []
      : ["/popup-return-policy-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPOVER_TAB_EXCHANGE
      ? []
      : ["/popover-tab-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_DISCLOSURE_TRIGGER_EXCHANGE
      ? []
      : ["/disclosure-trigger-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENUBAR_TAB_EXCHANGE
      ? []
      : ["/menubar-tab-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENU_SUBMENU_TAB_EXCHANGE
      ? []
      : ["/menu-submenu-tab-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENU_DIALOG_EXCHANGE
      ? []
      : ["/menu-dialog-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_USE_BUTTON_EXCHANGE
      ? []
      : ["/use-button-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_RADIO_GROUP_FIELD_EXCHANGE
      ? []
      : ["/radio-group-field-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_CHOICE_KEY_EXCHANGE
      ? []
      : ["/choice-key-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_CHOICE_LABEL_EXCHANGE
      ? []
      : ["/choice-label-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_OTP_LABEL_EXCHANGE ? [] : ["/otp-label-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MODAL_INSIDE_EXCHANGE
      ? []
      : ["/floating-focus-modal-android\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SELECT_FOCUS_EXCHANGE
      ? []
      : ["/select-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_NAVIGATION_FOCUS_EXCHANGE
      ? []
      : ["/navigation-menu-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_ANCHOR_EXCHANGE
      ? []
      : ["/combobox-anchor-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_NAVIGATION_SIZING_EXCHANGE
      ? []
      : ["/navigation-menu-sizing-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_TEXT_POPUP_FIELD_EXCHANGE
      ? []
      : ["/text-popup-field-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_POPUP_INSTANT_EXCHANGE
      ? []
      : ["/combobox-popup-instant-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_AUTOCOMPLETE_HIGHLIGHT_EXCHANGE
      ? []
      : ["/autocomplete-highlight-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_CLOSED_TRIGGER_EXCHANGE
      ? []
      : ["/combobox-closed-trigger-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_RESTORATION_EXCHANGE
      ? []
      : ["/combobox-restoration-index-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_EMPTY_COMPOSITION_EXCHANGE
      ? []
      : ["/combobox-empty-composition-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_CHIPS_MOUSE_EXCHANGE
      ? []
      : ["/combobox-chips-mouse-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_CHIP_FOCUS_EXCHANGE
      ? []
      : ["/combobox-chip-focus-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_COMBOBOX_CHIP_REMOVE_EXCHANGE
      ? []
      : ["/combobox-chip-remove-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENU_FILTER_RETURN_EXCHANGE
      ? []
      : ["/menu-filter-return-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_MENU_FILTER_COMPOSITION_EXCHANGE
      ? []
      : ["/menu-filter-composition-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_INVALID_SUBMIT_EXCHANGE
      ? []
      : ["/invalid-submit-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_POPUP_EDITOR_COMPOSITION_EXCHANGE
      ? []
      : ["/popup-editor-composition-window\\.native\\.test\\.tsx$"]),
    ...(process.env.RNBASE_SELECTION_FILTER_EXCHANGE
      ? []
      : ["/selection-filter-window\\.native\\.test\\.tsx$"]),
  ],
  testMatch: [
    "<rootDir>/*.native.test.tsx",
    ...(process.env.RNBASE_CONFORMANCE_GENERATED
      ? [`${process.env.RNBASE_CONFORMANCE_GENERATED}/*.native.test.jsx`]
      : []),
  ],
  testEnvironmentOptions: { customExportConditions: ["react-native"] },
  transform: {
    "^.+\\.[jt]sx?$": [
      "babel-jest",
      {
        babelrc: false,
        configFile: false,
        plugins: [require.resolve("@babel/plugin-transform-export-namespace-from")],
        presets: [require.resolve("@react-native/babel-preset")],
      },
    ],
  },
  transformIgnorePatterns: [
    "node_modules/(?!\\.pnpm/|\\.pnpm-store/|react-native/|@react-native/|@rnbase-ui/|@base-ui/)",
  ],
};
