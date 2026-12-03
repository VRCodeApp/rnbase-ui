package com.rnbaseui.keyboard;

import android.os.Build;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.views.textinput.ReactEditText;
import java.util.LinkedHashMap;
import java.util.Map;

/** Keyboard visits to Toast viewports registered within a single mounted host. */
final class RnbaseToastKeyboard {
  static final String FOCUS_EVENT = "topToastScopeFocus";

  private final RnbaseHardwareKeyScope host;
  private final ViewTreeObserver.OnGlobalFocusChangeListener focusListener = this::onFocusChanged;
  private final Map<Integer, Viewport> viewports = new LinkedHashMap<>();
  private ViewTreeObserver observer;
  private View entryView;
  private boolean entryFocusable;
  private boolean entryFocusableInTouchMode;
  private View origin;
  private boolean enteredWithoutFocus;
  private long pressedAt;
  private int pressedCode;
  private int pressedDevice;
  private boolean pressedBackward;
  private boolean pressedWithoutFocus;

  RnbaseToastKeyboard(RnbaseHardwareKeyScope host) {
    this.host = host;
  }

  void setViewports(ReadableArray specs) {
    viewports.clear();
    if (specs != null) {
      for (int i = 0; i < specs.size(); i++) {
        ReadableMap spec = specs.getMap(i);
        if (spec != null) {
          viewports.put(spec.getInt("tag"), new Viewport(spec.getBoolean("active"), spec.getInt("firstTag")));
        }
      }
    }
    if (entryView != null) {
      Viewport current = viewports.get(entryView.getId());
      if (current == null || !current.active) {
        restore();
      }
    }
    attach();
  }

  void attach() {
    if (!viewports.isEmpty() && host.isAttachedToWindow() && observer == null) {
      observer = host.getViewTreeObserver();
      observer.addOnGlobalFocusChangeListener(focusListener);
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) NoFocusKeys.attach(host);
      onFocusChanged(null, host.findFocus());
    } else if (viewports.isEmpty()) {
      stopObserving();
    }
  }

  void detach() {
    stopObserving();
    endVisit();
    pressedCode = 0;
  }

  private void stopObserving() {
    if (observer != null) {
      if (observer.isAlive()) observer.removeOnGlobalFocusChangeListener(focusListener);
      observer = null;
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) NoFocusKeys.detach(host);
    }
  }

  boolean handle(KeyEvent event, View focused) {
    final int code = event.getKeyCode();
    if (viewports.isEmpty() || (code != KeyEvent.KEYCODE_F6 && code != KeyEvent.KEYCODE_TAB)
        || !host.hasWindowFocus() || (focused != null && !focused.isFocused())) {
      return false;
    }
    boolean tracked = pressedCode == code && pressedAt == event.getDownTime()
        && pressedDevice == event.getDeviceId() && pressedWithoutFocus == (focused == null);
    if (event.getAction() == KeyEvent.ACTION_DOWN) {
      if (tracked) return true;
      if (!canRoute(event, focused)) return false;
      pressedCode = code;
      pressedAt = event.getDownTime();
      pressedDevice = event.getDeviceId();
      pressedBackward = event.isShiftPressed();
      pressedWithoutFocus = focused == null;
      return true;
    }
    if (event.getAction() != KeyEvent.ACTION_UP || !tracked) return false;
    pressedCode = 0;
    // Shift can be released before Tab. The original chord determines its direction.
    if (!event.isCanceled() && (code == KeyEvent.KEYCODE_F6
        ? shouldRouteF6(focused)
        : shouldRouteTab(focused, pressedBackward))) {
      String key = code == KeyEvent.KEYCODE_F6 ? "F6" : "Tab";
      View eventTarget = focused == null ? host : focused;
      WritableMap data = Arguments.createMap();
      data.putInt("target", eventTarget.getId());
      data.putString("key", key);
      data.putString("code", key);
      data.putBoolean("shiftKey", pressedBackward);
      data.putBoolean("rnbaseToastKey", true);
      host.emitOnView(eventTarget, "topKeyDown", data);
    }
    return true;
  }

  private boolean canRoute(KeyEvent event, View focused) {
    if (event.getKeyCode() == KeyEvent.KEYCODE_F6) {
      return event.hasNoModifiers() && shouldRouteF6(focused);
    }
    return event.hasModifiers(KeyEvent.META_SHIFT_ON)
        ? shouldRouteTab(focused, true)
        : event.hasNoModifiers() && shouldRouteTab(focused, false);
  }

  private boolean shouldRouteF6(View focused) {
    if (focused == null) return host.getRootView().findFocus() == null && firstActive() != null;
    View viewport = viewportOf(focused);
    return viewport == null ? firstActive() != null
        : viewport == entryView && (enteredWithoutFocus || canFocus(origin));
  }

  private boolean shouldRouteTab(View focused, boolean backward) {
    if (entryView == null || viewportOf(focused) != entryView) return false;
    if (focused == entryView) {
      Viewport active = viewports.get(entryView.getId());
      return canFocus(origin) || (!backward && active != null && active.firstTag > 0);
    }
    if (!canFocus(origin)) return false;
    View next = focused.focusSearch(backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD);
    return next == entryView || viewportOf(next) != entryView;
  }

  void apply(int tag, String key, boolean backward) {
    if (!host.hasWindowFocus()) return;
    // A window shortcut without a focused control is emitted on the scope itself.
    if (tag == host.getId()) {
      if ("F6".equals(key) && host.getRootView().findFocus() == null) {
        View active = firstActive();
        if (active != null) enter(active, null);
      }
      return;
    }
    View focused = host.findFocus();
    if (focused == null || tag != focused.getId()) return;
    if ("RestoreBeforeClose".equals(key)) {
      if (entryView != null && viewportOf(focused) == entryView) restore();
    } else if ("F6".equals(key)) {
      View viewport = viewportOf(focused);
      if (viewport == null) {
        View active = firstActive();
        if (active != null) enter(active, focused);
      } else if (viewport == entryView) {
        restore();
      }
    } else if ("Tab".equals(key) && shouldRouteTab(focused, backward)) {
      if (!backward && focused == entryView) {
        Viewport active = viewports.get(entryView.getId());
        View first = active == null ? null : host.findViewById(active.firstTag);
        if (canFocus(first) && viewportOf(first) == entryView && requestFocus(first)) return;
      }
      restore();
    }
  }

  private View firstActive() {
    for (Map.Entry<Integer, Viewport> entry : viewports.entrySet()) {
      if (entry.getValue().active) {
        View viewport = host.findViewById(entry.getKey());
        if (viewport != null && viewport.isShown() && viewport.isEnabled()) return viewport;
      }
    }
    return null;
  }

  private void enter(View target, View from) {
    endVisit();
    entryView = target;
    origin = from;
    enteredWithoutFocus = from == null;
    entryFocusable = target.isFocusable();
    entryFocusableInTouchMode = target.isFocusableInTouchMode();
    target.setFocusableInTouchMode(true);
    if (!requestFocus(target)) endVisit();
  }

  private void restore() {
    View target = origin;
    View focused = host.findFocus();
    // A provider may be removed immediately before its updated registration is committed.
    if (entryView != null && (focused == entryView || viewportOf(focused) == entryView)) {
      if (enteredWithoutFocus) {
        // In keyboard mode Android may immediately refocus the first child on clearFocus().
        // Keep the window's children out of that search while the visit relinquishes focus.
        ViewGroup root = (ViewGroup) host.getRootView();
        int descendantMode = root.getDescendantFocusability();
        root.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
        try {
          focused.clearFocus();
        } finally {
          root.setDescendantFocusability(descendantMode);
        }
        return;
      }
      if (canFocus(target) && requestFocus(target)) {
        // The synchronous focus listener clears the visit on the transition.
        return;
      }
    }
    origin = null;
  }

  private void endVisit() {
    View previous = entryView;
    entryView = null;
    origin = null;
    enteredWithoutFocus = false;
    if (previous != null) {
      previous.setFocusableInTouchMode(entryFocusableInTouchMode);
      previous.setFocusable(entryFocusable);
    }
  }

  private boolean canFocus(View view) {
    if (view == null || !view.isAttachedToWindow() || !view.isShown()
        || !view.isEnabled() || !view.isFocusable() || !contains(view)) return false;
    for (ViewParent parent = view.getParent(); parent instanceof ViewGroup; parent = parent.getParent()) {
      if (((ViewGroup) parent).getDescendantFocusability() == ViewGroup.FOCUS_BLOCK_DESCENDANTS) return false;
    }
    return true;
  }

  private static boolean requestFocus(View target) {
    if (target instanceof ReactEditText) {
      ((ReactEditText) target).requestFocusFromJS();
    } else if (target instanceof ViewGroup) {
      ViewGroup group = (ViewGroup) target;
      int descendantMode = group.getDescendantFocusability();
      group.setDescendantFocusability(ViewGroup.FOCUS_BEFORE_DESCENDANTS);
      group.requestFocusFromTouch();
      group.setDescendantFocusability(descendantMode);
    } else {
      target.requestFocusFromTouch();
    }
    return target.isFocused();
  }

  private void onFocusChanged(View from, View to) {
    View fromViewport = viewportOf(from);
    View toViewport = viewportOf(to);
    if (entryView != null && toViewport != entryView) endVisit();
    if (fromViewport == null && toViewport == null) return;

    WritableMap state = Arguments.createMap();
    state.putInt("previousViewport", fromViewport == null ? 0 : fromViewport.getId());
    state.putInt("viewport", toViewport == null ? 0 : toViewport.getId());
    state.putInt("focusedTag", to == null ? 0 : to.getId());
    host.emitOnView(host, FOCUS_EVENT, state);

  }

  private boolean contains(View view) {
    for (ViewParent parent = view.getParent(); parent instanceof View; parent = parent.getParent()) {
      if (parent == host) return true;
    }
    return false;
  }

  private View viewportOf(View view) {
    if (view == null || !contains(view)) return null;
    for (View current = view; current != host && current != null; ) {
      if (viewports.containsKey(current.getId())) return current;
      ViewParent parent = current.getParent();
      current = parent instanceof View ? (View) parent : null;
    }
    return null;
  }

  // Android dispatches to the focused branch first. An unhandled listener can receive F6
  // when the window has focus but no View in it does, without wrapping the Window callback.
  @android.annotation.TargetApi(Build.VERSION_CODES.P)
  private static final class NoFocusKeys {
    private static final View.OnUnhandledKeyEventListener listener = (view, event) ->
        event.getKeyCode() == KeyEvent.KEYCODE_F6
            && ((RnbaseHardwareKeyScope) view).toastKeyboard.handle(event, null);

    static void attach(RnbaseHardwareKeyScope host) {
      host.addOnUnhandledKeyEventListener(listener);
    }

    static void detach(RnbaseHardwareKeyScope host) {
      host.removeOnUnhandledKeyEventListener(listener);
    }
  }

  private static final class Viewport {
    final boolean active;
    final int firstTag;

    Viewport(boolean active, int firstTag) {
      this.active = active;
      this.firstTag = firstTag;
    }
  }
}
