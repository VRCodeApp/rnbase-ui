package com.rnbaseui.keyboard;

import android.os.Build;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.views.textinput.ReactEditText;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** Keyboard visits to Toast viewports registered within a single mounted host. */
final class RnbaseToastKeyboard {
  static final String FOCUS_EVENT = "topToastScopeFocus";
  static final String HOVER_EVENT = "topToastScopeHover";
  private static final long CLOSE_HANDOFF_TIMEOUT_MS = 1000;

  private final RnbaseHardwareKeyScope host;
  private final ViewTreeObserver.OnGlobalFocusChangeListener focusListener = this::onFocusChanged;
  private final ViewTreeObserver.OnWindowFocusChangeListener windowFocusListener = focused -> {
    if (!focused) {
      clearCloseHandoff();
      clearMouseContact();
    }
  };
  private final Runnable expireCloseHandoff = this::clearCloseHandoff;
  private final Map<Integer, Viewport> viewports = new LinkedHashMap<>();
  private final int[] hoverTarget = new int[1];
  private boolean hoverEnabled;
  private int hoveredViewport;
  private ViewTreeObserver observer;
  private RnbaseViewKeyCapture touchCapture;
  private final Runnable onWindowTouch = this::clearMouseContact;
  private MousePress mousePress;
  private MouseRelease mouseRelease;
  private View entryView;
  private boolean entryFocusable;
  private boolean entryFocusableInTouchMode;
  private View origin;
  private View visitFocus;
  private CloseHandoff closeHandoff;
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
          Set<Integer> ending = new HashSet<>();
          ReadableArray endingTags = spec.hasKey("endingTags") ? spec.getArray("endingTags") : null;
          for (int j = 0; endingTags != null && j < endingTags.size(); j++) ending.add(endingTags.getInt(j));
          ReadableMap mouse = spec.hasKey("mouseOrigin") ? spec.getMap("mouseOrigin") : null;
          MouseOrigin mouseOrigin = mouse == null ? null : new MouseOrigin(
              mouse.getInt("buttonTag"), mouse.getInt("target"), mouse.getInt("pointer"),
              (long) mouse.getDouble("time"));
          viewports.put(spec.getInt("tag"),
              new Viewport(spec.getBoolean("active"), spec.getInt("firstTag"), ending, mouseOrigin));
        }
      }
    }
    if (!viewports.containsKey(hoveredViewport)) setHoveredViewport(0);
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
      observer.addOnWindowFocusChangeListener(windowFocusListener);
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) NoFocusKeys.attach(host);
      var context = (ThemedReactContext) host.getContext();
      touchCapture = RnbaseViewKeyCapture.observeTouch(host, context.getCurrentActivity(), onWindowTouch);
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
    setHoveredViewport(0);
    clearCloseHandoff();
    clearMouseContact();
    if (touchCapture != null) {
      touchCapture.stopObservingTouch(onWindowTouch);
      touchCapture = null;
    }
    if (observer != null) {
      if (observer.isAlive()) {
        observer.removeOnGlobalFocusChangeListener(focusListener);
        observer.removeOnWindowFocusChangeListener(windowFocusListener);
      }
      observer = null;
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) NoFocusKeys.detach(host);
    }
  }

  private void clearMouseContact() {
    mousePress = null;
    mouseRelease = null;
  }

  void setHoverEnabled(boolean enabled) {
    hoverEnabled = enabled;
    if (!enabled) setHoveredViewport(0);
  }

  // Older RN configurations omit public pointer events. Observe only physical hover
  // inside a registered viewport and keep normal Android child dispatch intact.
  boolean onHover(MotionEvent event) {
    if (!hoverEnabled || viewports.isEmpty() || ReactFeatureFlags.dispatchPointerEvents) return false;
    int tool = event.getToolType(0);
    boolean mouse = tool == MotionEvent.TOOL_TYPE_MOUSE && event.isFromSource(InputDevice.SOURCE_MOUSE);
    boolean pen = (tool == MotionEvent.TOOL_TYPE_STYLUS || tool == MotionEvent.TOOL_TYPE_ERASER)
        && event.isFromSource(InputDevice.SOURCE_STYLUS);
    if (!mouse && !pen) return false;
    switch (event.getActionMasked()) {
      case MotionEvent.ACTION_HOVER_EXIT -> {
        boolean hadHover = hoveredViewport != 0;
        setHoveredViewport(0);
        return hadHover;
      }
      case MotionEvent.ACTION_HOVER_ENTER, MotionEvent.ACTION_HOVER_MOVE -> {
        hoverTarget[0] = View.NO_ID;
        TouchTargetHelper.findTargetTagForTouch(event.getX(), event.getY(), host, hoverTarget);
        View viewport = viewportOf(host.findViewById(hoverTarget[0]));
        setHoveredViewport(viewport == null ? 0 : viewport.getId());
        return viewport != null;
      }
      default -> { return false; }
    }
  }

  private void setHoveredViewport(int tag) {
    if (tag == hoveredViewport) return;
    WritableMap state = Arguments.createMap();
    state.putInt("previousViewport", hoveredViewport);
    state.putInt("viewport", tag);
    hoveredViewport = tag;
    host.emitOnView(host, HOVER_EVENT, state);
  }

  void onTouch(MotionEvent event) {
    if (touchCapture == null || !event.isFromSource(InputDevice.SOURCE_MOUSE)
        || event.getPointerCount() != 1 || event.getToolType(0) != MotionEvent.TOOL_TYPE_MOUSE) return;
    int action = event.getActionMasked();
    if (action == MotionEvent.ACTION_DOWN && event.getButtonState() == MotionEvent.BUTTON_PRIMARY) {
      int target = TouchTargetHelper.findTargetTagForTouch(event.getX(), event.getY(), host);
      mousePress = new MousePress(target, event.getPointerId(0), event.getDeviceId(), event.getDownTime());
    } else if (action == MotionEvent.ACTION_UP && mousePress != null) {
      int target = TouchTargetHelper.findTargetTagForTouch(event.getX(), event.getY(), host);
      if (mousePress.equals(new MousePress(target, event.getPointerId(0), event.getDeviceId(), event.getDownTime()))) {
        mouseRelease = new MouseRelease(target, event.getPointerId(0), event.getEventTime());
      }
      mousePress = null;
    }
  }

  private View matchedMouseOrigin(View viewport) {
    MouseRelease release = mouseRelease;
    clearMouseContact();
    Viewport registration = viewports.get(viewport.getId());
    MouseOrigin saved = registration == null ? null : registration.mouseOrigin;
    if (saved == null || release == null || touchCapture == null || !touchCapture.isInstalled()
        || saved.target() != release.target() || saved.pointer() != release.pointer()
        || saved.time() != release.time()) return null;
    View button = host.findViewById(saved.buttonTag());
    if (!canFocus(button) || viewportOf(button) != null) return null;
    for (View hit = host.findViewById(release.target()); hit != null;
        hit = hit.getParent() instanceof View parent ? parent : null) {
      if (hit == button) return button;
    }
    return null;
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
    Viewport active = viewports.get(entryView.getId());
    if (focused == entryView) {
      return canFocus(origin) || (!backward && active != null && active.firstTag > 0);
    }
    View next = focused.focusSearch(backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD);
    return isEnding(next, active) || (canFocus(origin) && (next == entryView || viewportOf(next) != entryView));
  }

  private boolean isEnding(View view, Viewport viewport) {
    if (viewport == null || viewport.endingTags.isEmpty()) return false;
    for (View current = view; current != null && current != entryView;
        current = current.getParent() instanceof View parent ? parent : null) {
      if (viewport.endingTags.contains(current.getId())) return true;
    }
    return false;
  }

  private View skipEnding(View next, Viewport viewport, int direction) {
    Set<View> visited = new HashSet<>();
    while (isEnding(next, viewport)) {
      if (!visited.add(next)) return null;
      next = next.focusSearch(direction);
    }
    return next;
  }

  void apply(int tag, String key, boolean backward) {
    if (!host.hasWindowFocus()) return;
    // A window shortcut without a focused control is emitted on the scope itself.
    if (tag == host.getId()) {
      if ("F6".equals(key) && host.getRootView().findFocus() == null) {
        View active = firstActive();
        if (active != null) enter(active, matchedMouseOrigin(active));
      }
      return;
    }
    View focused = host.findFocus();
    if ("RestoreBeforeClose".equals(key)) {
      restoreBeforeClose(tag, focused);
      return;
    }
    if (focused == null || tag != focused.getId()) return;
    if ("F6".equals(key)) {
      View viewport = viewportOf(focused);
      if (viewport == null) {
        View active = firstActive();
        clearMouseContact();
        if (active != null) enter(active, focused);
      } else if (viewport == entryView) {
        restore();
      }
    } else if ("Tab".equals(key) && shouldRouteTab(focused, backward)) {
      Viewport active = viewports.get(entryView.getId());
      if (!backward && focused == entryView) {
        View first = active == null ? null : host.findViewById(active.firstTag);
        if (canFocus(first) && viewportOf(first) == entryView && requestFocus(first)) return;
      } else if (focused != entryView) {
        int direction = backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD;
        View next = focused.focusSearch(direction);
        if (isEnding(next, active)) {
          View target = skipEnding(next, active, direction);
          if (target != entryView && (viewportOf(target) == entryView || !canFocus(origin))
              && canFocus(target) && requestFocus(target)) return;
          if (!canFocus(origin)) return;
        }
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
    clearCloseHandoff();
    endVisit();
    if (from == null) leaveTouchModeWithoutFocus();
    entryView = target;
    origin = from;
    enteredWithoutFocus = from == null;
    entryFocusable = target.isFocusable();
    entryFocusableInTouchMode = target.isFocusableInTouchMode();
    target.setFocusableInTouchMode(true);
    if (!requestFocus(target)) endVisit();
  }

  // Leaving touch mode with nothing focused restores the window's default focus. A visit that
  // starts from nowhere would end at that control before it reached the viewport.
  private void leaveTouchModeWithoutFocus() {
    View root = host.getRootView();
    if (!(root instanceof ViewGroup group) || root.findFocus() != null || !root.isInTouchMode()) return;
    int descendantMode = group.getDescendantFocusability();
    group.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
    try {
      group.requestFocusFromTouch();
    } finally {
      group.setDescendantFocusability(descendantMode);
    }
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

  private void restoreBeforeClose(int tag, View focused) {
    if (focused != null && focused.getId() == tag && entryView != null && viewportOf(focused) == entryView) {
      restore();
    } else if (closeHandoff != null && closeHandoff.source.getId() == tag) {
      CloseHandoff handoff = closeHandoff;
      clearCloseHandoff();
      if (focused == handoff.fallback && !canFocus(handoff.source) && canFocus(handoff.origin)) {
        requestFocus(handoff.origin);
      }
    }
  }

  private void clearCloseHandoff() {
    closeHandoff = null;
    host.removeCallbacks(expireCloseHandoff);
  }

  private void endVisit() {
    View previous = entryView;
    entryView = null;
    origin = null;
    visitFocus = null;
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
    if (to != null) clearMouseContact();
    View fromViewport = viewportOf(from);
    View toViewport = viewportOf(to);
    if (closeHandoff != null && to != closeHandoff.fallback) clearCloseHandoff();
    if (entryView != null) {
      if (toViewport == entryView) {
        visitFocus = to;
      } else {
        // The closing commit can remove the focused toast before its return command reaches the window.
        // Remember a native fallback after removal, while focus chosen from a live host ends the visit.
        if (visitFocus != null && canFocus(origin) &&
            (from == null || (from == visitFocus && !canFocus(visitFocus)))) {
          closeHandoff = new CloseHandoff(visitFocus, origin, to);
          host.postDelayed(expireCloseHandoff, CLOSE_HANDOFF_TIMEOUT_MS);
        }
        endVisit();
      }
    }
    if (fromViewport == null && toViewport == null) return;

    WritableMap state = Arguments.createMap();
    state.putInt("previousViewport", fromViewport == null ? 0 : fromViewport.getId());
    state.putInt("viewport", toViewport == null ? 0 : toViewport.getId());
    state.putInt("focusedTag", to == null ? 0 : to.getId());
    host.emitOnView(host, FOCUS_EVENT, state);

  }

  private record CloseHandoff(View source, View origin, View fallback) {}
  private record MousePress(int target, int pointer, int device, long downTime) {}
  private record MouseRelease(int target, int pointer, long time) {}
  private record MouseOrigin(int buttonTag, int target, int pointer, long time) {}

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
    final Set<Integer> endingTags;
    final MouseOrigin mouseOrigin;

    Viewport(boolean active, int firstTag, Set<Integer> endingTags, MouseOrigin mouseOrigin) {
      this.active = active;
      this.firstTag = firstTag;
      this.endingTags = endingTags;
      this.mouseOrigin = mouseOrigin;
    }
  }
}
