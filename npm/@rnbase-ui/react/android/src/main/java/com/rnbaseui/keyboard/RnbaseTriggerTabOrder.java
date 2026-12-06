package com.rnbaseui.keyboard;

import android.view.View;
import android.view.ViewGroup;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.function.Predicate;

/** Finds outside controls in committed child order, including around a disabled trigger. */
final class RnbaseTriggerTabOrder {
  private RnbaseTriggerTabOrder() {}

  static View adjacent(ViewGroup root, View trigger, boolean backward, Predicate<View> include) {
    ArrayList<View> controls = new ArrayList<>();
    root.addFocusables(controls, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
    boolean tabbable = trigger.isEnabled() && trigger.isFocusable();
    if (tabbable) {
      // An enabled trigger can participate in an explicit Android focus chain.
      if (trigger.getNextFocusForwardId() != View.NO_ID) return null;
      for (View view : controls) {
        if (view.getNextFocusForwardId() != View.NO_ID && include.test(view)) return null;
      }
    }
    // A full-size portal may overlap earlier rows. Search sibling subtrees from
    // the trigger's position, while respecting the root's eligible descendants.
    Set<View> stops = new HashSet<>(controls);
    ArrayList<View> siblings = new ArrayList<>();
    int step = backward ? -1 : 1;
    for (View child = trigger; child != root; ) {
      if (!(child.getParent() instanceof ViewGroup parent)) return null;
      for (int i = parent.indexOfChild(child) + step; i >= 0 && i < parent.getChildCount(); i += step) {
        siblings.clear();
        parent.getChildAt(i).addFocusables(siblings, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
        if (backward) Collections.reverse(siblings);
        for (View view : siblings) {
          if (stops.contains(view) && include.test(view)) return view;
        }
      }
      child = parent;
    }
    // FocusFinder cannot locate an omitted anchor. Wrap to the opposite edge.
    if (!tabbable) {
      if (backward) Collections.reverse(controls);
      for (View view : controls) {
        if (view != root && view != trigger && include.test(view)) return view;
      }
    }
    return null;
  }
}
