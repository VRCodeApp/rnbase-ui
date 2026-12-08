package com.rnbaseui.keyboard;

import android.graphics.Rect;
import android.os.Build;
import android.text.TextUtils;
import android.util.SparseLongArray;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import android.view.inputmethod.BaseInputConnection;
import android.widget.EditText;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.uimanager.ReactAccessibilityDelegate.AccessibilityRole;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventCategoryDef;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.KeyDownEvent;
import com.facebook.react.uimanager.events.KeyUpEvent;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.WeakHashMap;

final class RnbaseHardwareKeyScope extends ReactViewGroup {
  static final String KEY_EVENT = "topHardwareKey";
  // An input registration is a layout-neutral sibling of a stock RN EditText.
  // Keep the lookup weak and use it only from Android's UI thread.
  private static final Map<View, WeakReference<RnbaseHardwareKeyScope>> inputs = new WeakHashMap<>();
  private static final Map<View, WeakReference<RnbaseHardwareKeyScope>> popupTriggers = new WeakHashMap<>();
  private static final Set<View> installed = java.util.Collections.newSetFromMap(new WeakHashMap<>());
  private static final Set<RnbaseHardwareKeyScope> excludedFromTab =
      java.util.Collections.newSetFromMap(new WeakHashMap<>());
  private static final OnKeyListener inputKeys = (view, code, event) -> {
    if (dispatchPopupTriggerEscape(event, view)) return true;
    RnbaseHardwareKeyScope owner = registeredInput(view);
    // Generic capture happens before the React root dispatches to its children.
    if (owner != null && owner.sliderThumb && ReactNativeFeatureFlags.enableKeyEvents()) return false;
    if (owner != null && owner.sliderThumb && code == KeyEvent.KEYCODE_ENTER) {
      owner.forwardHardwareKey(event, view, "Enter");
      // Keep the stock View's press and release behavior. Only the focused listener
      // forwards Enter so an ancestor scope cannot emit another copy.
      return false;
    }
    if (owner != null && owner.navigationMenuTrigger && !ReactNativeFeatureFlags.enableKeyEvents()
        && (code == KeyEvent.KEYCODE_PAGE_DOWN || code == KeyEvent.KEYCODE_PAGE_UP)) {
      // Let the public trigger and its ancestors observe the key while Android handles paging.
      owner.forwardHardwareKey(event, view, code == KeyEvent.KEYCODE_PAGE_DOWN ? "PageDown" : "PageUp");
      return false;
    }
    return owner != null && owner.handle(event, view, false);
  };

  private final Set<String> bindings = new HashSet<>();
  private final Map<Integer, Set<String>> menuBindings = new HashMap<>();
  private int filterListTag = View.NO_ID;
  private final Set<Integer> popupArrowRoots = new HashSet<>();
  private final Set<Integer> popupEscapeRoots = new HashSet<>();
  private int popupEscapeTarget = View.NO_ID;
  private final Map<Long, Long> popupEscapePresses = new HashMap<>();
  private final Set<Integer> compositeEndpointTags = new HashSet<>();
  private String compositeTabOrientation;
  private boolean compositeCaptureAllArrows;
  private boolean compositeTabOnly;
  private final Set<Integer> compositeArrowExclusions = new HashSet<>();
  String compositeEditorDirection;
  private int compositeTabStop;
  int retainedExitTabAnchor;
  private final Map<Long, Long> composingCandidateKeys = new HashMap<>();
  private final SparseLongArray composingEscapes = new SparseLongArray();
  private final Map<Long, Long> pressed = new HashMap<>();
  private final ThemedReactContext reactContext;
  private int hoverEscapeId;
  private int hoverEscapeDevice;
  private long hoverEscapeDown = -1;
  private RnbaseViewKeyCapture unfocusedEscapeCapture;
  private int unfocusedEscapeId;
  private int unfocusedEscapeDevice;
  private long unfocusedEscapeDown = -1;
  final RnbaseToastKeyboard toastKeyboard = new RnbaseToastKeyboard(this);
  final RnbaseDialogKeyboard dialogKeyboard = new RnbaseDialogKeyboard(this,
      view -> view instanceof RnbaseHardwareKeyScope
          && ((RnbaseHardwareKeyScope) view).dialogKeyboard.isBoundary(),
      RnbaseHardwareKeyScope::isTriggerPopup,
      this::isChildPopup);
  final RnbaseMenuKeyboard menuKeyboard = new RnbaseMenuKeyboard(this,
      view -> view instanceof RnbaseHardwareKeyScope keyScope
          && (!keyScope.menuBindings.isEmpty() || keyScope.menuKeyboard.isFilterBoundary()),
      view -> view instanceof RnbaseHardwareKeyScope
          && ((RnbaseHardwareKeyScope) view).dialogKeyboard.isBoundary());
  final RnbasePopoverKeyboard popoverKeyboard = new RnbasePopoverKeyboard();
  final RnbasePopoverFocus popoverFocus = new RnbasePopoverFocus(this);
  int popoverTriggerTag;
  final RnbaseComboboxKeyboard comboboxKeyboard = new RnbaseComboboxKeyboard();
  final RnbaseNavigationMenuKeyboard navigationMenuKeyboard = new RnbaseNavigationMenuKeyboard();
  private RnbaseContextMenuFocus contextMenuFocus;
  private int inputTag;
  private boolean menuTrigger;
  private boolean navigationMenuTrigger;
  boolean popupTrigger;
  boolean dialogTriggerEscape;
  private int excludedTabTarget = View.NO_ID;
  boolean filterTrigger;
  private RnbasePopupReturnFocus popupReturnFocus;
  private boolean popupViewFocus;
  private ViewTreeObserver.OnPreDrawListener pendingPopupFocus;
  boolean scriptedPopupFocus;
  boolean focusNonTabStop;
  boolean focusDisabledRadio;
  private boolean buttonActivation;
  private boolean choiceActivation;
  private boolean sliderThumb;
  boolean sliderContactFocus;
  private boolean sliderTabOnly;
  private RnbaseSliderAccessibility sliderAccessibility;
  private boolean sliderContentInvalid;
  private boolean skipKeyboardTab;
  private int accessibilityTraversalBeforeTag = View.NO_ID;
  private int accessibilityTraversalAfterTag = View.NO_ID;
  private View traversalTarget;
  private ViewTreeObserver traversalObserver;
  private final ViewTreeObserver.OnGlobalLayoutListener applyTraversal = this::applyAccessibilityTraversal;
  private View input;
  private String comboboxActiveOption;
  String comboboxChipStartKey;
  private String appliedComboboxOption;
  private CharSequence previousInputStateDescription;
  private ViewTreeObserver inputObserver;
  private RnbaseViewKeyCapture viewKeyCapture;
  private RnbaseViewKeyCapture composingKeyCapture;
  private String textInputMode;
  private boolean defersReleaseFocus;
  private RnbaseReleaseFocusGuard releaseFocusGuard;
  private boolean editorContentInvalid;
  private boolean viewContentInvalid;
  private RnbaseFieldValidity fieldValidity;
  private String readOnlyText;
  private RnbaseReadOnlyInput readOnlyInput;
  private boolean observesOtpComposition;
  private boolean observesOtpBatchBackspace;
  private RnbaseOtpComposition otpComposition;
  private boolean receivesOtpPaste;
  private boolean observesNumberFieldPaste;
  private RnbaseClipboardPaste clipboardPaste;
  private boolean pendingFocus;
  private Runnable pendingMenuFocus;
  private Runnable restoreMenuTargetFocusability;

  RnbaseHardwareKeyScope(ThemedReactContext context) {
    super(context);
    reactContext = context;
  }

  void setKeyBindings(ReadableArray keys) {
    bindings.clear();
    if (keys != null) {
      for (int i = 0; i < keys.size(); i++) {
        String binding = keys.getString(i);
        // Combobox registers its original spelling so it also works with older linked scopes.
        bindings.add("ComboboxIme".equals(binding) ? "ImeCandidate" : binding);
      }
    }
    updateComposingKeyCapture();
  }

  void setInputTag(int tag) {
    if (inputTag != tag) {
      releaseMenuTargetFocusability();
      releaseAccessibilityTraversal();
    }
    inputTag = tag;
  }

  void setAccessibilityTraversalBeforeTag(int tag) {
    accessibilityTraversalBeforeTag = tag;
  }

  void setAccessibilityTraversalAfterTag(int tag) {
    accessibilityTraversalAfterTag = tag;
  }

  void setComboboxActiveOption(String label) {
    comboboxActiveOption = label;
  }

  void setPopupArrowRoots(ReadableArray tags) {
    setTags(popupArrowRoots, tags);
  }

  void setPopupEscapeRoots(ReadableArray tags) {
    popupEscapePresses.clear();
    popupEscapeRoots.clear();
    popupEscapeTarget = View.NO_ID;
    if (tags != null) {
      for (int i = 0; i < tags.size(); i++) popupEscapeRoots.add(tags.getInt(i));
    }
  }

  void setCompositeEndpointTags(ReadableArray tags) {
    setTags(compositeEndpointTags, tags);
  }

  void setCompositeArrowExclusions(ReadableArray tags) {
    setTags(compositeArrowExclusions, tags);
  }

  private static void setTags(Set<Integer> target, ReadableArray tags) {
    target.clear();
    if (tags != null) {
      for (int i = 0; i < tags.size(); i++) target.add(tags.getInt(i));
    }
  }

  void setCompositeTabOrientation(String orientation) {
    compositeTabOrientation = orientation;
  }

  void setCompositeCaptureAllArrows(boolean enabled) {
    compositeCaptureAllArrows = enabled;
  }

  void setCompositeTabOnly(boolean enabled) {
    compositeTabOnly = enabled;
  }

  void setCompositeTabStop(int tag) {
    compositeTabStop = tag;
  }

  private boolean managesTabs() {
    return compositeTabOnly || "horizontal".equals(compositeTabOrientation)
        || "vertical".equals(compositeTabOrientation);
  }

  @Override
  public void addFocusables(ArrayList<View> views, int direction, int mode) {
    int start = views.size();
    super.addFocusables(views, direction, mode);
    if (direction != View.FOCUS_FORWARD && direction != View.FOCUS_BACKWARD) {
      if (!compositeArrowExclusions.isEmpty()) {
        for (int i = views.size() - 1; i >= start; i--) {
          if (compositeArrowExclusions.contains(views.get(i).getId())) views.remove(i);
        }
      }
      return;
    }
    if (popupViewFocus || excludedTabTarget != View.NO_ID) {
      for (RnbaseHardwareKeyScope scope : excludedFromTab) {
        if (scope.excludedTabTarget == View.NO_ID || scope.getRootView() != getRootView()) continue;
        for (int i = views.size() - 1; i >= start; i--) {
          View candidate = views.get(i);
          // FocusFinder needs the current trigger as the starting point after an explicit focus request.
          if (candidate.getId() == scope.excludedTabTarget && !candidate.isFocused()) views.remove(i);
        }
      }
    }
    if (!managesTabs()) return;
    View focused = findFocus();
    int stop = focused != null && compositeEndpointTags.contains(focused.getId())
        ? focused.getId() : compositeTabStop;
    for (int i = views.size() - 1; i >= start; i--) {
      int tag = views.get(i).getId();
      if (tag != stop && compositeEndpointTags.contains(tag)) views.remove(i);
    }
  }

  void setPopupReturnExclusions(ReadableArray entries) {
    if (popupReturnFocus == null) {
      if (entries == null || entries.size() == 0) return;
      popupReturnFocus = new RnbasePopupReturnFocus(this);
    }
    popupReturnFocus.update(entries);
  }

  @Override
  protected boolean onRequestFocusInDescendants(int direction, Rect previous) {
    View excluded = popupReturnFocus == null ? null : popupReturnFocus.excludedDefaultTarget();
    if ((excluded == null && (!managesTabs() || compositeEndpointTags.isEmpty()))
        || direction != View.FOCUS_DOWN || previous != null || getRootView().hasFocus()) {
      return super.onRequestFocusInDescendants(direction, previous);
    }
    // When no View is focused, Android restores focus in the DOWN direction.
    for (View candidate : getFocusables(View.FOCUS_FORWARD)) {
      if (candidate != this && candidate != excluded && candidate.requestFocus(direction, previous)) return true;
    }
    return false;
  }

  static boolean atEditorBoundary(ReactEditText editor, boolean backward) {
    var text = editor.getText();
    int start = editor.getSelectionStart();
    if (text == null || start < 0 || start != editor.getSelectionEnd()
        || BaseInputConnection.getComposingSpanStart(text) >= 0) return false;
    return backward ? start == 0 : start == text.length();
  }

  void focusCompositeTab(int sourceTag, int targetTag) {
    if (!managesTabs() || !compositeEndpointTags.contains(targetTag)) return;
    View target = findViewById(targetTag);
    if (sourceTag != View.NO_ID && compositeEditorDirection != null) {
      View source = findFocus();
      if (isCompositeTarget(source) && source.getId() == sourceTag && target != null
          && target.isShown() && target.isEnabled()) {
        // A captured first arrow after a click reaches JS before Android leaves touch mode.
        RnbaseDialogKeyboard.requestFocus(target, !source.isInTouchMode());
      }
      return;
    }
    if (target instanceof ReactViewGroup && target != this && target.isShown()
        && target.isEnabled() && target.isFocusable()) {
      if (sourceTag == View.NO_ID) {
        // A stock mouse down can clear focus as the window enters touch mode.
        if (target.hasWindowFocus()) requestMouseFocus(target);
      } else {
        View source = findFocus();
        if (isCompositeTarget(source) && source.getId() == sourceTag) target.requestFocus();
      }
    }
  }

  void setMenuTrigger(boolean trigger) {
    menuTrigger = trigger;
  }

  void setExcludedTabTarget(int tag) {
    excludedTabTarget = tag;
    setSkipKeyboardTab(tag != View.NO_ID);
  }

  void setSkipKeyboardTab(boolean skip) {
    skipKeyboardTab = skip;
    if (skip && isAttachedToWindow()) excludedFromTab.add(this);
    else excludedFromTab.remove(this);
  }

  void setSliderTabOnly(boolean tabOnly) {
    sliderTabOnly = tabOnly;
  }

  private boolean isSliderTabRegistration() {
    return sliderThumb || sliderTabOnly;
  }

  static boolean skipsRadioTab(View view) {
    RnbaseHardwareKeyScope owner = registeredInput(view);
    return owner != null && owner.menuTrigger && owner.skipKeyboardTab;
  }

  static boolean skipsKeyboardTab(View target) {
    return skipsKeyboardTab(target, false);
  }

  static boolean skipsSliderTab(View target) {
    return skipsKeyboardTab(target, true);
  }

  private static boolean skipsKeyboardTab(View target, boolean slider) {
    View root = target.getRootView();
    for (RnbaseHardwareKeyScope registration : excludedFromTab) {
      if (registration.isSliderTabRegistration() == slider && registration.inputTag == target.getId()
          && registration.getRootView() == root) return true;
    }
    return false;
  }

  static boolean hasSliderTabExclusion(View container) {
    View root = container.getRootView();
    for (RnbaseHardwareKeyScope registration : excludedFromTab) {
      if (registration.isSliderTabRegistration() && registration.inputTag > 0
          && registration.getRootView() == root
          && container.findViewById(registration.inputTag) != null) return true;
    }
    return false;
  }

  void setButtonActivation(boolean enabled) {
    if (buttonActivation != enabled) {
      detachInput();
      pressed.clear();
      buttonActivation = enabled;
    }
  }

  void setChoiceActivation(boolean enabled) {
    if (choiceActivation != enabled) {
      detachInput();
      pressed.clear();
      choiceActivation = enabled;
    }
  }

  void setSliderThumb(boolean enabled) {
    if (sliderThumb != enabled) {
      detachInput();
      pressed.clear();
      sliderThumb = enabled;
    }
  }

  void focusSliderThumb() {
    View target = input;
    if (sliderContactFocus && sliderThumb && target != null && target.isAttachedToWindow()
        && target.isShown() && target.isEnabled() && target.hasWindowFocus()
        && registeredInput(target) == this) {
      requestMouseFocus(target);
    }
  }

  void setSliderContentInvalid(boolean invalid) {
    sliderContentInvalid = invalid;
  }

  void setSliderAccessibilityRange(boolean enabled) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
    if (enabled && sliderAccessibility == null) {
      sliderAccessibility = new RnbaseSliderAccessibility(this);
    } else if (!enabled && sliderAccessibility != null) {
      sliderAccessibility.update(0, false);
      sliderAccessibility = null;
    }
  }

  void activateButton(int tag, String key, boolean alt, boolean ctrl, boolean meta, boolean shift) {
    View target = input;
    boolean acceptsKey = (isButtonKey(key) && bindings.contains(key))
        || (choiceActivation && isChoiceKey(key));
    if (!acceptsKey || target == null || target.getId() != tag
        || registeredInput(target) != this || !target.isFocused() || !target.hasWindowFocus()) {
      return;
    }
    WritableMap data = Arguments.createMap();
    data.putInt("target", tag);
    data.putInt("detail", 0);
    data.putString("key", key);
    data.putBoolean("altKey", alt);
    data.putBoolean("ctrlKey", ctrl);
    data.putBoolean("metaKey", meta);
    data.putBoolean("shiftKey", shift);
    emitOnView(target, "topClick", data);
  }

  void setMenuBindings(ReadableArray targets) {
    menuBindings.clear();
    filterListTag = View.NO_ID;
    if (targets == null) return;
    for (int i = 0; i < targets.size(); i++) {
      ReadableMap target = targets.getMap(i);
      ReadableArray keys = target.getArray("keys");
      Set<String> registered = new HashSet<>();
      for (int j = 0; j < keys.size(); j++) registered.add(keys.getString(j));
      int tag = target.getInt("tag");
      menuBindings.put(tag, registered);
      if (registered.contains("FilterListNavigation")) filterListTag = tag;
    }
  }

  void setPopoverTabBindings(ReadableArray bindings) {
    popoverKeyboard.clearBindings();
    if (bindings == null) return;
    for (int i = 0; i < bindings.size(); i++) {
      ReadableMap binding = bindings.getMap(i);
      if (binding != null) {
        popoverKeyboard.bind(binding.getInt("id"), binding.getInt("popupTag"), binding.getInt("triggerTag"));
      }
    }
  }

  void setPopupTabBindings(ReadableArray bindings) {
    popoverKeyboard.clearPopupBoundaries();
    if (bindings == null) return;
    for (int i = 0; i < bindings.size(); i++) {
      ReadableMap binding = bindings.getMap(i);
      popoverKeyboard.bindPopupBoundary(binding.getInt("id"), binding.getInt("popupTag"),
          binding.getInt("triggerTag"), binding.getBoolean("backwardOnly"),
          binding.hasKey("focusEmptyPopup") && binding.getBoolean("focusEmptyPopup"));
    }
  }

  void focusMenuTabTarget(int sourceTag, int destinationTag) {
    menuKeyboard.moveFocus(sourceTag, destinationTag, menuTrigger ? inputTag : 0);
  }

  static RnbaseMenuKeyboard menuKeyboardForTrigger(View trigger) {
    RnbaseHardwareKeyScope owner = registeredInput(trigger);
    return owner != null && owner.menuTrigger ? owner.menuKeyboard : null;
  }

  static RnbaseMenuKeyboard menuKeyboardForItem(View item) {
    // A submenu trigger is registered as an item in its parent's popup scope.
    for (ViewParent parent = item.getParent(); parent instanceof View; parent = parent.getParent()) {
      if (parent instanceof RnbaseHardwareKeyScope scope && scope.menuBindings.containsKey(item.getId())) {
        return scope.menuKeyboard;
      }
    }
    return null;
  }

  void blurRadioTarget(int tag) {
    if (!focusDisabledRadio || tag != inputTag) return;
    cancelMenuFocus();
    if (input != null && input.isFocused()) input.clearFocus();
  }

  void focusMenuTarget(int tag) {
    cancelMenuFocus();
    if (!isAttachedToWindow()) {
      // View queues this callback until it is attached to the Fabric surface.
      pendingMenuFocus = () -> focusMenuTarget(tag);
      postOnAnimation(pendingMenuFocus);
      return;
    }
    focusMenuTarget(tag, getRootView().findFocus(), 3);
  }

  void focusMenuTargetFrom(int sourceTag, int tag) {
    // Focus can move on before JavaScript hears the blur, such as into a Dialog that
    // the leaving row opened. The row gives up only the focus it still holds.
    View current = getRootView().findFocus();
    if (current != null && current.getId() != sourceTag) return;
    focusMenuTarget(tag);
  }

  void setPopupViewFocus(boolean enabled) {
    popupViewFocus = enabled;
    if (!enabled) cancelPopupFocus();
  }

  private void cancelPopupFocus() {
    if (pendingPopupFocus == null) return;
    getViewTreeObserver().removeOnPreDrawListener(pendingPopupFocus);
    pendingPopupFocus = null;
  }

  void focusPopupView(int tag, boolean emptyModal) {
    focusPopupView(tag, emptyModal, false);
  }

  void focusPopupView(int tag, boolean emptyModal, boolean withoutTabStop) {
    cancelPopupFocus();
    if (!popupViewFocus || tag <= 0) return;
    View target = findViewById(tag);
    if (target != null && target.isShown()) {
      focusMountedPopup(target, emptyModal, withoutTabStop);
    } else if (isAttachedToWindow() && hasWindowFocus()) {
      // Fabric dispatches commands before inserting this batch's children, and before showing a
      // popup that stayed mounted while closed. Resolve the requested tag after layout, while the
      // original window and focus still own the request.
      View previousFocus = getRootView().findFocus();
      pendingPopupFocus = new ViewTreeObserver.OnPreDrawListener() {
        // A busy device can draw a frame before the insert, so one early frame is not final.
        private int frames = 3;

        @Override public boolean onPreDraw() {
          if (pendingPopupFocus != this) return true;
          View mounted = findViewById(tag);
          // Removing a popup that is closing in this batch makes Android hand its focus to another
          // View. That is not a newer focus owner.
          boolean owned = hasWindowFocus() && (getRootView().findFocus() == previousFocus
              || (previousFocus != null && !previousFocus.isAttachedToWindow()));
          if (owned && (mounted == null || !mounted.isShown()) && --frames > 0) {
            postInvalidateOnAnimation();
            return true;
          }
          cancelPopupFocus();
          if (owned) focusMountedPopup(mounted, emptyModal, withoutTabStop);
          return true;
        }
      };
      getViewTreeObserver().addOnPreDrawListener(pendingPopupFocus);
    }
  }

  private void focusMountedPopup(View target, boolean emptyModal, boolean withoutTabStop) {
    if (target != null && target != this && target.isAttachedToWindow()
        && target.isShown() && target.isEnabled()) {
      if (emptyModal && !target.isFocusable()) dialogKeyboard.focusEmptyPrivateModal(target);
      else if (withoutTabStop && !target.isFocusable() && !target.hasFocus()) {
        // A popup that asks for its own default focus stays out of Tab traversal.
        releaseMenuTargetFocusability();
        focusWithoutTabStop(target);
      } else requestMouseFocus(target);
    }
  }

  void focusScriptedPopup(int tag, int triggerTag) {
    if (!scriptedPopupFocus || !isAttachedToWindow()) return;
    View root = getRootView();
    View trigger = root.findViewById(triggerTag);
    // Stock Enter can emit the same click payload as performClick(). The
    // keyboard trigger already owns input focus and keeps it on this route.
    if (trigger == null || trigger.isFocused()) return;
    View popup = root.findViewById(tag);
    if (popup instanceof ViewGroup && popup != this && popup != trigger
        && popup.isAttachedToWindow() && popup.isShown() && popup.isEnabled() && !popup.hasFocus()) {
      if (popup.isFocusable()) requestMouseFocus(popup);
      else focusWithoutTabStop(popup);
    }
  }

  void setContextMenuTab(boolean enabled) {
    if (enabled && contextMenuFocus == null) {
      contextMenuFocus = new RnbaseContextMenuFocus(this);
      contextMenuFocus.attach();
    } else if (!enabled && contextMenuFocus != null) {
      contextMenuFocus.detach();
      contextMenuFocus = null;
    }
  }

  void focusContextMenuPopup(int popupTag, int targetTag, long eventTime) {
    if (contextMenuFocus != null) contextMenuFocus.focusPopup(popupTag, targetTag, eventTime);
  }

  void restoreContextMenuFocus(int popupTag, int targetTag) {
    if (contextMenuFocus != null) contextMenuFocus.restoreAfterTab(popupTag, targetTag);
  }

  @Override
  protected boolean dispatchHoverEvent(MotionEvent event) {
    boolean insideToast = toastKeyboard.onHover(event);
    return super.dispatchHoverEvent(event) || insideToast;
  }

  @Override
  public boolean dispatchTouchEvent(MotionEvent event) {
    if (contextMenuFocus != null) contextMenuFocus.onTouch(event);
    toastKeyboard.onTouch(event);
    return super.dispatchTouchEvent(event);
  }

  static boolean requestMouseFocus(View target) {
    if (!target.isFocusable()) return false;
    if (!target.isInTouchMode() || target.isFocusableInTouchMode()) {
      return RnbaseDialogKeyboard.requestFocus(target, false);
    }
    // Leaving touch mode without a focused view can first focus the underlay.
    // Establish the requested focus before asking the window to leave touch mode.
    int focusable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
        ? target.getFocusable() : View.FOCUSABLE;
    target.setFocusableInTouchMode(true);
    try {
      return RnbaseDialogKeyboard.requestFocus(target, true)
          && RnbaseDialogKeyboard.requestFocus(target, false);
    } finally {
      target.setFocusableInTouchMode(false);
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) target.setFocusable(focusable);
    }
  }

  private void focusMenuTarget(int tag, View previousFocus, int frames) {
    pendingMenuFocus = null;
    if (!isAttachedToWindow() || getRootView().findFocus() != previousFocus) return;

    View target = menuTrigger && tag == inputTag ? input
        : menuBindings.containsKey(tag) ? getRootView().findViewById(tag) : null;
    if (target != null && target != this && target.isShown() && !(target instanceof EditText)) {
      if (focusDisabledRadio && target == input && !target.isEnabled()
          && Boolean.TRUE.equals(target.getTag(com.facebook.react.R.id.accessibility_state_disabled))) {
        if (focusWithoutTabStop(target, true)) return;
      } else if (target.isFocusable() ? requestMouseFocus(target)
          : focusNonTabStop && target == input && target.isEnabled() && focusWithoutTabStop(target)) return;
    }
    // Fabric can dispatch a command one frame before the popup's target or bindings mount.
    if (frames > 0) {
      pendingMenuFocus = () -> focusMenuTarget(tag, previousFocus, frames - 1);
      postOnAnimation(pendingMenuFocus);
    }
  }

  private boolean focusWithoutTabStop(View target) {
    return focusWithoutTabStop(target, false);
  }

  private boolean focusWithoutTabStop(View target, boolean disabledTarget) {
    // A disabled radio or chip can take an explicit ref request. Restore its native state on blur
    // so ordinary Tab traversal still skips it. Its accessibility node stays disabled.
    int tag = target.getId();
    boolean clickable = target.isClickable();
    if (disabledTarget) {
      target.setClickable(false);
      target.setEnabled(true);
    }
    int original = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? target.getFocusable() : View.NOT_FOCUSABLE;
    Runnable restore = () -> {
      if (target.getId() != tag) return;
      if (disabledTarget) {
        if (!Boolean.TRUE.equals(target.getTag(com.facebook.react.R.id.accessibility_state_disabled))) {
          // A re-enabled stock chip resumes its original non-Tab-stop behavior on blur.
          // ReactViewManager marks an explicitly focusable View clickable.
          if (focusNonTabStop && !target.isClickable()) restoreFocusable(target, original);
          return;
        }
        target.setEnabled(false);
        target.setClickable(clickable);
      }
      restoreFocusable(target, original);
    };
    target.setFocusable(true);
    if (!requestMouseFocus(target)) {
      restore.run();
      return false;
    }
    var observer = target.getViewTreeObserver();
    ViewTreeObserver.OnGlobalFocusChangeListener listener = (previous, next) -> {
      if (next != target) releaseMenuTargetFocusability();
    };
    observer.addOnGlobalFocusChangeListener(listener);
    restoreMenuTargetFocusability = () -> {
      if (observer.isAlive()) observer.removeOnGlobalFocusChangeListener(listener);
      restore.run();
    };
    return true;
  }

  private static void restoreFocusable(View target, int focusable) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) target.setFocusable(focusable);
    else target.setFocusable(focusable == View.FOCUSABLE);
  }

  private void releaseMenuTargetFocusability() {
    Runnable restore = restoreMenuTargetFocusability;
    restoreMenuTargetFocusability = null;
    if (restore != null) restore.run();
  }

  private void cancelMenuFocus() {
    if (pendingMenuFocus != null) {
      removeCallbacks(pendingMenuFocus);
      pendingMenuFocus = null;
    }
  }

  void setViewContentInvalid(boolean invalid) {
    viewContentInvalid = invalid;
  }

  void setEditorContentInvalid(boolean invalid) {
    editorContentInvalid = invalid;
  }

  void setTextInputMode(String mode) {
    textInputMode = mode;
    if (!"readonly".equals(mode)) {
      pendingFocus = false;
    }
  }

  void setReadOnlyText(String text) {
    readOnlyText = text;
  }

  void setOtpComposition(boolean enabled) {
    observesOtpComposition = enabled;
  }

  void setOtpBatchBackspace(boolean enabled) {
    observesOtpBatchBackspace = enabled;
  }

  void setOtpPaste(boolean enabled) {
    receivesOtpPaste = enabled;
  }

  void setDeferReleaseFocus(boolean enabled) {
    defersReleaseFocus = enabled;
  }

  void setNumberFieldPaste(boolean enabled) {
    observesNumberFieldPaste = enabled;
  }

  boolean ownsClipboardInput(ReactEditText editor) {
    return input == editor && isAttachedToWindow() && reactContext.hasActiveReactInstance();
  }

  boolean emitOtpPaste(ReactEditText editor, String text) {
    if (!ownsClipboardInput(editor)) return false;
    WritableMap data = Arguments.createMap();
    data.putInt("focusedTag", editor.getId());
    data.putString("text", text);
    return emitOnView(this, RnbaseClipboardPaste.OTP_EVENT, data);
  }

  void focusReadOnlyInput() {
    if (readOnlyInput != null) {
      readOnlyInput.focus();
    } else if ("readonly".equals(textInputMode)) {
      pendingFocus = true;
    }
  }

  @Override
  protected void onAttachedToWindow() {
    super.onAttachedToWindow();
    if (popupReturnFocus != null) popupReturnFocus.attach();
    if (skipKeyboardTab) excludedFromTab.add(this);
    attachInput();
    updateComposingKeyCapture();
    attachUnfocusedEscape();
    toastKeyboard.attach();
    if (hoverEscapeId != 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      NoFocusHoverEscape.attach(this);
    }
    popoverFocus.attach();
    if (contextMenuFocus != null) contextMenuFocus.attach();
  }

  @Override
  protected void onDetachedFromWindow() {
    if (sliderAccessibility != null) sliderAccessibility.update(0, false);
    if (contextMenuFocus != null) contextMenuFocus.detach();
    if (popupReturnFocus != null) popupReturnFocus.detach();
    popoverFocus.cancelInitial();
    popoverFocus.detach();
    excludedFromTab.remove(this);
    toastKeyboard.detach();
    if (hoverEscapeId != 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      NoFocusHoverEscape.detach(this);
    }
    hoverEscapeDown = -1;
    detachUnfocusedEscape();
    dialogKeyboard.reset();
    menuKeyboard.reset();
    popoverKeyboard.reset();
    comboboxKeyboard.reset();
    navigationMenuKeyboard.reset();
    stopLookingForInput();
    detachInput();
    releaseAccessibilityTraversal();
    pendingFocus = false;
    cancelMenuFocus();
    cancelPopupFocus();
    composingEscapes.clear();
    if (composingKeyCapture != null) {
      composingKeyCapture.detach();
      composingKeyCapture = null;
    }
    pressed.clear();
    super.onDetachedFromWindow();
  }

  void setHoverEscapeId(int id) {
    if (hoverEscapeId == id) return;
    if (isAttachedToWindow() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      if (hoverEscapeId == 0) NoFocusHoverEscape.attach(this);
      if (id == 0) NoFocusHoverEscape.detach(this);
    }
    hoverEscapeId = id;
    hoverEscapeDown = -1;
  }

  void setUnfocusedEscapeId(int id) {
    if (unfocusedEscapeId == id) return;
    unfocusedEscapeId = id;
    unfocusedEscapeDown = -1;
    if (id == 0) detachUnfocusedEscape();
    else attachUnfocusedEscape();
  }

  @Override
  public void onWindowFocusChanged(boolean focused) {
    super.onWindowFocusChanged(focused);
    if (!focused) {
      unfocusedEscapeDown = -1;
      cancelPopupFocus();
    }
  }

  private void attachUnfocusedEscape() {
    if (unfocusedEscapeCapture != null || unfocusedEscapeId == 0 || !isAttachedToWindow()) return;
    unfocusedEscapeCapture = RnbaseViewKeyCapture.attachUnfocusedEscape(this, reactContext.getCurrentActivity());
  }

  private void detachUnfocusedEscape() {
    unfocusedEscapeDown = -1;
    if (unfocusedEscapeCapture == null) return;
    unfocusedEscapeCapture.detachUnfocusedEscape(this);
    unfocusedEscapeCapture = null;
  }

  void observeUnfocusedEscape(KeyEvent event, boolean unhandled) {
    boolean eligible = unhandled && unfocusedEscapeId != 0 && hasWindowFocus()
        && event.isFromSource(InputDevice.SOURCE_KEYBOARD) && event.hasNoModifiers()
        && (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) == 0 && !event.isCanceled();
    if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
      unfocusedEscapeDown = eligible ? event.getDownTime() : -1;
      unfocusedEscapeDevice = event.getDeviceId();
    } else if (event.getAction() == KeyEvent.ACTION_UP && unfocusedEscapeDevice == event.getDeviceId()
        && unfocusedEscapeDown == event.getDownTime()) {
      unfocusedEscapeDown = -1;
      if (!eligible) return;
      WritableMap data = viewKeyPayload(event, this, "Escape");
      data.putInt("rnbaseWindowEscape", unfocusedEscapeId);
      emitOnView(this, "topKeyDown", data);
    }
  }

  private boolean handleHoverEscape(KeyEvent event, View focused) {
    if (hoverEscapeId == 0 || !hasWindowFocus() || event.getKeyCode() != KeyEvent.KEYCODE_ESCAPE
        || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0
        || focused instanceof EditText
        || (focused != null && ReactNativeFeatureFlags.enableKeyEvents())) return false;
    boolean tracked = hoverEscapeDevice == event.getDeviceId()
        && hoverEscapeDown == event.getDownTime();
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      hoverEscapeDown = -1;
      if (event.isCanceled()) return true;
      View target = focused == null ? this : focused;
      // Start at the actual target so public handlers can veto on the React event path.
      WritableMap data = viewKeyPayload(event, target, "Escape");
      data.putInt("rnbaseHoverEscape", hoverEscapeId);
      return emitOnView(target, "topKeyDown", data);
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled() || !event.hasNoModifiers()
        || (event.getRepeatCount() != 0 && !tracked)) return false;
    hoverEscapeDevice = event.getDeviceId();
    hoverEscapeDown = event.getDownTime();
    return true;
  }

  @android.annotation.TargetApi(Build.VERSION_CODES.P)
  private static final class NoFocusHoverEscape {
    private static final View.OnUnhandledKeyEventListener listener = (view, event) ->
        view.getRootView().findFocus() == null
            && ((RnbaseHardwareKeyScope) view).handleHoverEscape(event, null);

    static void attach(RnbaseHardwareKeyScope host) {
      host.addOnUnhandledKeyEventListener(listener);
    }

    static void detach(RnbaseHardwareKeyScope host) {
      host.removeOnUnhandledKeyEventListener(listener);
    }
  }

  private final ViewTreeObserver.OnGlobalLayoutListener connectInput = this::connectInput;

  private final OnAttachStateChangeListener inputAttachment = new OnAttachStateChangeListener() {
    @Override public void onViewAttachedToWindow(View view) {}

    @Override public void onViewDetachedFromWindow(View view) {
      detachInput();
      post(() -> {
        if (isAttachedToWindow()) {
          attachInput();
        }
      });
    }
  };

  private void connectInput() {
    if (input != null || !isAttachedToWindow() || inputTag <= 0 || !tracksInput()) {
      return;
    }
    View view = getRootView().findViewById(inputTag);
    var registrations = popupTrigger ? popupTriggers : inputs;
    if (view == null || !view.isAttachedToWindow() || registeredInput(registrations, view) != null) {
      return;
    }
    if (sliderThumb && (view.getClass() != ReactViewGroup.class
        || AccessibilityRole.fromViewTag(view) != AccessibilityRole.ADJUSTABLE)) {
      return;
    }
    stopLookingForInput();
    // Android has one OnKeyListener slot. Register stock RN hosts, which leave it free.
    Class<?> host = menuTrigger || buttonActivation || sliderThumb || popupTrigger || navigationMenuTrigger
        ? ReactViewGroup.class : ReactEditText.class;
    if (view.getClass() == host) {
      input = view;
      registrations.put(view, new WeakReference<>(this));
      view.addOnAttachStateChangeListener(inputAttachment);
      if (installed.add(view)) {
        view.setOnKeyListener(inputKeys);
      }
      updateInputMode();
      updateKeyCapture();
    }
  }

  private boolean tracksInput() {
    if (popupTrigger) {
      // A containing popup can capture Escape before RN reaches the focused Dialog trigger.
      return dialogTriggerEscape || !ReactNativeFeatureFlags.enableKeyEvents();
    }
    return sliderThumb || menuTrigger || navigationMenuTrigger || textInputMode != null
        || comboboxActiveOption != null || comboboxChipStartKey != null || !bindings.isEmpty();
  }

  void setNavigationMenuTrigger(boolean enabled) {
    navigationMenuTrigger = enabled;
    attachInput();
  }

  void attachInput() {
    attachAccessibilityTraversal();
    if (sliderAccessibility != null) {
      sliderAccessibility.update(inputTag, sliderContentInvalid);
    }
    stopLookingForInput();
    if (input != null && input.getId() == inputTag && tracksInput()) {
      updateInputMode();
      updateKeyCapture();
      return;
    }
    detachInput();
    if (isAttachedToWindow() && inputTag > 0 && tracksInput()) {
      inputObserver = getViewTreeObserver();
      inputObserver.addOnGlobalLayoutListener(connectInput);
      connectInput();
    }
  }

  private void updateKeyCapture() {
    boolean capture = focusNonTabStop || navigationMenuTrigger || ((buttonActivation || choiceActivation || sliderThumb
        || comboboxChipStartKey != null || bindings.contains("EmptyEditor+Backspace")) && ReactNativeFeatureFlags.enableKeyEvents());
    if (capture && viewKeyCapture == null) {
      viewKeyCapture = RnbaseViewKeyCapture.attach(input, reactContext.getCurrentActivity());
    } else if (!capture && viewKeyCapture != null) {
      viewKeyCapture.detach();
      viewKeyCapture = null;
    }
  }

  private void updateComposingKeyCapture() {
    boolean capture = isAttachedToWindow() && ReactNativeFeatureFlags.enableKeyEvents()
        && (bindings.contains("Escape") || bindings.contains("ImeCandidate"));
    if (capture && composingKeyCapture == null) {
      composingKeyCapture = RnbaseViewKeyCapture.attach(this, reactContext.getCurrentActivity());
    } else if (!capture && composingKeyCapture != null) {
      composingKeyCapture.detach();
      composingKeyCapture = null;
    }
  }

  private void updateInputMode() {
    updateComboboxOption(comboboxActiveOption);
    boolean wantsReadOnly = "readonly".equals(textInputMode) && readOnlyText != null;
    // The read-only guard also owns an accessibility delegate during its lifetime.
    if (wantsReadOnly != (readOnlyInput != null)) releaseFieldValidity();
    if (wantsReadOnly) {
      if (readOnlyInput == null) {
        readOnlyInput = new RnbaseReadOnlyInput((ReactEditText) input);
      }
      readOnlyInput.setValue(readOnlyText);
      if (pendingFocus) {
        pendingFocus = false;
        readOnlyInput.focus();
      }
    } else if (readOnlyInput != null) {
      readOnlyInput.release(textInputMode);
      readOnlyInput = null;
    }
    if (Build.VERSION.SDK_INT >= 29) {
      boolean invalid = input instanceof ReactEditText ? editorContentInvalid : viewContentInvalid;
      if (fieldValidity != null && (!invalid || !fieldValidity.isInstalled())) releaseFieldValidity();
      if (invalid && fieldValidity == null) fieldValidity = new RnbaseFieldValidity(input);
    }
    if (observesOtpComposition && "editable".equals(textInputMode)
        && input instanceof ReactEditText) {
      if (otpComposition == null) {
        int tag = input.getId();
        otpComposition = new RnbaseOtpComposition((ReactEditText) input, (phase, text) -> {
          WritableMap data = Arguments.createMap();
          data.putInt("focusedTag", tag);
          data.putString("phase", phase);
          data.putString("text", text);
          emitOnView(this, RnbaseOtpComposition.EVENT, data);
        });
      }
      otpComposition.setBatchBackspace(this, observesOtpBatchBackspace);
    } else {
      releaseOtpComposition();
    }
    if (defersReleaseFocus && "editable".equals(textInputMode) && input instanceof ReactEditText) {
      if (releaseFocusGuard == null) releaseFocusGuard = new RnbaseReleaseFocusGuard(input);
    } else {
      releaseFocusGuard();
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && (receivesOtpPaste || observesNumberFieldPaste)
        && "editable".equals(textInputMode) && input instanceof ReactEditText editor) {
      boolean numberField = observesNumberFieldPaste && !receivesOtpPaste;
      if (clipboardPaste != null && clipboardPaste.isNumberField() != numberField) {
        releaseClipboardPaste();
      }
      if (clipboardPaste == null) clipboardPaste = RnbaseClipboardPaste.attach(editor, this, numberField);
    } else {
      releaseClipboardPaste();
    }
  }

  private void releaseFocusGuard() {
    if (releaseFocusGuard != null) {
      releaseFocusGuard.release();
      releaseFocusGuard = null;
    }
  }

  private void releaseOtpComposition() {
    if (otpComposition != null) {
      otpComposition.release();
      otpComposition = null;
    }
  }

  private void releaseClipboardPaste() {
    if (clipboardPaste != null) {
      clipboardPaste.release();
      clipboardPaste = null;
    }
  }

  private void stopLookingForInput() {
    if (inputObserver != null && inputObserver.isAlive()) {
      inputObserver.removeOnGlobalLayoutListener(connectInput);
    }
    inputObserver = null;
  }

  private void releaseFieldValidity() {
    if (fieldValidity == null) return;
    fieldValidity.release();
    fieldValidity = null;
  }

  private void attachAccessibilityTraversal() {
    stopObservingTraversal();
    if (!isAttachedToWindow() || inputTag <= 0
        || (accessibilityTraversalBeforeTag <= 0 && accessibilityTraversalAfterTag <= 0)) {
      if (accessibilityTraversalBeforeTag <= 0 && accessibilityTraversalAfterTag <= 0) {
        releaseAccessibilityTraversal();
      }
      return;
    }
    if (!applyAccessibilityTraversalNow()) {
      traversalObserver = getViewTreeObserver();
      traversalObserver.addOnGlobalLayoutListener(applyTraversal);
    }
  }

  private void applyAccessibilityTraversal() {
    if (applyAccessibilityTraversalNow()) stopObservingTraversal();
  }

  private boolean applyAccessibilityTraversalNow() {
    if (!isAttachedToWindow() || inputTag <= 0) return false;
    View root = getRootView();
    View target = root.findViewById(inputTag);
    if (target == null) return false;
    if (accessibilityTraversalBeforeTag > 0 && root.findViewById(accessibilityTraversalBeforeTag) == null) {
      return false;
    }
    if (accessibilityTraversalAfterTag > 0 && root.findViewById(accessibilityTraversalAfterTag) == null) {
      return false;
    }
    if (traversalTarget != null && traversalTarget != target) {
      traversalTarget.setAccessibilityTraversalBefore(View.NO_ID);
      traversalTarget.setAccessibilityTraversalAfter(View.NO_ID);
    }
    traversalTarget = target;
    target.setAccessibilityTraversalBefore(
        accessibilityTraversalBeforeTag > 0 ? accessibilityTraversalBeforeTag : View.NO_ID);
    target.setAccessibilityTraversalAfter(
        accessibilityTraversalAfterTag > 0 ? accessibilityTraversalAfterTag : View.NO_ID);
    return true;
  }

  private void stopObservingTraversal() {
    if (traversalObserver != null && traversalObserver.isAlive()) {
      traversalObserver.removeOnGlobalLayoutListener(applyTraversal);
    }
    traversalObserver = null;
  }

  private void releaseAccessibilityTraversal() {
    stopObservingTraversal();
    if (traversalTarget != null) {
      traversalTarget.setAccessibilityTraversalBefore(View.NO_ID);
      traversalTarget.setAccessibilityTraversalAfter(View.NO_ID);
      traversalTarget = null;
    }
  }

  private void detachInput() {
    releaseFieldValidity();
    composingCandidateKeys.clear();
    releaseMenuTargetFocusability();
    updateComboboxOption(null);
    if (viewKeyCapture != null) {
      viewKeyCapture.detach();
      viewKeyCapture = null;
    }
    if (sliderThumb || choiceActivation || buttonActivation || popupTrigger) {
      pressed.clear();
    }
    releaseOtpComposition();
    releaseClipboardPaste();
    releaseFocusGuard();
    if (readOnlyInput != null) {
      readOnlyInput.release(null);
      readOnlyInput = null;
    }
    if (registeredInput(popupTriggers, input) == this) {
      popupTriggers.remove(input);
      input.removeOnAttachStateChangeListener(inputAttachment);
    } else if (registeredInput(input) == this) {
      inputs.remove(input);
      input.removeOnAttachStateChangeListener(inputAttachment);
      // The shared listener has no owner now and delegates every key. Android has
      // no public getter to tell whether application code replaced it, so do not clear it.
    }
    input = null;
  }

  private void updateComboboxOption(String label) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || !(input instanceof ReactEditText)) return;
    CharSequence description = input.getStateDescription();
    if (label != null) {
      if (appliedComboboxOption == null || !TextUtils.equals(description, appliedComboboxOption)) {
        previousInputStateDescription = description;
      }
      // Android exposes this on the editor node without replacing its name or editable text.
      input.setStateDescription(label);
    } else if (appliedComboboxOption != null) {
      if (TextUtils.equals(description, appliedComboboxOption)) {
        input.setStateDescription(previousInputStateDescription);
      }
      previousInputStateDescription = null;
    }
    appliedComboboxOption = label;
  }

  private static RnbaseHardwareKeyScope registeredInput(View view) {
    return registeredInput(inputs, view);
  }

  private static RnbaseHardwareKeyScope registeredInput(
      Map<View, WeakReference<RnbaseHardwareKeyScope>> registrations, View view) {
    WeakReference<RnbaseHardwareKeyScope> ref = registrations.get(view);
    return ref == null ? null : ref.get();
  }

  private static boolean dispatchPopupTriggerEscape(KeyEvent event, View focused) {
    if (event.getKeyCode() != KeyEvent.KEYCODE_ESCAPE
        || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return false;
    RnbaseHardwareKeyScope trigger = registeredInput(popupTriggers, focused);
    if (trigger == null || !focused.isFocused() || !focused.hasWindowFocus()) return false;
    return trigger.dispatchViewEscape(event, focused, trigger.pressed);
  }

  private boolean dispatchViewEscape(KeyEvent event, View focused, Map<Long, Long> presses) {
    long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
    boolean tracked = Long.valueOf(event.getDownTime()).equals(presses.get(id));
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      presses.remove(id);
      // Match popup-scope Escape timing and use the focused View's React event path.
      // User handlers can cancel or stop the event before dismissal.
      return event.isCanceled() || emitStockKeyPhase(
          KeyEvent.changeAction(event, KeyEvent.ACTION_DOWN), focused);
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled() || !event.hasNoModifiers()
        || (event.getRepeatCount() != 0 && !tracked)) return false;
    presses.put(id, event.getDownTime());
    return true;
  }

  private boolean handlePopupDescendantEscape(KeyEvent event, View focused) {
    if (popupEscapeRoots.isEmpty() || focused instanceof EditText || !focused.hasWindowFocus()
        || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return false;
    if (event.getAction() == KeyEvent.ACTION_UP && focused.getId() != popupEscapeTarget) return false;
    for (View node = focused; node != this && node != null;
        node = node.getParent() instanceof View parent ? parent : null) {
      if (!popupEscapeRoots.contains(node.getId())) continue;
      if (!dispatchViewEscape(event, focused, popupEscapePresses)) return false;
      popupEscapeTarget = event.getAction() == KeyEvent.ACTION_DOWN ? focused.getId() : View.NO_ID;
      return true;
    }
    return false;
  }

  private boolean insideEscapingList(View focused) {
    if (focused instanceof EditText) return false;
    for (View node = focused; node != this && node != null;
        node = node.getParent() instanceof View parent ? parent : null) {
      if (popupEscapeRoots.contains(node.getId()) && popupArrowRoots.contains(node.getId())) {
        return true;
      }
    }
    return false;
  }

  static boolean captureRegisteredKey(KeyEvent event, View focused) {
    if (focused == null || !focused.hasWindowFocus()) return false;
    RnbaseHardwareKeyScope owner = registeredInput(focused);
    String key = keyName(event);
    if (owner != null && owner.isComposingCandidatePress(event, focused, key)) {
      return owner.dispatchComposingCandidate(event, focused, key);
    }
    if (event.getKeyCode() == KeyEvent.KEYCODE_ESCAPE && focused instanceof EditText editor
        && ReactNativeFeatureFlags.enableKeyEvents()) {
      // The IME has already had pre-IME dispatch. Stop a forwarded composing press
      // here, before ReactRootView publishes a key without the composing flag.
      long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
      if (owner != null && owner.isComposingEscapePress(event, editor, id)) return true;
      for (ViewParent parent = focused.getParent(); parent instanceof View; parent = parent.getParent()) {
        if (parent instanceof RnbaseHardwareKeyScope scope
            && scope.isComposingEscapePress(event, editor, id)) return true;
      }
    }
    if (owner == null) return false;
    if (owner.focusNonTabStop || owner.navigationMenuTrigger) {
      return owner.handleTargetNavigation(event, focused, key, true);
    }
    if (owner.handleComboboxChipStart(event, focused, key)) return true;
    // A generic root would otherwise publish the same Backspace before the linked editor handler.
    if (event.getAction() == KeyEvent.ACTION_DOWN && "Backspace".equals(key)
        && owner.bindings.contains("EmptyEditor+Backspace")) return owner.handle(event, focused, false);
    if (owner.sliderThumb) {
      // Capture adjustment keys before RN emits an unidentified key or Android
      // moves focus. Let Enter, Tab and other unhandled keys reach the stock View.
      return event.isFromSource(InputDevice.SOURCE_KEYBOARD)
          && (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) == 0
          && owner.handle(event, focused, false);
    }
    // With an ancestor scope, pre-IME dispatch can handle the choice before the window callback.
    // Otherwise publish the linked phase here, before the root can publish a stock copy.
    if (owner.choiceActivation && focused.isFocused() && isChoiceKey(key)) {
      return owner.handleChoiceKey(event, focused, key);
    }
    // The stock Button down/up are sufficient. Only repeats need their metadata restored.
    return owner.isButtonKey(key) && owner.bindings.contains(key)
        && event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() != 0 && !event.isCanceled()
        && event.isFromSource(InputDevice.SOURCE_KEYBOARD) && (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) == 0
        && owner.emitButtonKey(event, focused, key);
  }

  @Override
  public boolean dispatchKeyEventPreIme(KeyEvent event) {
    return dispatchCompositeKey(event) || comboboxKeyboard.consumeContinuation(event)
        || popoverKeyboard.consumeContinuation(event) || dispatchToScope(event, true)
        || super.dispatchKeyEventPreIme(event);
  }

  private boolean dispatchCompositeKey(KeyEvent event) {
    int code = event.getKeyCode();
    boolean editorArrow = compositeEditorDirection != null &&
        (code == KeyEvent.KEYCODE_DPAD_LEFT || code == KeyEvent.KEYCODE_DPAD_RIGHT);
    if ((compositeTabOnly && !editorArrow) || compositeEndpointTags.isEmpty() || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) {
      return false;
    }
    View focused = findFocus();
    if (!isCompositeTarget(focused)) return false;
    boolean arrow = switch (code) {
      case KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT ->
          editorArrow || compositeCaptureAllArrows || "horizontal".equals(compositeTabOrientation);
      case KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN ->
          compositeCaptureAllArrows || "vertical".equals(compositeTabOrientation);
      default -> false;
    };
    boolean endpoint = code == KeyEvent.KEYCODE_MOVE_HOME || code == KeyEvent.KEYCODE_MOVE_END;
    if (!arrow && !endpoint) {
      if (managesTabs() && KeyEvent.isModifierKey(code) && !ReactNativeFeatureFlags.enableKeyEvents()) {
        emitStockKeyPhase(event, focused);
      }
      return false;
    }

    // RN's generic capture can be disabled and cannot prevent Android's directional
    // search. An opted-in composite also owns arrows JS intentionally ignores.
    // Home/End arrive as Unidentified on RN 0.88.
    String key = keyName(event);
    long id = ((long) event.getDeviceId() << 32) | code;
    boolean tracked = Long.valueOf(event.getDownTime()).equals(pressed.get(id));
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      pressed.remove(id);
      return event.isCanceled() || emitViewKey(event, focused, key, "topKeyUp");
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || (endpoint && !event.hasNoModifiers())
        || event.isCanceled()
        || (event.getRepeatCount() > 0 && !tracked)) {
      return false;
    }
    if (editorArrow) {
      if (!event.hasNoModifiers()) return false;
      if (focused instanceof ReactEditText editor) {
        RnbaseHardwareKeyScope owner = registeredInput(editor);
        if (owner != null && (owner.bindings.contains(key) || key.equals(owner.comboboxChipStartKey))) return false;
        boolean backward = code == ("rtl".equals(compositeEditorDirection)
            ? KeyEvent.KEYCODE_DPAD_RIGHT : KeyEvent.KEYCODE_DPAD_LEFT);
        if (!atEditorBoundary(editor, backward)) return false;
      }
    }
    WritableMap data = viewKeyPayload(event, focused, key);
    if (managesTabs()) data.putBoolean("rnbaseCompositeKey", true);
    if (!emitOnView(focused, "topKeyDown", data)) return false;
    pressed.put(id, event.getDownTime());
    return true;
  }

  private boolean isCompositeTarget(View view) {
    return view != null && view != this && (!(view instanceof EditText) || compositeEditorDirection != null) && view.isFocused()
        && view.hasWindowFocus() && view.isEnabled() && view.isShown()
        && compositeEndpointTags.contains(view.getId());
  }

  private boolean emitStockKeyPhase(KeyEvent event, View focused) {
    EventDispatcher dispatcher = UIManagerHelper.getEventDispatcherForReactTag(reactContext, focused.getId());
    if (dispatcher == null || event.isCanceled()) return false;
    int surfaceId = UIManagerHelper.getSurfaceId(focused);
    if (event.getAction() == KeyEvent.ACTION_DOWN) {
      dispatcher.dispatchEvent(new KeyDownEvent(surfaceId, focused.getId(), event));
    } else if (event.getAction() == KeyEvent.ACTION_UP) {
      dispatcher.dispatchEvent(new KeyUpEvent(surfaceId, focused.getId(), event));
    } else {
      return false;
    }
    return true;
  }

  @Override
  public boolean dispatchKeyEvent(KeyEvent event) {
    return comboboxKeyboard.consumeContinuation(event) || navigationMenuKeyboard.consumeContinuation(event)
        || popoverKeyboard.consumeContinuation(event) || dispatchToScope(event, false)
        || dialogKeyboard.consumeContinuation(event) || super.dispatchKeyEvent(event)
        || dialogKeyboard.handleTab(event) || handlePortalTab(event)
        || preventPortalArrowIntoToolbar(event) || keepArrowInPopupList(event);
  }

  // Runs after the content has had the key, so only Android's own focus search is bounded.
  private boolean keepArrowInPopupList(KeyEvent event) {
    if (popupArrowRoots.isEmpty() || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || !event.hasNoModifiers()) return false;
    int direction = switch (event.getKeyCode()) {
      case KeyEvent.KEYCODE_DPAD_LEFT -> FOCUS_LEFT;
      case KeyEvent.KEYCODE_DPAD_RIGHT -> FOCUS_RIGHT;
      case KeyEvent.KEYCODE_DPAD_UP -> FOCUS_UP;
      case KeyEvent.KEYCODE_DPAD_DOWN -> FOCUS_DOWN;
      default -> 0;
    };
    View focused = direction == 0 ? null : findFocus();
    if (focused == null || focused instanceof EditText || !focused.hasWindowFocus()) return false;
    View list = focused;
    while (list != null && !popupArrowRoots.contains(list.getId())) {
      list = list.getParent() instanceof View parent ? parent : null;
    }
    if (list == null) return false;
    for (View next = focused.focusSearch(direction); next != null;
        next = next.getParent() instanceof View parent ? parent : null) {
      if (next == list) return false;
    }
    return true;
  }

  private boolean preventPortalArrowIntoToolbar(KeyEvent event) {
    int triggerTag = popoverTriggerTag != 0 ? popoverTriggerTag : dialogKeyboard.toolbarTrigger();
    if (triggerTag == 0 || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || !event.hasNoModifiers() || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return false;
    int direction = switch (event.getKeyCode()) {
      case KeyEvent.KEYCODE_DPAD_LEFT -> FOCUS_LEFT;
      case KeyEvent.KEYCODE_DPAD_RIGHT -> FOCUS_RIGHT;
      case KeyEvent.KEYCODE_DPAD_UP -> FOCUS_UP;
      case KeyEvent.KEYCODE_DPAD_DOWN -> FOCUS_DOWN;
      default -> 0;
    };
    if (direction == 0) return false;
    View focused = findFocus();
    if (focused == null || !focused.hasWindowFocus()) return false;
    View trigger = getRootView().findViewById(triggerTag);
    View toolbar = RnbaseToolbarFocusManager.toolbarAncestor(trigger);
    if (toolbar == null) return false;
    View candidate = focused.focusSearch(direction);
    // Let content handle the key first. Suppress only the Window's fallback into the Toolbar
    // that opened this portal.
    if (candidate == null || candidate == this
        || toolbar != RnbaseToolbarFocusManager.toolbarAncestor(candidate)) return false;
    for (ViewParent parent = candidate.getParent(); parent != null; parent = parent.getParent()) {
      if (parent == this) return false;
    }
    return true;
  }

  private static boolean isTriggerPopup(View trigger, View candidate) {
    for (View view = candidate; view != null;
        view = view.getParent() instanceof View ? (View) view.getParent() : null) {
      if (view instanceof RnbaseHardwareKeyScope) {
        RnbaseHardwareKeyScope scope = (RnbaseHardwareKeyScope) view;
        if (scope.menuKeyboard.hasAnchor(trigger.getId())
            || scope.popoverKeyboard.isInPopup(trigger.getId(), candidate)) return true;
      }
    }
    return false;
  }

  private boolean isChildPopup(View candidate) {
    if (candidate == null) return false;
    for (View view = candidate; view != null;
        view = view.getParent() instanceof View ? (View) view.getParent() : null) {
      if (view instanceof RnbaseHardwareKeyScope) {
        RnbaseHardwareKeyScope popupScope = (RnbaseHardwareKeyScope) view;
        if (popupScope == this) return false;
        int menuAnchor = popupScope.menuKeyboard.anchorTag();
        if (menuAnchor > 0 && dialogKeyboard.containsView(findViewById(menuAnchor))) return true;
        if (popupScope.popoverKeyboard.hasPopupForTriggerIn(candidate,
            triggerTag -> dialogKeyboard.containsView(findViewById(triggerTag)))) return true;
      }
    }
    return false;
  }

  private boolean handlePortalTab(KeyEvent event) {
    if (event.getKeyCode() != KeyEvent.KEYCODE_TAB) return false;
    View focused = findFocus();
    if (focused == null || focused == this) return false;
    for (ViewParent parent = focused.getParent(); parent instanceof View; parent = parent.getParent()) {
      if (parent instanceof RnbaseHardwareKeyScope) {
        RnbaseHardwareKeyScope scope = (RnbaseHardwareKeyScope) parent;
        if (scope.dialogKeyboard.isBoundary() || scope.menuKeyboard.isBoundary()) return false;
      }
      if (parent == this) break;
    }
    if (comboboxKeyboard.handleTab(event, this, focused)) return true;
    if (navigationMenuKeyboard.handleTab(event, this, focused)) return true;
    if (popoverKeyboard.handleContentTab(event, this, focused, comboboxKeyboard)) return true;
    return popoverKeyboard.handleTab(event, focused, (key, source, id, legacy, destination) -> {
      WritableMap data = keyboardPayload(key, source, "Tab");
      data.putInt(legacy ? "popoverTabBinding" : "popupTabBinding", id);
      if (destination > 0) data.putInt("menuTabTarget", destination);
      return emitOnView(this, KEY_EVENT, data);
    });
  }

  private boolean dispatchToScope(KeyEvent event, boolean preIme) {
    View focused = findFocus();
    if (focused == null || focused == this) {
      return false;
    }
    // Start at the actual focused view so an inner popup or input can own its keys.
    if (dispatchPopupTriggerEscape(event, focused)) return true;
    RnbaseHardwareKeyScope owner = registeredInput(focused);
    if (owner != null && owner.isComposingCandidatePress(event, focused, keyName(event))) {
      // Leave pre-IME dispatch available to the editor, including inside a parent popup.
      // Only handle candidate keys that reach the application after the IME.
      return !preIme && owner.dispatchComposingCandidate(event, focused, keyName(event));
    }
    if (owner != null && owner.handle(event, focused, preIme)) {
      return true;
    }
    boolean typeaheadKey = keyName(event) == null && event.getKeyCode() != KeyEvent.KEYCODE_F6
        && event.getKeyCode() != KeyEvent.KEYCODE_TAB;
    // Generic RN capture already delivers printable keys. The fallback only reads
    // hardware characters that the filter trigger would accept.
    if (typeaheadKey && (preIme || ReactNativeFeatureFlags.enableKeyEvents()
        || focused instanceof EditText
        || (event.getAction() != KeyEvent.ACTION_UP && RnbaseFilterKeyboard.key(event) == null))) {
      return false;
    }
    boolean stockEscape = event.getKeyCode() == KeyEvent.KEYCODE_ESCAPE
        && !ReactNativeFeatureFlags.enableKeyEvents();
    for (ViewParent parent = focused.getParent(); parent instanceof View; parent = parent.getParent()) {
      if (parent instanceof RnbaseHardwareKeyScope) {
        RnbaseHardwareKeyScope scope = (RnbaseHardwareKeyScope) parent;
        if (event.getKeyCode() == KeyEvent.KEYCODE_TAB) {
          // A Dialog owns its own controls even under another menu's native wrapper.
          if (scope.dialogKeyboard.isBoundary()) return false;
          if (scope.retainedExitTabAnchor > 0) {
            return scope.menuKeyboard.handleRetainedExitTab(event, scope.retainedExitTabAnchor, focused);
          }
          if (scope.menuKeyboard.isBoundary()) {
            Set<String> keys = scope.menuBindings.get(focused.getId());
            boolean menuItem = !(focused instanceof EditText) && keys != null && keys.contains("Tab");
            if (scope.menuKeyboard.isContextMenu()) {
              return scope.menuKeyboard.handleContextMenuTab(event, focused, menuItem, scope::emitContextMenuTab);
            }
            return scope.menuKeyboard.handleTab(event, focused, menuItem, scope::emitMenuTab);
          }
        }
        // A registered popup lies inside this scope, so it hears Escape before the scope's binding.
        if (stockEscape && scope.handlePopupDescendantEscape(event, focused)) return true;
        // With View key events an inline list hears Escape itself, so no outer binding may take it.
        if (!stockEscape && event.getKeyCode() == KeyEvent.KEYCODE_ESCAPE
            && scope.insideEscapingList(focused)) {
          return false;
        }
        if (typeaheadKey ? scope.handleTypeaheadKey(event, focused)
            : scope.handle(event, focused, preIme) || scope.toastKeyboard.handle(event, focused)) {
          return true;
        }
      }
      // Use the mounted ancestry, so a control rendered into a portal keeps Escape.
      // Inner keyboard scopes get the first chance to handle the press.
      if (stockEscape) {
        RnbaseHardwareKeyScope toast = registeredInput((View) parent);
        if (toast != null && toast.bindings.contains("ToastDescendantEscape")
            && toast.handle(event, focused, preIme, true)) {
          return true;
        }
      }
      if (parent == this) {
        return handleHoverEscape(event, focused);
      }
    }
    return false;
  }

  private boolean handleTypeaheadKey(KeyEvent event, View focused) {
    if (!focused.hasWindowFocus()) return false;
    Set<String> keys = menuBindings.get(focused.getId());
    boolean registered = (focused == input && menuTrigger && bindings.contains("Typeahead"))
        || (keys != null && keys.contains("Typeahead"));
    // A focused option bubbles printable keys to its filter list, just as it does
    // when React Native publishes hardware keys itself.
    return handleStockKeyPhase(event, focused, registered || insideFilterList(focused));
  }

  private boolean isMenuContentArrow(View focused, String key) {
    if (menuBindings.isEmpty() || !(focused instanceof ReactViewGroup)
        || menuBindings.containsKey(focused.getId())) return false;
    String binding = switch (key) {
      case "ArrowDown", "ArrowUp" -> "MenuContentVertical";
      case "ArrowLeft", "ArrowRight" -> "MenuContentHorizontal";
      default -> null;
    };
    if (binding == null) return false;
    for (ViewParent parent = focused.getParent(); parent instanceof View view; parent = view.getParent()) {
      if (view instanceof RnbaseHardwareKeyScope) break;
      Set<String> keys = menuBindings.get(view.getId());
      if (keys != null) return keys.contains(binding);
    }
    return false;
  }

  private boolean insideFilterList(View focused) {
    if (filterListTag == View.NO_ID) return false;
    for (View node = focused; node != this; ) {
      if (node.getId() == filterListTag) return true;
      if (!(node.getParent() instanceof View parent) || parent instanceof RnbaseHardwareKeyScope) break;
      node = parent;
    }
    return false;
  }

  private boolean handleStockKeyPhase(KeyEvent event, View focused, boolean registered) {
    long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
    boolean tracked = Long.valueOf(event.getDownTime()).equals(pressed.get(id));
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      pressed.remove(id);
      return registered && (event.isCanceled() || emitStockKeyPhase(event, focused));
    }
    if (!registered || event.getAction() != KeyEvent.ACTION_DOWN
        || (event.getRepeatCount() > 0 && !tracked) || !emitStockKeyPhase(event, focused)) {
      return false;
    }
    // Use the same host events as RN capture so the public item and ancestor handlers
    // keep their normal propagation and cancellation rules.
    pressed.put(id, event.getDownTime());
    return true;
  }

  private boolean handle(KeyEvent event, View focused, boolean preIme) {
    return handle(event, focused, preIme, false);
  }

  private boolean handle(KeyEvent event, View focused, boolean preIme, boolean toastDescendantEscape) {
    if (!focused.isFocused() || !focused.hasWindowFocus()) {
      return false;
    }
    if (focused == input && focused instanceof EditText editor
        && event.isFromSource(InputDevice.SOURCE_KEYBOARD) && (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) == 0) {
      boolean backwardTab = event.getKeyCode() == KeyEvent.KEYCODE_TAB && bindings.contains("Shift+Tab")
          && event.hasModifiers(KeyEvent.META_SHIFT_ON);
      boolean itemEnter = (event.getKeyCode() == KeyEvent.KEYCODE_ENTER || event.getKeyCode() == KeyEvent.KEYCODE_NUMPAD_ENTER)
          && bindings.contains("MenuInput+Enter") && !RnbaseOtpComposition.hasMark(editor.getText());
      if (backwardTab || itemEnter) {
        // The editor's key handler can cancel either action. Consume hardware Enter after
        // delivery so Android does not also submit the editor and activate the item twice.
        return !preIme && (ReactNativeFeatureFlags.enableKeyEvents() || handleStockKeyPhase(event, focused, true));
      }
    }
    if (filterTrigger && focused == input && menuTrigger) {
      String key = RnbaseFilterKeyboard.key(event);
      if (key != null) {
        if (preIme) return false;
        // With generic RN key events the root already dispatched this down to the trigger.
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
          return ReactNativeFeatureFlags.enableKeyEvents() || emit(event, focused, key);
        }
        return false;
      }
    }
    String key = sliderThumb ? sliderKeyName(event) : keyName(event);
    if (key == null) {
      // Closed Combobox triggers are registered siblings, rather than menu descendants.
      // Publish stock key phases only when ReactRootView does not already deliver them.
      return !preIme && focused == input && menuTrigger && bindings.contains("Typeahead")
          && !ReactNativeFeatureFlags.enableKeyEvents()
          && (event.getAction() == KeyEvent.ACTION_UP || RnbaseFilterKeyboard.key(event) != null)
          && handleTypeaheadKey(event, focused);
    }
    // Deliver from the custom control so its handler can veto entry into the Menu.
    // The generic root already emits this key before ordinary View dispatch.
    if (event.hasNoModifiers() && isMenuContentArrow(focused, key)) {
      return !preIme && handleTargetNavigation(event, focused, key, !ReactNativeFeatureFlags.enableKeyEvents(), true);
    }
    // A focused filter list owns its virtual cursor. Deliver to its actual host
    // before ScrollView moves Android input focus to a child.
    if (filterListTag != View.NO_ID && focused.getId() == filterListTag && event.hasNoModifiers() &&
        ("ArrowDown".equals(key) || "ArrowUp".equals(key) || "Home".equals(key) ||
         "End".equals(key) || "Enter".equals(key) || " ".equals(key))) {
      return handleTargetNavigation(event, focused, key, true, true);
    }
    if (focusNonTabStop && focused == input) return handleTargetNavigation(event, focused, key, true);
    if (navigationMenuTrigger && focused == input) {
      // Without a Window callback, the generic root already published the host event.
      boolean dispatch = !ReactNativeFeatureFlags.enableKeyEvents() || !RnbaseViewKeyCapture.hasReactRoot(focused);
      return !preIme && handleTargetNavigation(event, focused, key, dispatch);
    }
    if (!preIme && handleComboboxChipStart(event, focused, key)) return true;
    if (choiceActivation && focused == input && isChoiceKey(key)) {
      return handleChoiceKey(event, focused, key);
    }
    long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
    boolean tracked = Long.valueOf(event.getDownTime()).equals(pressed.get(id));
    if (sliderThumb) {
      return handleSliderKey(event, focused, key, id, tracked);
    }
    if (key.equals(" ") && !(focused instanceof EditText)) {
      Set<String> menuKeys = menuBindings.get(focused.getId());
      if (menuKeys != null && menuKeys.contains("MenuItem+Space")) {
        // Let RN capture the key before consuming it in normal dispatch. A stock View
        // otherwise clicks on release even when the Menu used Space for typeahead.
        return !preIme && handleMenuSpace(event, focused, id, tracked);
      }
    }
    boolean emptyEditorKey = (" ".equals(key) && (tracked || bindings.contains("EmptyEditor+Space")))
        || ("Backspace".equals(key) && (tracked || bindings.contains("EmptyEditor+Backspace")));
    if (emptyEditorKey && focused == input && focused instanceof EditText editor && !buttonActivation
        && !bindings.contains(key) && event.getAction() == KeyEvent.ACTION_DOWN) {
      // Removing the last chip or closing the list can clear the binding before key-up.
      if (tracked) return true;
      if (!event.hasNoModifiers() || event.isCanceled()
          || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
          || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0 || event.getRepeatCount() != 0
          || !editor.isEnabled() || editor.getKeyListener() == null || editor.length() != 0
          || BaseInputConnection.getComposingSpanStart(editor.getText()) >= 0) return false;
      if (!emit(event, editor, key)) return false;
      pressed.put(id, event.getDownTime());
      return true;
    }
    // These radios handle the stock root's key event when generic key delivery is enabled.
    // Let it reach the root after pre-IME, then consume the arrow without a second JS dispatch.
    boolean rootHandlesArrow = menuTrigger && input == focused && bindings.contains("Shift+" + key)
        && ReactNativeFeatureFlags.enableKeyEvents();
    if (rootHandlesArrow && preIme) return false;
    boolean escape = key.equals("Escape");
    if (escape && focused instanceof EditText editor && isComposingEscapePress(event, editor, id)) {
      // Give the IME first refusal and keep TextView from clearing focus on down.
      return !preIme;
    }
    if (focused == input && event.getAction() == KeyEvent.ACTION_DOWN
        && otpComposition != null && otpComposition.hasActiveMark()) {
      return false;
    }
    // Pre-IME scopes can consume a key before ReactRootView even sees it.
    boolean buttonKey = isButtonKey(key);
    boolean capturedByRoot = buttonKey && !preIme && ReactNativeFeatureFlags.enableKeyEvents()
        && RnbaseViewKeyCapture.hasReactRoot(focused);
    if (event.getAction() == KeyEvent.ACTION_UP) {
      if (!tracked) {
        return false;
      }
      pressed.remove(id);
      // Wait for Escape release so it cannot reach Android's modal-close handler
      // after React unmounts the inner owner in response to the same press.
      if (buttonKey && !event.isCanceled() && bindings.contains(key)) {
        if (!capturedByRoot) emitButtonKey(event, focused, key);
      } else if (escape && !event.isCanceled() && accepts(event, focused, key)) {
        if (toastDescendantEscape) {
          // Dispatch from the descendant so its own handler can veto before the Toast.
          WritableMap data = viewKeyPayload(event, focused, key);
          data.putBoolean("rnbaseToastEscape", true);
          emitOnView(focused, "topKeyDown", data);
        } else if (focused == input && bindings.contains("ComboboxEditorEscape")) {
          // Let the editor and its React ancestors share cancellation and propagation.
          WritableMap data = viewKeyPayload(event, focused, key);
          data.putBoolean("rnbaseComboboxEditorEscape", true);
          emitOnView(focused, "topKeyDown", data);
        } else {
          emit(event, focused, key);
        }
      }
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || (!tracked && !accepts(event, focused, key))) {
      return false;
    }
    if (!escape && !rootHandlesArrow && !capturedByRoot
        && !(buttonKey ? emitButtonKey(event, focused, key) : emit(event, focused, key))) {
      return false;
    }
    pressed.put(id, event.getDownTime());
    return true;
  }

  void commitFilterKey(int triggerTag, int editorTag, String key) {
    if (filterTrigger && menuTrigger && triggerTag == inputTag && input != null) {
      RnbaseFilterKeyboard.commit(input, editorTag, key);
    }
  }

  private boolean handleMenuSpace(KeyEvent event, View focused, long id, boolean tracked) {
    boolean genericKeys = ReactNativeFeatureFlags.enableKeyEvents();
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      pressed.remove(id);
      if (!genericKeys) emitStockKeyPhase(event, focused);
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()) return false;
    if (tracked) return true;
    if (event.getRepeatCount() != 0 || (!genericKeys && !emitStockKeyPhase(event, focused))) {
      return false;
    }
    pressed.put(id, event.getDownTime());
    return true;
  }

  private static boolean isChoiceKey(String key) {
    return "Enter".equals(key) || " ".equals(key);
  }

  private boolean handleComboboxChipStart(KeyEvent event, View focused, String key) {
    if (comboboxChipStartKey == null || !comboboxChipStartKey.equals(key)
        || focused != input || !(focused instanceof ReactEditText editor)
        || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return false;
    long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
    boolean tracked = Long.valueOf(event.getDownTime()).equals(pressed.get(id));
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      pressed.remove(id);
      if (!event.isCanceled()) emitViewKey(event, focused, key, "topKeyUp");
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()) return false;
    if (tracked) return true;
    // Read the live selection and IME mark before Android moves the caret or searches for focus.
    if (event.getRepeatCount() != 0 || !event.hasNoModifiers() || !editor.isEnabled()
        || editor.getKeyListener() == null || editor.getSelectionStart() != 0
        || editor.getSelectionEnd() != 0 || RnbaseOtpComposition.hasMark(editor.getText())) return false;
    WritableMap data = viewKeyPayload(event, focused, key);
    data.putBoolean("rnbaseComboboxChipStart", true);
    if (!emitOnView(focused, "topKeyDown", data)) return false;
    pressed.put(id, event.getDownTime());
    return true;
  }

  private boolean handleChoiceKey(KeyEvent event, View focused, String key) {
    long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
    boolean tracked = Long.valueOf(event.getDownTime()).equals(pressed.get(id));
    if (event.getAction() == KeyEvent.ACTION_UP) {
      if (!tracked) return false;
      pressed.remove(id);
      if (!event.isCanceled()) emitChoiceKey(event, focused, key, "topKeyUp");
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || (event.getRepeatCount() > 0 && !tracked)
        || !emitChoiceKey(event, focused, key, "topKeyDown")) return false;
    pressed.put(id, event.getDownTime());
    return true;
  }

  private boolean emitChoiceKey(KeyEvent event, View focused, String key, String name) {
    WritableMap data = viewKeyPayload(event, focused, key);
    data.putString("code", switch (event.getKeyCode()) {
      case KeyEvent.KEYCODE_SPACE -> "Space";
      case KeyEvent.KEYCODE_NUMPAD_ENTER -> "NumpadEnter";
      default -> "Enter";
    });
    data.putBoolean("rnbaseChoiceKey", true);
    return emitOnView(focused, name, data);
  }

  private boolean handleTargetNavigation(KeyEvent event, View focused, String key, boolean dispatch) {
    return handleTargetNavigation(event, focused, key, dispatch, key != null && bindings.contains(key));
  }

  private boolean handleTargetNavigation(KeyEvent event, View focused, String key, boolean dispatch, boolean registered) {
    if (!event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return false;
    // The focused chip's public handler owns the transfer. With generic keys enabled
    // the React root already forwards the original key and its modifiers to that handler.
    if (focusNonTabStop && bindings.contains("ChipEditorTransfer")
        && !ReactNativeFeatureFlags.enableKeyEvents() && focused.isEnabled() && focused.isShown()
        && ("Enter".equals(key) || " ".equals(key) || (key == null && RnbaseFilterKeyboard.key(event) != null))) {
      return handleStockKeyPhase(event, focused, true);
    }
    if (key == null) return false;
    long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
    boolean tracked = Long.valueOf(event.getDownTime()).equals(pressed.get(id));
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      pressed.remove(id);
      if (dispatch && !event.isCanceled()) emitViewKey(event, focused, key, "topKeyUp");
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || !registered || !focused.isFocused()
        || !focused.isEnabled() || !focused.isShown() || event.isCanceled()
        || (event.getRepeatCount() > 0 && !tracked)) return false;
    // Keep the actual host as the event target and stop Android's directional focus search.
    if (dispatch && !emitViewKey(event, focused, key, "topKeyDown")) return false;
    pressed.put(id, event.getDownTime());
    return true;
  }

  private void forwardHardwareKey(KeyEvent event, View focused, String key) {
    if (!focused.isFocused() || !focused.hasWindowFocus() || event.isCanceled()
        || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return;
    if (event.getAction() == KeyEvent.ACTION_DOWN) {
      emitViewKey(event, focused, key, "topKeyDown");
    } else if (event.getAction() == KeyEvent.ACTION_UP) {
      emitViewKey(event, focused, key, "topKeyUp");
    }
  }

  private boolean handleSliderKey(KeyEvent event, View focused, String key, long id, boolean tracked) {
    if (focused != input) {
      return false;
    }
    boolean eligible = focused.isEnabled() && focused.isFocusable() && focused.isShown()
        && AccessibilityRole.fromViewTag(focused) == AccessibilityRole.ADJUSTABLE;
    if (event.getAction() == KeyEvent.ACTION_UP && tracked) {
      pressed.remove(id);
      if (eligible && !event.isCanceled()) {
        emitViewKey(event, focused, key, "topKeyUp");
      }
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || !eligible) {
      return false;
    }
    if (tracked && !event.isCanceled()) {
      return true;
    }
    if (!(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) {
      return false;
    }
    if (event.isCanceled() || event.getRepeatCount() != 0) {
      // Generic delivery would publish an ordinary keydown to the new thumb
      // when focus changes during a hold. RN omits repeat and cancellation metadata.
      return ReactNativeFeatureFlags.enableKeyEvents();
    }
    if (!emitViewKey(event, focused, key, "topKeyDown")) return false;
    pressed.put(id, event.getDownTime());
    return true;
  }

  private boolean emitViewKey(KeyEvent event, View focused, String key, String name) {
    return emitOnView(focused, name, viewKeyPayload(event, focused, key));
  }

  private static WritableMap viewKeyPayload(KeyEvent event, View focused, String key) {
    WritableMap data = keyboardPayload(event, focused, key);
    data.putInt("target", focused.getId());
    data.putString("code", key);
    data.putDouble("timestamp", event.getEventTime());
    return data;
  }

  private boolean accepts(KeyEvent event, View focused, String key) {
    if (isButtonKey(key)) {
      return bindings.contains(key);
    }
    Set<String> menuKeys = focused instanceof EditText ? null : menuBindings.get(focused.getId());
    return (event.hasNoModifiers() && (bindings.contains(key) || (menuKeys != null && menuKeys.contains(key))))
        || (event.hasModifiers(KeyEvent.META_SHIFT_ON) && bindings.contains("Shift+" + key))
        || ((event.hasModifiers(KeyEvent.META_CTRL_ON) || event.hasModifiers(KeyEvent.META_META_ON))
            && bindings.contains("Mod+" + key));
  }

  private boolean isButtonKey(String key) {
    return buttonActivation && ("Enter".equals(key) || " ".equals(key));
  }

  private boolean isComposingCandidatePress(KeyEvent event, View focused, String key) {
    if (focused != input || !(focused instanceof EditText editor) || key == null
        || !bindings.contains("ImeCandidate")) return false;
    long id = ((long) event.getDeviceId() << 32) | event.getKeyCode();
    if (Long.valueOf(event.getDownTime()).equals(composingCandidateKeys.get(id))) return true;
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled() || !event.hasNoModifiers()
        || !("Enter".equals(key) || (bindings.contains(key) && (key.startsWith("Arrow") || " ".equals(key))))
        || !RnbaseOtpComposition.hasMark(editor.getText())) return false;
    composingCandidateKeys.put(id, event.getDownTime());
    return true;
  }

  private boolean dispatchComposingCandidate(KeyEvent event, View focused, String key) {
    if (event.getAction() == KeyEvent.ACTION_DOWN) {
      WritableMap data = keyboardPayload(event, focused, key);
      data.putBoolean("isComposing", true);
      emitOnView(this, KEY_EVENT, data);
    } else if (event.getAction() == KeyEvent.ACTION_UP) {
      composingCandidateKeys.remove(((long) event.getDeviceId() << 32) | event.getKeyCode());
    }
    return true;
  }

  private boolean isComposingEscapePress(KeyEvent event, EditText editor, long id) {
    long downTime = event.getDownTime();
    boolean tracked = Long.valueOf(downTime).equals(pressed.get(id));
    if (!tracked && !accepts(event, editor, "Escape")) return false;
    // Matching up and repeat phases still belong to the editor if the mark has ended.
    int device = event.getDeviceId();
    if (RnbaseOtpComposition.hasMark(editor.getText())) {
      composingEscapes.put(device, downTime);
      if (tracked) pressed.remove(id);
    }
    return composingEscapes.get(device, -1) == downTime;
  }

  private boolean emit(KeyEvent event, View focused, String key) {
    return emitOnView(this, KEY_EVENT, keyboardPayload(event, focused, key));
  }

  boolean sendFilterTab(KeyEvent event, View focused, int destinationTag) {
    // The editor or an ancestor can veto the focus move through its public key handler.
    WritableMap data = viewKeyPayload(event, focused, "Tab");
    if (event.getAction() == KeyEvent.ACTION_DOWN) {
      data.putInt("rnbaseFilterTabScope", getId());
      data.putInt("rnbaseFilterTabTarget", destinationTag);
    }
    return emitOnView(focused, event.getAction() == KeyEvent.ACTION_UP ? "topKeyUp" : "topKeyDown", data);
  }

  private boolean emitMenuTab(KeyEvent event, View focused, int destinationTag) {
    WritableMap data = keyboardPayload(event, focused, "Tab");
    data.putInt("menuTabTarget", destinationTag);
    return emitOnView(this, KEY_EVENT, data);
  }

  private boolean emitContextMenuTab(KeyEvent event, View focused, int popupTag) {
    for (ViewParent parent = getParent(); parent instanceof View; parent = parent.getParent()) {
      if (parent instanceof RnbaseHardwareKeyScope host && host.contextMenuFocus != null) {
        host.contextMenuFocus.beginTabClose(focused, popupTag);
        WritableMap data = viewKeyPayload(event, focused, "Tab");
        data.putInt("rnbaseContextMenuTab", popupTag);
        return emitOnView(focused, "topKeyDown", data);
      }
    }
    return false;
  }

  private boolean emitButtonKey(KeyEvent event, View focused, String key) {
    WritableMap data = viewKeyPayload(event, focused, key);
    data.putString("code", " ".equals(key) ? "Space"
        : event.getKeyCode() == KeyEvent.KEYCODE_NUMPAD_ENTER ? "NumpadEnter" : key);
    data.putBoolean("rnbaseButtonKey", true);
    return emitOnView(focused, event.getAction() == KeyEvent.ACTION_UP ? "topKeyUp" : "topKeyDown", data);
  }

  boolean emitOnView(View target, String name, WritableMap data) {
    int tag = target.getId();
    EventDispatcher dispatcher = UIManagerHelper.getEventDispatcherForReactTag(reactContext, tag);
    if (dispatcher == null) {
      return false;
    }
    dispatcher.dispatchEvent(new HardwareKeyEvent(UIManagerHelper.getSurfaceId(target), tag, name, data));
    return true;
  }

  private static WritableMap keyboardPayload(KeyEvent event, View focused, String key) {
    WritableMap data = Arguments.createMap();
    data.putInt("focusedTag", focused.getId());
    data.putString("key", key);
    data.putBoolean("altKey", event.isAltPressed());
    data.putBoolean("ctrlKey", event.isCtrlPressed());
    data.putBoolean("metaKey", event.isMetaPressed());
    data.putBoolean("shiftKey", event.isShiftPressed());
    data.putBoolean("repeat", event.getRepeatCount() > 0);
    return data;
  }

  private static String keyName(KeyEvent event) {
    switch (event.getKeyCode()) {
      case KeyEvent.KEYCODE_ENTER:
      case KeyEvent.KEYCODE_NUMPAD_ENTER: return "Enter";
      case KeyEvent.KEYCODE_SPACE: return " ";
      case KeyEvent.KEYCODE_DPAD_UP: return "ArrowUp";
      case KeyEvent.KEYCODE_DPAD_DOWN: return "ArrowDown";
      case KeyEvent.KEYCODE_DPAD_LEFT: return "ArrowLeft";
      case KeyEvent.KEYCODE_DPAD_RIGHT: return "ArrowRight";
      case KeyEvent.KEYCODE_MOVE_HOME: return "Home";
      case KeyEvent.KEYCODE_MOVE_END: return "End";
      case KeyEvent.KEYCODE_ESCAPE: return "Escape";
      case KeyEvent.KEYCODE_DEL: return "Backspace";
      case KeyEvent.KEYCODE_FORWARD_DEL: return "Delete";
      default: return null;
    }
  }

  private static String sliderKeyName(KeyEvent event) {
    switch (event.getKeyCode()) {
      case KeyEvent.KEYCODE_DPAD_UP:
      case KeyEvent.KEYCODE_DPAD_DOWN:
      case KeyEvent.KEYCODE_DPAD_LEFT:
      case KeyEvent.KEYCODE_DPAD_RIGHT:
      case KeyEvent.KEYCODE_MOVE_HOME:
      case KeyEvent.KEYCODE_MOVE_END: return keyName(event);
      case KeyEvent.KEYCODE_PAGE_UP: return "PageUp";
      case KeyEvent.KEYCODE_PAGE_DOWN: return "PageDown";
      default: return null;
    }
  }

  private static final class HardwareKeyEvent extends Event<HardwareKeyEvent> {
    private final String name;
    private final WritableMap data;

    HardwareKeyEvent(int surfaceId, int viewTag, String name, WritableMap data) {
      super(surfaceId, viewTag);
      this.name = name;
      this.data = data;
    }

    @Override public String getEventName() { return name; }
    @Override public boolean canCoalesce() { return false; }
    @Override public int getEventCategory() { return EventCategoryDef.DISCRETE; }
    @Override protected WritableMap getEventData() { return data; }
  }
}
