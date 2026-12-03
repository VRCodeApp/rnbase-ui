package com.rnbaseui.keyboard;

import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import com.facebook.react.views.textinput.ReactEditText;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

/** Resolves a portaled Menu's Tab destination from its trigger in native focus order. */
final class RnbaseMenuKeyboard {
  interface Dispatch {
    boolean send(KeyEvent event, View source, int destinationTag);
  }

  private final ViewGroup scope;
  private final Predicate<View> isMenuBoundary;
  private final Predicate<View> isDialogBoundary;
  private final Map<Integer, Long> pressed = new HashMap<>();
  private int anchorTag;
  private boolean backwardOnly;

  RnbaseMenuKeyboard(ViewGroup scope, Predicate<View> isMenuBoundary,
      Predicate<View> isDialogBoundary) {
    this.scope = scope;
    this.isMenuBoundary = isMenuBoundary;
    this.isDialogBoundary = isDialogBoundary;
  }

  void setAnchor(int tag, boolean backwardOnly) {
    if (anchorTag == tag && this.backwardOnly == backwardOnly) return;
    anchorTag = tag;
    this.backwardOnly = backwardOnly;
    reset();
  }

  void reset() {
    pressed.clear();
  }

  boolean isBoundary() {
    return anchorTag > 0;
  }

  boolean hasAnchor(int tag) {
    return isBoundary() && anchorTag == tag;
  }

  boolean handleTab(KeyEvent event, View focused, boolean registered, Dispatch dispatch) {
    int device = event.getDeviceId();
    boolean held = Long.valueOf(event.getDownTime()).equals(pressed.get(device));
    if (event.getAction() == KeyEvent.ACTION_UP) {
      if (held) pressed.remove(device);
      return held;
    }
    if (held && event.getAction() == KeyEvent.ACTION_DOWN) return true;
    if (!isBoundary() || !registered || !focused.isFocused() || !focused.hasWindowFocus()
        || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || event.getRepeatCount() != 0
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))
        || (backwardOnly && !event.isShiftPressed())) return false;

    View root = scope.getRootView();
    View anchor = root.findViewById(anchorTag);
    if (!eligible(anchor)) return false;
    View target = event.isShiftPressed() ? anchor : nextAfter(root, anchor, null);
    // Zero asks the trigger registration to search again when the controlled close commits.
    // Shift+Tab always sends the actual anchor tag, including when a new neighbor appears.
    if (!dispatch.send(event, focused, target == null ? 0 : target.getId())) return false;

    pressed.put(device, event.getDownTime());
    return true;
  }

  boolean handleRetainedExitTab(KeyEvent event, int sourceAnchorTag, View focused) {
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled() || event.getRepeatCount() != 0
        || !event.hasNoModifiers() || !focused.isFocused() || !focused.hasWindowFocus()) return false;

    View root = scope.getRootView();
    View anchor = root.findViewById(sourceAnchorTag);
    if (!eligible(anchor)) return false;
    View target = nextAfter(root, anchor, scope);
    if (target instanceof ReactEditText) {
      ((ReactEditText) target).requestFocusFromJS();
      return target.isFocused();
    }
    return target != null && target.requestFocusFromTouch();
  }

  private View nextAfter(View root, View anchor, View excludedScope) {
    View dialog = nearestBoundary(anchor, isDialogBoundary);
    View group = dialog != null ? dialog : root;
    if (!(group instanceof ViewGroup)) return null;
    View anchorMenu = nearestBoundary(anchor, isMenuBoundary);
    Set<View> visited = new HashSet<>();
    visited.add(anchor);
    FocusFinder finder = FocusFinder.getInstance();
    for (View next = finder.findNextFocus((ViewGroup) group, anchor, View.FOCUS_FORWARD);
        next != null && visited.add(next);
        next = finder.findNextFocus((ViewGroup) group, next, View.FOCUS_FORWARD)) {
      if (next != group && eligible(next) && !RnbaseHardwareKeyScope.skipsKeyboardTab(next)
          && nearestBoundary(next, isMenuBoundary) == anchorMenu
          && nearestBoundary(next, isDialogBoundary) == dialog && next != excludedScope
          && (excludedScope == null || nearestBoundary(next, view -> view == excludedScope) == null)) {
        return next;
      }
    }
    return null;
  }

  private static View nearestBoundary(View view, Predicate<View> predicate) {
    for (ViewParent parent = view.getParent(); parent instanceof View; parent = parent.getParent()) {
      if (predicate.test((View) parent)) return (View) parent;
    }
    return null;
  }

  private static boolean eligible(View target) {
    return target != null && target.getId() > 0 && target.isShown()
        && target.isEnabled() && target.isFocusable();
  }

  void moveFocus(int sourceTag, int destinationTag, int triggerTag) {
    View root = scope.getRootView();
    View current = root.findFocus();
    // Preserve consumer focus. Android can fall back to the trigger when unmounting the source.
    if (current != null && current.getId() != sourceTag
        && (current.getId() != triggerTag || root.findViewById(sourceTag) != null)) return;
    View target;
    if (triggerTag > 0 && destinationTag != triggerTag) {
      // A controlled Menu can change its trigger's neighbors while accepting Tab.
      View trigger = root.findViewById(triggerTag);
      if (!eligible(trigger)) return;
      target = nextAfter(root, trigger, null);
      if (target == null) target = trigger;
    } else {
      target = root.findViewById(destinationTag);
    }
    if (!eligible(target)) return;
    if (target instanceof ReactEditText) {
      ((ReactEditText) target).requestFocusFromJS();
    } else {
      target.requestFocusFromTouch();
    }
  }
}
