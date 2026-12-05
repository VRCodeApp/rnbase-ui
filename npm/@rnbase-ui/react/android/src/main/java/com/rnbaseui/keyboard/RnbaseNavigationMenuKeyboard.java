package com.rnbaseui.keyboard;

import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Inserts the open NavigationMenu panel after its trigger in native Tab order. */
final class RnbaseNavigationMenuKeyboard {
  private final Map<Integer, Integer> popupsByTrigger = new HashMap<>();
  private final Map<Integer, Integer> triggersByPopup = new HashMap<>();
  private final Map<Integer, Long> pressed = new HashMap<>();

  void clearBindings() {
    popupsByTrigger.clear();
    triggersByPopup.clear();
  }

  void bind(int trigger, int popup) {
    popupsByTrigger.put(trigger, popup);
    triggersByPopup.put(popup, trigger);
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
    if (popupsByTrigger.isEmpty() || event.getKeyCode() != KeyEvent.KEYCODE_TAB
        || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || event.getRepeatCount() != 0 || !focused.hasWindowFocus()
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return false;

    View target = destination(host, focused, event.isShiftPressed());
    if (target == null || !RnbaseDialogKeyboard.requestFocus(target, false)) return false;
    pressed.put(event.getDeviceId(), event.getDownTime());
    return true;
  }

  private View destination(ViewGroup host, View focused, boolean backward) {
    Integer popupTag = popupsByTrigger.get(focused.getId());
    if (popupTag != null) {
      View popup = host.findViewById(popupTag);
      return !backward && popup instanceof ViewGroup panel && panel.isShown()
          ? findNext(panel, null, View.FOCUS_FORWARD, null) : null;
    }

    for (View view = focused; view != null && view != host; view = parent(view)) {
      Integer triggerTag = triggersByPopup.get(view.getId());
      if (triggerTag == null || !(view instanceof ViewGroup panel)) continue;
      View trigger = host.findViewById(triggerTag);
      if (!eligible(trigger)) return null;
      int direction = backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD;
      int opposite = backward ? View.FOCUS_FORWARD : View.FOCUS_BACKWARD;
      if (focused != findNext(panel, null, opposite, null)) {
        return findNext(panel, focused, direction, null);
      }
      if (backward) return trigger;
      // Continue from the trigger's committed position to the actual next control.
      return findNext(host, trigger, direction, panel);
    }
    return null;
  }

  private static View findNext(ViewGroup group, View from, int direction, View excluded) {
    FocusFinder finder = FocusFinder.getInstance();
    Set<View> visited = new HashSet<>();
    visited.add(from);
    for (View next = finder.findNextFocus(group, from, direction);
        next != null && visited.add(next);
        next = finder.findNextFocus(group, next, direction)) {
      if (next == group || !eligible(next) || RnbaseHardwareKeyScope.skipsKeyboardTab(next)) continue;
      if (excluded == null || !contains(excluded, next)) return next;
    }
    if (from == null) {
      // Android's relative FocusFinder returns null for a single focusable child.
      ArrayList<View> candidates = new ArrayList<>();
      group.addFocusables(candidates, direction);
      if (candidates.size() == 1) {
        View only = candidates.get(0);
        if (only != group && eligible(only) && !RnbaseHardwareKeyScope.skipsKeyboardTab(only)) return only;
      }
    }
    return null;
  }

  private static boolean eligible(View view) {
    return view != null && view.isShown() && view.isEnabled() && view.isFocusable();
  }

  private static View parent(View view) {
    ViewParent parent = view.getParent();
    return parent instanceof View ancestor ? ancestor : null;
  }

  private static boolean contains(View ancestor, View view) {
    for (View current = view; current != null; current = parent(current)) {
      if (current == ancestor) return true;
    }
    return false;
  }
}
