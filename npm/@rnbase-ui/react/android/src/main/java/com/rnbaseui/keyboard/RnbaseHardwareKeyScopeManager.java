package com.rnbaseui.keyboard;

import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.common.MapBuilder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.HashMap;
import java.util.Map;

public final class RnbaseHardwareKeyScopeManager extends ReactViewManager {
  @Override
  public String getName() {
    return "RnbaseHardwareKeyScope";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new RnbaseHardwareKeyScope(context);
  }

  @ReactProp(name = "keyBindings")
  public void setKeyBindings(ReactViewGroup view, ReadableArray keys) {
    ((RnbaseHardwareKeyScope) view).setKeyBindings(keys);
  }

  @ReactProp(name = "inputTag")
  public void setInputTag(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).setInputTag(tag);
  }

  @ReactProp(name = "comboboxActiveOption")
  public void setComboboxActiveOption(ReactViewGroup view, String label) {
    ((RnbaseHardwareKeyScope) view).setComboboxActiveOption(label);
  }

  @ReactProp(name = "comboboxChipStartKey")
  public void setComboboxChipStartKey(ReactViewGroup view, String key) {
    ((RnbaseHardwareKeyScope) view).comboboxChipStartKey = key;
  }

  @ReactProp(name = "compositeEndpointTags")
  public void setCompositeEndpointTags(ReactViewGroup view, ReadableArray tags) {
    ((RnbaseHardwareKeyScope) view).setCompositeEndpointTags(tags);
  }

  @ReactProp(name = "compositeTabOrientation")
  public void setCompositeTabOrientation(ReactViewGroup view, String orientation) {
    ((RnbaseHardwareKeyScope) view).setCompositeTabOrientation(orientation);
  }

  @ReactProp(name = "compositeCaptureAllArrows")
  public void setCompositeCaptureAllArrows(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setCompositeCaptureAllArrows(enabled);
  }

  @ReactProp(name = "compositeArrowExclusions")
  public void setCompositeArrowExclusions(ReactViewGroup view, ReadableArray tags) {
    ((RnbaseHardwareKeyScope) view).setCompositeArrowExclusions(tags);
  }

  @ReactProp(name = "compositeEditorDirection")
  public void setCompositeEditorDirection(ReactViewGroup view, String direction) {
    ((RnbaseHardwareKeyScope) view).compositeEditorDirection = direction;
  }

  @ReactProp(name = "compositeTabOnly")
  public void setCompositeTabOnly(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setCompositeTabOnly(enabled);
  }

  @ReactProp(name = "compositeTabStop")
  public void setCompositeTabStop(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).setCompositeTabStop(tag);
  }

  @ReactProp(name = "menuBindings")
  public void setMenuBindings(ReactViewGroup view, ReadableArray targets) {
    ((RnbaseHardwareKeyScope) view).setMenuBindings(targets);
  }

  @ReactProp(name = "menuTabAnchor")
  public void setMenuTabAnchor(ReactViewGroup view, ReadableMap anchor) {
    ((RnbaseHardwareKeyScope) view).menuKeyboard.setAnchor(
        anchor == null ? 0 : anchor.getInt("tag"), anchor != null && anchor.getBoolean("backwardOnly"),
        anchor != null && anchor.hasKey("contextMenu") && anchor.getBoolean("contextMenu"),
        anchor != null && anchor.hasKey("filterExcludedTags") ? anchor.getArray("filterExcludedTags") : null,
        anchor != null && anchor.hasKey("dispatchFilterTab") && anchor.getBoolean("dispatchFilterTab"));
  }

  @ReactProp(name = "retainedExitTabAnchor")
  public void setRetainedExitTabAnchor(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).retainedExitTabAnchor = tag;
  }

  @ReactProp(name = "menuTrigger")
  public void setMenuTrigger(ReactViewGroup view, boolean trigger) {
    ((RnbaseHardwareKeyScope) view).setMenuTrigger(trigger);
  }

  @ReactProp(name = "excludedTabTarget", defaultInt = android.view.View.NO_ID)
  public void setExcludedTabTarget(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).setExcludedTabTarget(tag);
  }

  @ReactProp(name = "dialogTriggerEscape")
  public void setDialogTriggerEscape(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).dialogTriggerEscape = enabled;
  }

  @ReactProp(name = "popupTrigger")
  public void setPopupTrigger(ReactViewGroup view, boolean trigger) {
    ((RnbaseHardwareKeyScope) view).popupTrigger = trigger;
  }

  @ReactProp(name = "hoverEscapeId")
  public void setHoverEscapeId(ReactViewGroup view, int id) {
    ((RnbaseHardwareKeyScope) view).setHoverEscapeId(id);
  }

  @ReactProp(name = "unfocusedEscapeId")
  public void setUnfocusedEscapeId(ReactViewGroup view, int id) {
    ((RnbaseHardwareKeyScope) view).setUnfocusedEscapeId(id);
  }

  @ReactProp(name = "filterTrigger")
  public void setFilterTrigger(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).filterTrigger = enabled;
  }

  @ReactProp(name = "skipKeyboardTab")
  public void setSkipKeyboardTab(ReactViewGroup view, boolean skip) {
    ((RnbaseHardwareKeyScope) view).setSkipKeyboardTab(skip);
  }

  @ReactProp(name = "accessibilityTraversalBeforeTag", defaultInt = android.view.View.NO_ID)
  public void setAccessibilityTraversalBeforeTag(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).setAccessibilityTraversalBeforeTag(tag);
  }

  @ReactProp(name = "accessibilityTraversalAfterTag", defaultInt = android.view.View.NO_ID)
  public void setAccessibilityTraversalAfterTag(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).setAccessibilityTraversalAfterTag(tag);
  }

  @ReactProp(name = "popoverTabBindings")
  public void setPopoverTabBindings(ReactViewGroup view, ReadableArray bindings) {
    ((RnbaseHardwareKeyScope) view).setPopoverTabBindings(bindings);
  }

  @ReactProp(name = "popupArrowRoots")
  public void setPopupArrowRoots(ReactViewGroup view, ReadableArray tags) {
    ((RnbaseHardwareKeyScope) view).setPopupArrowRoots(tags);
  }

  @ReactProp(name = "popupEscapeRoots")
  public void setPopupEscapeRoots(ReactViewGroup view, ReadableArray tags) {
    ((RnbaseHardwareKeyScope) view).setPopupEscapeRoots(tags);
  }

  @ReactProp(name = "modalTabRoots")
  public void setModalTabRoots(ReactViewGroup view, ReadableArray tags) {
    ((RnbaseHardwareKeyScope) view).dialogKeyboard.setModalRoots(tags);
  }

  @ReactProp(name = "popupReturnExclusions")
  public void setPopupReturnExclusions(ReactViewGroup view, ReadableArray exclusions) {
    ((RnbaseHardwareKeyScope) view).setPopupReturnExclusions(exclusions);
  }

  @ReactProp(name = "popupTabBindings")
  public void setPopupTabBindings(ReactViewGroup view, ReadableArray bindings) {
    ((RnbaseHardwareKeyScope) view).setPopupTabBindings(bindings);
  }

  @ReactProp(name = "popoverFocusTag")
  public void setPopoverFocusTag(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).popoverFocus.setPopupTag(tag);
  }

  @ReactProp(name = "popoverTriggerTag")
  public void setPopoverTriggerTag(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).popoverTriggerTag = tag;
  }

  @ReactProp(name = "toolbarDialogTriggerTag")
  public void setToolbarDialogTriggerTag(ReactViewGroup view, int tag) {
    ((RnbaseHardwareKeyScope) view).dialogKeyboard.setToolbarTrigger(tag);
  }

  @ReactProp(name = "popupViewFocus")
  public void setPopupViewFocus(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setPopupViewFocus(enabled);
  }

  @ReactProp(name = "scriptedPopupFocus")
  public void setScriptedPopupFocus(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).scriptedPopupFocus = enabled;
  }

  @ReactProp(name = "focusDisabledRadio")
  public void setFocusDisabledRadio(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).focusDisabledRadio = enabled;
  }

  @ReactProp(name = "focusNonTabStop")
  public void setFocusNonTabStop(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).focusNonTabStop = enabled;
  }

  @ReactProp(name = "contextMenuTab")
  public void setContextMenuTab(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setContextMenuTab(enabled);
  }

  @ReactProp(name = "controlledPopupTabBindings")
  public void setControlledPopupTabBindings(ReactViewGroup view, ReadableArray bindings) {
    RnbasePopoverKeyboard keyboard = ((RnbaseHardwareKeyScope) view).popoverKeyboard;
    keyboard.clearControlledBindings();
    if (bindings == null) return;
    for (int i = 0; i < bindings.size(); i++) {
      ReadableMap binding = bindings.getMap(i);
      keyboard.bindControlled(binding.getInt("id"), binding.getInt("popupTag"),
          binding.getInt("triggerTag"), binding.getBoolean("backwardOnly"));
    }
  }

  @ReactProp(name = "comboboxTabBindings")
  public void setComboboxTabBindings(ReactViewGroup view, ReadableArray bindings) {
    RnbaseComboboxKeyboard keyboard = ((RnbaseHardwareKeyScope) view).comboboxKeyboard;
    keyboard.clearBindings();
    if (bindings == null) return;
    for (int index = 0; index < bindings.size(); index++) {
      ReadableMap binding = bindings.getMap(index);
      keyboard.bind(binding.getInt("inputTag"), binding.getInt("popupTag"));
    }
  }

  @ReactProp(name = "navigationMenuTabBindings")
  public void setNavigationMenuTabBindings(ReactViewGroup view, ReadableArray bindings) {
    RnbaseNavigationMenuKeyboard keyboard = ((RnbaseHardwareKeyScope) view).navigationMenuKeyboard;
    keyboard.clearBindings();
    if (bindings == null) return;
    for (int index = 0; index < bindings.size(); index++) {
      ReadableMap binding = bindings.getMap(index);
      keyboard.bind(binding.getInt("triggerTag"), binding.getInt("popupTag"));
    }
  }

  @ReactProp(name = "navigationMenuTrigger")
  public void setNavigationMenuTrigger(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setNavigationMenuTrigger(enabled);
  }

  @ReactProp(name = "dialogKeyboardMode")
  public void setDialogKeyboardMode(ReactViewGroup view, String mode) {
    ((RnbaseHardwareKeyScope) view).dialogKeyboard.setMode(mode);
  }

  @ReactProp(name = "buttonActivation")
  public void setButtonActivation(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setButtonActivation(enabled);
  }

  @ReactProp(name = "choiceActivation")
  public void setChoiceActivation(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setChoiceActivation(enabled);
  }

  @ReactProp(name = "sliderThumb")
  public void setSliderThumb(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setSliderThumb(enabled);
  }

  @ReactProp(name = "sliderContactFocus")
  public void setSliderContactFocus(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).sliderContactFocus = enabled;
  }

  @ReactProp(name = "sliderTabOnly")
  public void setSliderTabOnly(ReactViewGroup view, boolean tabOnly) {
    ((RnbaseHardwareKeyScope) view).setSliderTabOnly(tabOnly);
  }

  @ReactProp(name = "sliderContentInvalid")
  public void setSliderContentInvalid(ReactViewGroup view, boolean invalid) {
    ((RnbaseHardwareKeyScope) view).setSliderContentInvalid(invalid);
  }

  @ReactProp(name = "sliderAccessibilityRange")
  public void setSliderAccessibilityRange(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setSliderAccessibilityRange(enabled);
  }

  @ReactProp(name = "viewContentInvalid")
  public void setViewContentInvalid(ReactViewGroup view, boolean invalid) {
    ((RnbaseHardwareKeyScope) view).setViewContentInvalid(invalid);
  }

  @ReactProp(name = "editorContentInvalid")
  public void setEditorContentInvalid(ReactViewGroup view, boolean invalid) {
    ((RnbaseHardwareKeyScope) view).setEditorContentInvalid(invalid);
  }

  @ReactProp(name = "textInputMode")
  public void setTextInputMode(ReactViewGroup view, String mode) {
    ((RnbaseHardwareKeyScope) view).setTextInputMode(mode);
  }

  @ReactProp(name = "readOnlyText")
  public void setReadOnlyText(ReactViewGroup view, String text) {
    ((RnbaseHardwareKeyScope) view).setReadOnlyText(text);
  }

  @ReactProp(name = "otpComposition")
  public void setOtpComposition(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setOtpComposition(enabled);
  }

  @ReactProp(name = "otpBatchBackspace")
  public void setOtpBatchBackspace(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setOtpBatchBackspace(enabled);
  }

  @ReactProp(name = "otpPaste")
  public void setOtpPaste(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setOtpPaste(enabled);
  }

  @ReactProp(name = "deferReleaseFocus")
  public void setDeferReleaseFocus(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setDeferReleaseFocus(enabled);
  }

  @ReactProp(name = "numberFieldPaste")
  public void setNumberFieldPaste(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).setNumberFieldPaste(enabled);
  }

  @ReactProp(name = "toastHoverEnabled")
  public void setToastHoverEnabled(ReactViewGroup view, boolean enabled) {
    ((RnbaseHardwareKeyScope) view).toastKeyboard.setHoverEnabled(enabled);
  }

  @ReactProp(name = "toastViewports")
  public void setToastViewports(ReactViewGroup view, ReadableArray viewports) {
    ((RnbaseHardwareKeyScope) view).toastKeyboard.setViewports(viewports);
  }

  @Override
  protected void onAfterUpdateTransaction(ReactViewGroup view) {
    super.onAfterUpdateTransaction(view);
    ((RnbaseHardwareKeyScope) view).attachInput();
  }

  @Override
  public void onDropViewInstance(ReactViewGroup view) {
    ((RnbaseHardwareKeyScope) view).setSliderAccessibilityRange(false);
    super.onDropViewInstance(view);
  }

  @Override public Map<String, Integer> getCommandsMap() {
    var commands = new HashMap<>(super.getCommandsMap());
    commands.put("blurRadioTarget", 3);
    return commands;
  }

  @Override
  public void receiveCommand(ReactViewGroup view, String commandId, ReadableArray args) {
    if ("focusCompositeTab".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).focusCompositeTab(args.getInt(0), args.getInt(1));
    } else if ("focusReadOnlyInput".equals(commandId)) {
      ((RnbaseHardwareKeyScope) view).focusReadOnlyInput();
    } else if ("focusSliderThumb".equals(commandId)) {
      ((RnbaseHardwareKeyScope) view).focusSliderThumb();
    } else if ("commitFilterKey".equals(commandId) && args != null && args.size() == 3) {
      ((RnbaseHardwareKeyScope) view).commitFilterKey(args.getInt(0), args.getInt(1), args.getString(2));
    } else if ("focusPopupView".equals(commandId) && args != null && args.size() >= 1 && args.size() <= 3) {
      ((RnbaseHardwareKeyScope) view).focusPopupView(args.getInt(0),
          args.size() > 1 && args.getBoolean(1), args.size() > 2 && args.getBoolean(2));
    } else if ("focusScriptedPopup".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).focusScriptedPopup(args.getInt(0), args.getInt(1));
    } else if ("focusContextMenuPopup".equals(commandId) && args != null && args.size() == 3) {
      ((RnbaseHardwareKeyScope) view).focusContextMenuPopup(args.getInt(0), args.getInt(1), (long) args.getDouble(2));
    } else if ("restoreContextMenuFocus".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).restoreContextMenuFocus(args.getInt(0), args.getInt(1));
    } else if ("blurRadioTarget".equals(commandId) && args != null && args.size() == 1) {
      ((RnbaseHardwareKeyScope) view).blurRadioTarget(args.getInt(0));
    } else if ("focusMenuTarget".equals(commandId) && args != null && args.size() == 1) {
      ((RnbaseHardwareKeyScope) view).focusMenuTarget(args.getInt(0));
    } else if ("focusMenuTargetFrom".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).focusMenuTargetFrom(args.getInt(0), args.getInt(1));
    } else if ("focusMenuTabTarget".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).focusMenuTabTarget(args.getInt(0), args.getInt(1));
    } else if ("focusControlledPopupTabTarget".equals(commandId) && args != null && args.size() == 4) {
      RnbasePopoverKeyboard.moveFocus(view, args.getInt(0), args.getInt(1), args.getInt(2), args.getBoolean(3));
    } else if ("focusToolbarDialogPopup".equals(commandId) && args != null && args.size() == 1) {
      ((RnbaseHardwareKeyScope) view).dialogKeyboard.focusToolbarPopup(args.getInt(0));
    } else if ("focusDialogTarget".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).dialogKeyboard.focusInitial(args.getInt(0), args.getBoolean(1));
    } else if ("focusPopoverTarget".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).popoverFocus.focusInitial(args.getInt(0), args.getInt(1));
    } else if ("recoverHiddenPopoverFocus".equals(commandId) && args != null && args.size() == 2) {
      ((RnbaseHardwareKeyScope) view).popoverFocus.recoverHiddenPress(args.getInt(0), args.getInt(1));
    } else if ("activateButton".equals(commandId) && args != null && args.size() == 6) {
      ((RnbaseHardwareKeyScope) view).activateButton(args.getInt(0), args.getString(1),
          args.getBoolean(2), args.getBoolean(3), args.getBoolean(4), args.getBoolean(5));
    } else if ("applyToastShortcut".equals(commandId) && args != null && args.size() == 3) {
      ((RnbaseHardwareKeyScope) view).toastKeyboard.apply(args.getInt(0), args.getString(1),
          args.getBoolean(2));
    } else {
      super.receiveCommand(view, commandId, args);
    }
  }

  @Override
  public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
    return MapBuilder.<String, Object>builder()
        .put(RnbaseHardwareKeyScope.KEY_EVENT, MapBuilder.of("registrationName", "onHardwareKey"))
        .put(RnbaseOtpComposition.EVENT, MapBuilder.of("registrationName", "onOtpComposition"))
        .put(RnbaseOtpBatchBackspace.EVENT, MapBuilder.of("registrationName", "onOtpBatchBackspace"))
        .put(RnbaseClipboardPaste.OTP_EVENT, MapBuilder.of("registrationName", "onOtpPaste"))
        .put(RnbaseClipboardPaste.NUMBER_FIELD_EVENT, MapBuilder.of("registrationName", "onNumberFieldPaste"))
        .put(RnbaseToastKeyboard.HOVER_EVENT, MapBuilder.of("registrationName", "onToastScopeHover"))
        .put(RnbaseToastKeyboard.FOCUS_EVENT, MapBuilder.of("registrationName", "onToastScopeFocus"))
        .build();
  }
}
