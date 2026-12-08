package com.rnbaseui.keyboard;

import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import android.widget.EditText;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.function.IntPredicate;
import java.util.function.Predicate;

/** Handles popup Tab boundaries and resolves controlled exits against committed host order. */
final class RnbasePopoverKeyboard {
  interface Dispatch {
    boolean send(KeyEvent event, View source, int binding, boolean legacy, int destination);
  }

  private static final class Binding {
    final int id;
    final int popup;
    final int trigger;
    final boolean backwardOnly;
    final boolean focusEmptyPopup;

    Binding(int id, int popup, int trigger, boolean backwardOnly, boolean focusEmptyPopup) {
      this.id = id;
      this.popup = popup;
      this.trigger = trigger;
      this.backwardOnly = backwardOnly;
      this.focusEmptyPopup = focusEmptyPopup;
    }
  }

  private final Map<Integer, Binding> bindings = new HashMap<>();
  private final Map<Integer, Binding> popupBoundaries = new HashMap<>();
  private final Map<Integer, Binding> triggerBoundaries = new HashMap<>();
  private final Map<Integer, Binding> controlledPopups = new HashMap<>();
  private final Map<Integer, Binding> controlledTriggers = new HashMap<>();
  private final Map<Integer, Long> pressed = new HashMap<>();

  void clearBindings() {
    bindings.clear();
  }

  void bind(int id, int popup, int trigger) {
    Binding binding = new Binding(id, popup, trigger, false, false);
    bindings.put(popup, binding);
    bindings.put(trigger, binding);
  }

  void clearPopupBoundaries() {
    popupBoundaries.clear();
    triggerBoundaries.clear();
  }

  void bindPopupBoundary(int id, int popup, int trigger, boolean backwardOnly, boolean focusEmptyPopup) {
    Binding binding = new Binding(id, popup, trigger, backwardOnly, focusEmptyPopup);
    popupBoundaries.put(popup, binding);
    triggerBoundaries.put(trigger, binding);
  }

  void clearControlledBindings() {
    controlledPopups.clear();
    controlledTriggers.clear();
  }

  void bindControlled(int id, int popup, int trigger, boolean backwardOnly) {
    Binding binding = new Binding(id, popup, trigger, backwardOnly, false);
    controlledPopups.put(popup, binding);
    controlledTriggers.put(trigger, binding);
  }

  void reset() {
    pressed.clear();
  }

  boolean isInPopup(int trigger, View candidate) {
    return matchesPopup(triggerBoundaries.get(trigger), trigger, candidate)
        || matchesPopup(controlledTriggers.get(trigger), trigger, candidate)
        || matchesPopup(bindings.get(trigger), trigger, candidate);
  }

  boolean hasPopupForTriggerIn(View candidate, IntPredicate ownsTrigger) {
    for (View view = candidate; view != null; view = parentView(view)) {
      int id = view.getId();
      if (matchesOwner(popupBoundaries.get(id), id, ownsTrigger)
          || matchesOwner(controlledPopups.get(id), id, ownsTrigger)
          || matchesOwner(bindings.get(id), id, ownsTrigger)) {
        return true;
      }
    }
    return false;
  }

  private static boolean matchesOwner(Binding binding, int popupId, IntPredicate ownsTrigger) {
    return binding != null && binding.popup == popupId && ownsTrigger.test(binding.trigger);
  }

  private static boolean matchesPopup(Binding binding, int trigger, View candidate) {
    if (binding == null || binding.trigger != trigger) return false;
    for (View view = candidate; view != null;
        view = parentView(view)) {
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

  boolean handleContentTab(KeyEvent event, ViewGroup host, View source,
      RnbaseComboboxKeyboard comboboxes) {
    if (event.getKeyCode() != KeyEvent.KEYCODE_TAB || !source.isFocused()
        || !source.hasWindowFocus() || !source.isShown()
        || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || event.getRepeatCount() != 0
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return false;

    Binding binding = findPopupBoundary(source, popupBoundaries, triggerBoundaries);
    if (binding == null || binding.backwardOnly) return false;
    View popup = host.findViewById(binding.popup);
    View trigger = host.findViewById(binding.trigger);
    if (!(popup instanceof ViewGroup group) || !popup.isShown() || !isEligible(trigger)) return false;

    boolean backward = event.isShiftPressed();
    if (source == trigger && backward) return false;
    Predicate<View> inside = candidate -> candidate != popup && isTabStop(candidate);
    ArrayList<View> focusable = new ArrayList<>();
    group.addFocusables(focusable, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
    focusable.removeIf(inside.negate());
    // A button inside a portal exits relative to its trigger. Controlled popups
    // with button-only content wait for the owner's close decision in handleTab.
    boolean fromContent = focusable.contains(source) && !controlledPopups.containsKey(binding.popup);
    if (!binding.focusEmptyPopup && !fromContent
        && focusable.stream().noneMatch(view -> view instanceof EditText)) return false;

    // The portaled content belongs immediately after the trigger in the Tab order.
    boolean fromPopupFallback = binding.focusEmptyPopup && source == popup;
    boolean entering = source == trigger || (fromPopupFallback && !backward && !focusable.isEmpty());
    int direction = backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD;
    int edgeDirection = entering || backward ? View.FOCUS_FORWARD : View.FOCUS_BACKWARD;
    // Android 15 returns no relative search result when only one tabbable host exists.
    View edge = focusable.size() == 1 ? focusable.get(0) : nextTabStop(group, null, edgeDirection, inside);
    View target;
    if (entering) {
      target = focusable.isEmpty() ? popup : edge;
    } else if (source == edge || fromPopupFallback) {
      target = backward ? trigger : nextTabStop(host, trigger, View.FOCUS_FORWARD,
          candidate -> isTabStop(candidate) && !contains(trigger, candidate)
              && !contains(popup, candidate) && !comboboxes.isPortaledFrom(host, group, candidate));
    } else {
      target = nextTabStop(group, source, direction, inside);
    }
    // Focus events keep dismissal, cancellation and final focus in the popup stores.
    if (target == null || !(target == popup
        ? requestEmptyPopupFocus(popup)
        : RnbaseDialogKeyboard.requestFocus(target, false))) return false;
    pressed.put(event.getDeviceId(), event.getDownTime());
    return true;
  }

  private boolean requestEmptyPopupFocus(View popup) {
    if (popup.isFocusable()) return RnbaseDialogKeyboard.requestFocus(popup, false);
    popup.setFocusable(true);
    if (!RnbaseDialogKeyboard.requestFocus(popup, false)) {
      popup.setFocusable(false);
      return false;
    }
    // The fallback owns a single focus visit. Once focus leaves, ordinary
    // traversal must not find the popup container ahead of its children.
    ViewTreeObserver observer = popup.getViewTreeObserver();
    observer.addOnGlobalFocusChangeListener(new ViewTreeObserver.OnGlobalFocusChangeListener() {
      @Override public void onGlobalFocusChanged(View oldFocus, View newFocus) {
        if (oldFocus != popup) return;
        if (observer.isAlive()) observer.removeOnGlobalFocusChangeListener(this);
        Binding binding = popupBoundaries.get(popup.getId());
        if (binding == null || binding.focusEmptyPopup) popup.setFocusable(false);
      }
    });
    return true;
  }

  private static boolean isTabStop(View view) {
    return view.getId() > 0 && isEligible(view) && !RnbaseHardwareKeyScope.skipsKeyboardTab(view);
  }

  private static View nextTabStop(ViewGroup root, View from, int direction, Predicate<View> filter) {
    FocusFinder finder = FocusFinder.getInstance();
    Set<View> visited = new HashSet<>();
    visited.add(from);
    for (View next = finder.findNextFocus(root, from, direction);
        next != null && visited.add(next);
        next = finder.findNextFocus(root, next, direction)) {
      if (next != root && filter.test(next)) return next;
    }
    return null;
  }

  boolean handleTab(KeyEvent event, View focused, Dispatch dispatch) {
    if (event.getKeyCode() != KeyEvent.KEYCODE_TAB || focused == null || focused instanceof EditText
        || !focused.isFocused() || !focused.hasWindowFocus() || !focused.isShown()
        || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || event.getRepeatCount() != 0
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return false;

    if (!(focused.getRootView() instanceof ViewGroup)) return false;
    Binding boundary = findPopupBoundary(focused, popupBoundaries, triggerBoundaries);
    Binding controlled = findPopupBoundary(focused, controlledPopups, controlledTriggers);
    // A registered inner trigger or popup owns its key even if its ancestor is controlled.
    if (controlled != null && (boundary == null ||
        (controlled.popup == boundary.popup && controlled.trigger == boundary.trigger))) {
      ViewGroup root = (ViewGroup) focused.getRootView();
      View popup = root.findViewById(controlled.popup);
      View trigger = root.findViewById(controlled.trigger);
      boolean backward = event.isShiftPressed();
      if (popup != null && popup.isShown() && isEligible(trigger)
          && (backward ? focused == trigger
              : focused != trigger && !controlled.backwardOnly && isLastInside(popup, focused))) {
        View target = outside(root, trigger, popup, backward);
        if (target != null) {
          return send(event, focused, dispatch, controlled.id, true, target.getId());
        }
      }
    }

    Binding binding = boundary != null ? boundary : bindings.get(focused.getId());
    if (binding == null) return false;

    ViewGroup root = (ViewGroup) focused.getRootView();
    View popup = root.findViewById(binding.popup);
    View trigger = root.findViewById(binding.trigger);
    if (popup == null || !popup.isShown() || !isEligible(trigger)) return false;
    boolean backward = event.isShiftPressed();
    if (backward ? focused != trigger
        : focused == trigger || binding.backwardOnly ||
            (boundary == null ? focused != popup : !isLastInside(popup, focused))) return false;

    int direction = backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD;
    FocusFinder finder = FocusFinder.getInstance();
    Set<View> visited = new HashSet<>();
    visited.add(focused);
    for (View next = finder.findNextFocus(root, focused, direction);
        next != null && visited.add(next);
        next = finder.findNextFocus(root, next, direction)) {
      // Android can wrap. All of this popup's controls belong to the same boundary.
      if (next == popup || next == trigger || next == root) continue;
      if (boundary == null || (isEligible(next) && !RnbaseHardwareKeyScope.skipsKeyboardTab(next) && !contains(popup, next))) return false;
    }

    return send(event, focused, dispatch, binding.id, boundary == null, 0);
  }

  private boolean send(KeyEvent event, View focused, Dispatch dispatch, int binding,
      boolean legacy, int destination) {
    if (!dispatch.send(event, focused, binding, legacy, destination)) return false;
    pressed.put(event.getDeviceId(), event.getDownTime());
    return true;
  }

  private static Binding findPopupBoundary(View focused, Map<Integer, Binding> popupBoundaries,
      Map<Integer, Binding> triggerBoundaries) {
    if (popupBoundaries.isEmpty()) return null;
    // An open nested trigger owns the key even when it is inside another popup.
    Binding triggerBoundary = triggerBoundaries.get(focused.getId());
    if (triggerBoundary != null) return triggerBoundary;
    for (View view = focused; view != null; view = parentView(view)) {
      Binding boundary = popupBoundaries.get(view.getId());
      if (boundary != null) return boundary;
    }
    return null;
  }

  private static boolean isLastInside(View popup, View focused) {
    if (!(popup instanceof ViewGroup)) return focused == popup;
    ViewGroup group = (ViewGroup) popup;
    FocusFinder finder = FocusFinder.getInstance();
    Set<View> visited = new HashSet<>();
    for (View last = finder.findNextFocus(group, null, View.FOCUS_BACKWARD);
        last != null && visited.add(last);
        last = finder.findNextFocus(group, last, View.FOCUS_BACKWARD)) {
      if (last != popup && isEligible(last) && !RnbaseHardwareKeyScope.skipsKeyboardTab(last)) return focused == last;
    }
    // FocusFinder returns no relative target when there is only one focusable view.
    return isEligible(focused) && contains(popup, focused);
  }

  private static boolean isEligible(View view) {
    return view != null && view.isShown() && view.isEnabled() && view.isFocusable();
  }

  private static boolean contains(View parent, View focused) {
    for (View view = focused; view != null; view = parentView(view)) {
      if (view == parent) return true;
    }
    return false;
  }

  private static View outside(ViewGroup root, View trigger, View popup, boolean backward) {
    Predicate<View> include = candidate -> isTabStop(candidate) && !contains(trigger, candidate) && !contains(popup, candidate);
    if (!isEligible(trigger)) return RnbaseTriggerTabOrder.adjacent(root, trigger, backward, include);
    return nextTabStop(root, trigger, backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD, include);
  }

  static void moveFocus(View scope, int sourceTag, int triggerTag, int popupTag, boolean backward) {
    if (!(scope.getRootView() instanceof ViewGroup)) return;
    ViewGroup root = (ViewGroup) scope.getRootView();
    View focused = root.findFocus();
    // Android can focus the trigger when the originating popup view is unmounted.
    if (focused != null && focused.getId() != sourceTag
        && (focused.getId() != triggerTag || root.findViewById(sourceTag) != null)) return;
    View trigger = root.findViewById(triggerTag);
    if (trigger == null || !trigger.isShown()) return;
    View target = outside(root, trigger, root.findViewById(popupTag), backward);
    if (target == null && isEligible(trigger)) target = trigger;
    if (target != null) RnbaseDialogKeyboard.requestFocus(target, false);
  }

  private static View parentView(View view) {
    ViewParent parent = view.getParent();
    return parent instanceof View ? (View) parent : null;
  }
}
