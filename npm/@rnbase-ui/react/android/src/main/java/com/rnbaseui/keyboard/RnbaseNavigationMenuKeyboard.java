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
    ViewGroup enclosing = enclosingPanel(host, focused);
    if (backward) {
      if (enclosing != null && focused == findNext(enclosing, null, View.FOCUS_FORWARD)) {
        return anchor(host, enclosing);
      }
      View previous = findNext(enclosing == null ? host : enclosing, focused, View.FOCUS_BACKWARD);
      View last = lastInPanel(host, previous);
      // Outside the registered panels, keep stock traversal when there is no panel to reenter.
      return last != previous || enclosing != null ? last : null;
    }

    ViewGroup opened = panelForTrigger(host, focused);
    View first = opened == null ? null : findNext(opened, null, View.FOCUS_FORWARD);
    if (first != null) return first;
    if (enclosing == null) return null;

    // Continue from the trigger in its parent panel. An inline menu whose
    // trigger is last can fall through more than one boundary on the same Tab.
    View position = focused;
    while (enclosing != null && position == findNext(enclosing, null, View.FOCUS_BACKWARD)) {
      position = anchor(host, enclosing);
      if (position == null) return null;
      enclosing = enclosingPanel(host, position);
    }
    return findNext(enclosing == null ? host : enclosing, position, View.FOCUS_FORWARD);
  }

  private View lastInPanel(ViewGroup host, View control) {
    View last = control;
    for (ViewGroup panel = panelForTrigger(host, last); panel != null;
        panel = panelForTrigger(host, last)) {
      View next = findNext(panel, null, View.FOCUS_BACKWARD);
      if (next == null) break;
      last = next;
    }
    return last;
  }

  private ViewGroup panelForTrigger(ViewGroup host, View trigger) {
    if (trigger == null) return null;
    Integer popupTag = popupsByTrigger.get(trigger.getId());
    View popup = popupTag == null ? null : host.findViewById(popupTag);
    return popup instanceof ViewGroup panel && panel.isShown() ? panel : null;
  }

  private View anchor(ViewGroup host, ViewGroup panel) {
    View trigger = host.findViewById(triggersByPopup.get(panel.getId()));
    return eligible(trigger) ? trigger : null;
  }

  private ViewGroup enclosingPanel(ViewGroup group, View control) {
    for (View view = control; view != null && view != group; view = parent(view)) {
      if (view instanceof ViewGroup panel && triggersByPopup.containsKey(view.getId())) return panel;
    }
    return null;
  }

  private View findNext(ViewGroup group, View from, int direction) {
    FocusFinder finder = FocusFinder.getInstance();
    Set<View> visited = new HashSet<>();
    visited.add(from);
    for (View next = finder.findNextFocus(group, from, direction);
        next != null && visited.add(next);
        next = finder.findNextFocus(group, next, direction)) {
      if (isTabStop(group, next)) return next;
    }
    if (from == null) {
      // Android's relative FocusFinder returns null for a single focusable child.
      ArrayList<View> candidates = new ArrayList<>();
      group.addFocusables(candidates, direction);
      if (candidates.size() == 1) {
        View only = candidates.get(0);
        if (isTabStop(group, only)) return only;
      }
    }
    return null;
  }

  private boolean isTabStop(ViewGroup group, View control) {
    return control != group && eligible(control) && !RnbaseHardwareKeyScope.skipsKeyboardTab(control)
        && enclosingPanel(group, control) == null;
  }

  private static boolean eligible(View view) {
    return view != null && view.isShown() && view.isEnabled() && view.isFocusable();
  }

  private static View parent(View view) {
    ViewParent parent = view.getParent();
    return parent instanceof View ancestor ? ancestor : null;
  }

}
