package com.rnbaseui.keyboard;

import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Handles only the two ends of a Popover with no other native Tab destination. */
final class RnbasePopoverKeyboard {
  interface Dispatch {
    boolean send(KeyEvent event, View source, int binding);
  }

  private static final class Binding {
    final int id;
    final int popup;
    final int trigger;

    Binding(int id, int popup, int trigger) {
      this.id = id;
      this.popup = popup;
      this.trigger = trigger;
    }
  }

  private final Map<Integer, Binding> bindings = new HashMap<>();
  private final Map<Integer, Long> pressed = new HashMap<>();

  void clearBindings() {
    bindings.clear();
  }

  void bind(int id, int popup, int trigger) {
    Binding binding = new Binding(id, popup, trigger);
    bindings.put(popup, binding);
    bindings.put(trigger, binding);
  }

  void reset() {
    pressed.clear();
  }

  boolean isInPopup(int trigger, View candidate) {
    Binding binding = bindings.get(trigger);
    if (binding == null || binding.trigger != trigger) return false;
    for (View view = candidate; view != null;
        view = view.getParent() instanceof View ? (View) view.getParent() : null) {
      if (view.getId() == binding.popup) return true;
    }
    return false;
  }

  boolean consumeContinuation(KeyEvent event) {
    if (event.getKeyCode() != KeyEvent.KEYCODE_TAB) return false;
    int device = event.getDeviceId();
    if (!Long.valueOf(event.getDownTime()).equals(pressed.get(device))) return false;
    if (event.getAction() == KeyEvent.ACTION_UP) pressed.remove(device);
    return true;
  }

  boolean handleTab(KeyEvent event, View focused, Dispatch dispatch) {
    if (event.getKeyCode() != KeyEvent.KEYCODE_TAB || focused == null || focused instanceof EditText
        || !focused.isFocused() || !focused.hasWindowFocus() || !focused.isShown()
        || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || event.getRepeatCount() != 0
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return false;

    Binding binding = bindings.get(focused.getId());
    if (binding == null || (event.isShiftPressed() ? binding.trigger : binding.popup) != focused.getId()
        || !(focused.getRootView() instanceof ViewGroup)) return false;

    ViewGroup root = (ViewGroup) focused.getRootView();
    View popup = root.findViewById(binding.popup);
    View trigger = root.findViewById(binding.trigger);
    if (popup == null || !popup.isShown() || trigger == null || !trigger.isShown()
        || !trigger.isEnabled() || !trigger.isFocusable()) return false;

    // FocusFinder sees raw Android controls as well as RNBase UI controls, and can wrap.
    // Ignore the two endpoints of this boundary, but never skip a third available destination.
    int direction = event.isShiftPressed() ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD;
    FocusFinder finder = FocusFinder.getInstance();
    Set<View> visited = new HashSet<>();
    visited.add(focused);
    for (View next = finder.findNextFocus(root, focused, direction);
        next != null && visited.add(next);
        next = finder.findNextFocus(root, next, direction)) {
      if (next != popup && next != trigger && next != root) return false;
    }

    if (!dispatch.send(event, focused, binding.id)) return false;
    pressed.put(event.getDeviceId(), event.getDownTime());
    return true;
  }
}
