package com.rnbaseui.keyboard;

import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import com.facebook.react.uimanager.ReactAccessibilityDelegate.Role;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Connects an external editor to the controls in its portaled, nonmodal popup. */
final class RnbaseComboboxKeyboard {
  private final Map<Integer, Integer> bindings = new HashMap<>();
  private final Map<Integer, Long> pressed = new HashMap<>();

  void clearBindings() {
    bindings.clear();
  }

  void bind(int input, int popup) {
    bindings.put(input, popup);
  }

  boolean isPortaledFrom(ViewGroup host, ViewGroup owner, View candidate) {
    for (Map.Entry<Integer, Integer> binding : bindings.entrySet()) {
      View popup = host.findViewById(binding.getValue());
      if (popup instanceof ViewGroup group && inside(group, candidate)
          && inside(owner, host.findViewById(binding.getKey()))) return true;
    }
    return false;
  }

  void reset() {
    pressed.clear();
  }

  boolean consumeContinuation(KeyEvent event) {
    if (event.getKeyCode() != KeyEvent.KEYCODE_TAB
        || !Long.valueOf(event.getDownTime()).equals(pressed.get(event.getDeviceId()))) return false;
    if (event.getAction() == KeyEvent.ACTION_UP) pressed.remove(event.getDeviceId());
    return true;
  }

  boolean handleTab(KeyEvent event, ViewGroup host, View focused) {
    if (bindings.isEmpty() || event.getKeyCode() != KeyEvent.KEYCODE_TAB
        || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || event.getRepeatCount() != 0 || !focused.hasWindowFocus()
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return false;

    Integer editorPopup = bindings.get(focused.getId());
    for (Map.Entry<Integer, Integer> binding : bindings.entrySet()) {
      // An editor can itself be in another popup. Its own active binding wins.
      if (editorPopup != null && binding.getKey() != focused.getId()) continue;
      View candidate = host.findViewById(binding.getValue());
      if (!(candidate instanceof ViewGroup) || !candidate.isShown()) continue;
      View input = host.findViewById(binding.getKey());
      if (input == null || !input.isShown() || !input.isEnabled() || !input.isFocusable()) continue;
      ViewGroup popup = (ViewGroup) candidate;
      if (focused != input && !inside(popup, focused)) continue;

      View next = destination(event.isShiftPressed(), host, input, popup, focused);
      if (next != null && next != popup && next.isShown() && next.isEnabled()
          && RnbaseDialogKeyboard.requestFocus(next, false)) {
        pressed.put(event.getDeviceId(), event.getDownTime());
        return true;
      }
    }
    return false;
  }

  private static View destination(boolean backward, ViewGroup host, View input, ViewGroup popup, View focused) {
    FocusFinder finder = FocusFinder.getInstance();
    if (backward || focused == input) {
      View first = edge(popup, View.FOCUS_FORWARD);
      if (backward) return focused == first ? input : null;
      return first;
    }
    if (focused != edge(popup, View.FOCUS_BACKWARD)) return null;
    // At the end of the popup, continue after its editor in the underlay.
    View following = finder.findNextFocus(host, input, View.FOCUS_FORWARD);
    return following == input || inside(popup, following) ? null : following;
  }

  private static View edge(ViewGroup popup, int direction) {
    FocusFinder finder = FocusFinder.getInstance();
    Set<View> visited = new HashSet<>();
    for (View next = finder.findNextFocus(popup, null, direction);
        next != null && visited.add(next);
        next = finder.findNextFocus(popup, next, direction)) {
      if (eligibleControl(popup, next)) return next;
    }
    // FocusFinder can stop at a disabled native child. Keep searching the mounted group.
    ArrayList<View> candidates = new ArrayList<>();
    popup.addFocusables(candidates, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
    if (direction == View.FOCUS_BACKWARD) Collections.reverse(candidates);
    for (View next : candidates) {
      if (eligibleControl(popup, next)) return next;
    }
    return null;
  }

  private static boolean eligibleControl(ViewGroup popup, View view) {
    // Stock RN makes accessible virtual options focusable on Android. The editor
    // owns their keyboard highlight. Other controls inside the popup still take Tab.
    Object role = view.getTag(com.facebook.react.R.id.role);
    return view != popup && role != Role.OPTION && role != Role.LIST
        && !RnbaseHardwareKeyScope.skipsKeyboardTab(view)
        && view.isFocusable() && view.isEnabled() && view.isShown();
  }

  private static boolean inside(ViewGroup parent, View child) {
    if (parent == child) return true;
    for (ViewParent ancestor = child == null ? null : child.getParent();
        ancestor instanceof View; ancestor = ancestor.getParent()) {
      if (ancestor == parent) return true;
    }
    return false;
  }
}
