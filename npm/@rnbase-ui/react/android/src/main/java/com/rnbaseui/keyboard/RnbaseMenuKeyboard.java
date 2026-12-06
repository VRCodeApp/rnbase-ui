package com.rnbaseui.keyboard;

import android.view.FocusFinder;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.uimanager.ReactAccessibilityDelegate.Role;
import com.facebook.react.views.textinput.ReactEditText;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

/** Resolves a portaled Menu's Tab destination from its trigger in native focus order. */
final class RnbaseMenuKeyboard {
  static final long TAB_FOCUS_TIMEOUT_MS = 1000;

  interface Dispatch {
    boolean send(KeyEvent event, View source, int destinationTag);
  }

  private final RnbaseHardwareKeyScope scope;
  private final Predicate<View> isMenuBoundary;
  private final Predicate<View> isDialogBoundary;
  private final Map<Integer, Long> pressed = new HashMap<>();
  private final Map<Integer, TabPress> contextTabDown = new HashMap<>();
  private int anchorTag;
  private boolean backwardOnly;
  private boolean contextMenu;
  private Set<Integer> filterExcludedTags;
  private boolean dispatchFilterTab;
  private TabFocusHandoff tabFocus;
  private final Runnable clearTabFocus = this::stopWatchingTabFocus;

  RnbaseMenuKeyboard(RnbaseHardwareKeyScope scope, Predicate<View> isMenuBoundary,
      Predicate<View> isDialogBoundary) {
    this.scope = scope;
    this.isMenuBoundary = isMenuBoundary;
    this.isDialogBoundary = isDialogBoundary;
  }

  void setAnchor(int tag, boolean backwardOnly, boolean contextMenu, ReadableArray excluded, boolean dispatchFilterTab) {
    this.dispatchFilterTab = dispatchFilterTab;
    boolean wasFilterBoundary = isFilterBoundary();
    if (excluded == null) {
      filterExcludedTags = null;
    } else {
      filterExcludedTags = new HashSet<>();
      for (int i = 0; i < excluded.size(); i++) filterExcludedTags.add(excluded.getInt(i));
    }
    if (anchorTag == tag && this.backwardOnly == backwardOnly && this.contextMenu == contextMenu
        && wasFilterBoundary == isFilterBoundary()) return;
    anchorTag = tag;
    this.backwardOnly = backwardOnly;
    this.contextMenu = contextMenu;
    reset();
  }

  void reset() {
    pressed.clear();
    contextTabDown.clear();
    stopWatchingTabFocus();
  }

  boolean isBoundary() {
    return anchorTag > 0;
  }

  boolean hasAnchor(int tag) {
    return isBoundary() && anchorTag == tag;
  }

  boolean isFilterBoundary() {
    return filterExcludedTags != null;
  }

  boolean isContextMenu() {
    return isBoundary() && contextMenu;
  }

  boolean handleContextMenuTab(KeyEvent event, View focused, boolean registered, Dispatch dispatch) {
    if (!event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return false;
    int device = event.getDeviceId();
    TabPress press = contextTabDown.get(device);
    boolean held = press != null && press.event.getDownTime() == event.getDownTime();
    if (event.getAction() == KeyEvent.ACTION_UP && held) {
      contextTabDown.remove(device);
      if (registered && press.source == focused && focused.isFocused() && focused.hasWindowFocus() && !event.isCanceled()) {
        dispatch.send(press.event, focused, anchorTag);
      }
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_DOWN || !registered || !focused.isFocused()
        || !focused.hasWindowFocus() || event.isCanceled()
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return false;
    if (held) return true;
    if (event.getRepeatCount() != 0) return false;
    // Keep both phases in the mounted popup and deliver the public key handler on release.
    contextTabDown.put(device, new TabPress(event, focused));
    return true;
  }

  private record TabPress(KeyEvent event, View source) {}

  boolean handleTab(KeyEvent event, View focused, boolean registered, Dispatch dispatch) {
    int device = event.getDeviceId();
    boolean held = Long.valueOf(event.getDownTime()).equals(pressed.get(device));
    if (event.getAction() == KeyEvent.ACTION_UP) {
      if (held) {
        pressed.remove(device);
        if (dispatchFilterTab && !event.isCanceled()) scope.sendFilterTab(event, focused, 0);
      }
      return held;
    }
    if (held && event.getAction() == KeyEvent.ACTION_DOWN) return true;
    if (isFilterBoundary()) {
      if (!moveForwardFromFilter(event, focused)) return false;
      pressed.put(device, event.getDownTime());
      return true;
    }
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
    // The focused row can detach before the trigger receives the focus command.
    // Submenus register their trigger as an item in the parent popup.
    RnbaseMenuKeyboard triggerKeyboard = backwardOnly
        ? RnbaseHardwareKeyScope.menuKeyboardForItem(anchor)
        : RnbaseHardwareKeyScope.menuKeyboardForTrigger(anchor);
    if (triggerKeyboard != null) triggerKeyboard.watchTabFocus(root, anchor, focused);
    if (!dispatch.send(event, focused, target == null ? 0 : target.getId())) {
      if (triggerKeyboard != null) triggerKeyboard.stopWatchingTabFocus();
      return false;
    }

    pressed.put(device, event.getDownTime());
    return true;
  }

  private boolean moveForwardFromFilter(KeyEvent event, View focused) {
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled() || event.getRepeatCount() != 0
        || !event.hasNoModifiers() || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0 || !focused.hasWindowFocus()) return false;
    View root = scope.getRootView();
    View anchor = root.findViewById(anchorTag);
    if (!eligible(anchor)) return false;
    Predicate<View> control = view -> eligible(view) && !filterExcludedTags.contains(view.getId())
        && view.getTag(com.facebook.react.R.id.role) != Role.MENU && !RnbaseHardwareKeyScope.skipsKeyboardTab(view);
    // An open submenu's trigger is portaled too. Continue after the outer Menu trigger
    // once the currently focused popup has no further independent controls.
    View next = nextKeyboardControl(scope, focused, control);
    if (next == null) next = nextAfter(root, anchor, scope);
    if (next == null || next == focused) return false;
    return dispatchFilterTab ? scope.sendFilterTab(event, focused, next.getId())
        : RnbaseDialogKeyboard.requestFocus(next, false);
  }

  // FocusFinder omits non-touch-focusable anchors while Android is still in mouse touch mode.
  // Ask the ViewGroup for its keyboard order so a click on Actions keeps the same Tab successor.
  private static View nextKeyboardControl(ViewGroup group, View source, Predicate<View> include) {
    ArrayList<View> controls = new ArrayList<>();
    group.addFocusables(controls, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
    int index = controls.indexOf(source);
    if (index < 0) return null;
    for (int i = index + 1; i < controls.size(); i++) {
      View control = controls.get(i);
      if (include.test(control)) return control;
    }
    return null;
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
    Predicate<View> include = next -> next != group && eligible(next)
        && !RnbaseHardwareKeyScope.skipsKeyboardTab(next) && nearestBoundary(next, isMenuBoundary) == anchorMenu
        && nearestBoundary(next, isDialogBoundary) == dialog && next != excludedScope
        && (excludedScope == null || nearestBoundary(next, view -> view == excludedScope) == null);
    if (isFilterBoundary()) return nextKeyboardControl((ViewGroup) group, anchor, include);
    View successor = nextInTriggerOrder((ViewGroup) group, anchor, include);
    if (successor != null) return successor;
    Set<View> visited = new HashSet<>();
    visited.add(anchor);
    FocusFinder finder = FocusFinder.getInstance();
    for (View next = finder.findNextFocus((ViewGroup) group, anchor, View.FOCUS_FORWARD);
        next != null && visited.add(next);
        next = finder.findNextFocus((ViewGroup) group, next, View.FOCUS_FORWARD)) {
      if (include.test(next)) {
        return next;
      }
    }
    return null;
  }

  private static View nextInTriggerOrder(ViewGroup root, View anchor, Predicate<View> include) {
    ArrayList<View> controls = new ArrayList<>();
    root.addFocusables(controls, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
    // FocusFinder owns explicit nextFocusForward chains, including links into the trigger.
    if (anchor.getNextFocusForwardId() != View.NO_ID) return null;
    for (View control : controls) {
      if (control.getNextFocusForwardId() != View.NO_ID && include.test(control)) return null;
    }
    Set<View> stops = new HashSet<>(controls);
    // A full-size portal overlaps every row. Android's spatial sort can then put a narrow
    // trigger before an earlier editor. Resume in sibling order outside the trigger.
    for (View child = anchor; child != root && child.getParent() instanceof ViewGroup parent;
        child = parent) {
      for (int i = parent.indexOfChild(child) + 1; i < parent.getChildCount(); i++) {
        controls.clear();
        parent.getChildAt(i).addFocusables(controls, View.FOCUS_FORWARD, View.FOCUSABLES_ALL);
        for (View control : controls) {
          if (stops.contains(control) && include.test(control)) return control;
        }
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
    TabFocusHandoff handoff = tabFocus;
    int handoffTag = triggerTag > 0 ? triggerTag : destinationTag;
    if (handoff != null && handoff.sourceTag == sourceTag && handoff.triggerTag == handoffTag) {
      stopWatchingTabFocus();
      if (!handoff.canMove(root, current)) return;
    } else if (current != null && current.getId() != sourceTag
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

  private void watchTabFocus(View root, View trigger, View source) {
    stopWatchingTabFocus();
    // The receiving scope outlives the popup whose focused row is about to detach.
    tabFocus = new TabFocusHandoff(root, trigger, source);
    scope.postDelayed(clearTabFocus, TAB_FOCUS_TIMEOUT_MS);
  }

  private void stopWatchingTabFocus() {
    if (tabFocus == null) return;
    tabFocus.detach();
    tabFocus = null;
    scope.removeCallbacks(clearTabFocus);
  }

  static final class TabFocusHandoff implements ViewTreeObserver.OnGlobalFocusChangeListener,
      ViewTreeObserver.OnWindowFocusChangeListener {
    private final View root;
    private final View source;
    private final ViewTreeObserver observer;
    final int triggerTag;
    final int sourceTag;
    private View fallback;
    private boolean sourceLostFocus;
    private boolean interrupted;

    TabFocusHandoff(View root, View trigger, View source) {
      this.root = root;
      this.source = source;
      triggerTag = trigger == null ? 0 : trigger.getId();
      sourceTag = source.getId();
      observer = root.getViewTreeObserver();
      observer.addOnGlobalFocusChangeListener(this);
      observer.addOnWindowFocusChangeListener(this);
    }

    @Override public void onGlobalFocusChanged(View previous, View current) {
      if (interrupted || current == source) return;
      // Android clears the focused child before assigning window focus after removal or hiding.
      // A focus move while the source is still eligible belongs to the caller.
      if (!sourceLostFocus && (previous == null || previous == source)
          && (!source.isAttachedToWindow() || !source.isShown() || !source.isFocusable())) {
        sourceLostFocus = true;
        fallback = current;
      } else {
        interrupted = true;
      }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
      if (!focused) interrupted = true;
    }

    boolean canMove(View commandRoot, View current) {
      return commandRoot == root && root.hasWindowFocus() && !interrupted
          && (current == source || current == fallback || current == null);
    }

    void detach() {
      if (!observer.isAlive()) return;
      observer.removeOnGlobalFocusChangeListener(this);
      observer.removeOnWindowFocusChangeListener(this);
    }
  }
}
