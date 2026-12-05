package com.rnbaseui.keyboard;

import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import com.facebook.react.views.textinput.ReactEditText;
import java.lang.ref.WeakReference;
import java.util.WeakHashMap;

/** Records the View that owned window focus before a ContextMenu's secondary press. */
final class RnbaseContextMenuFocus {
  private final ViewGroup host;
  private final WeakHashMap<View, OpeningFocus> origins = new WeakHashMap<>();
  private final ViewTreeObserver.OnTouchModeChangeListener touchListener = this::onTouchModeChanged;
  private final Runnable clearTouchModeFocus = () -> focusBeforeTouchMode = null;
  private final Runnable clearHandoff = this::clearTabHandoff;
  private ViewTreeObserver observer;
  private View focusBeforeTouchMode;
  private WeakReference<View> secondaryPressOrigin;
  private long secondaryPressTime = -1;
  private RnbaseMenuKeyboard.TabFocusHandoff tabHandoff;
  private WeakReference<View> returnOrigin;
  private int closingPopupTag;

  private record OpeningFocus(long time, WeakReference<View> origin) {}

  RnbaseContextMenuFocus(ViewGroup host) {
    this.host = host;
  }

  void attach() {
    if (observer != null || !host.isAttachedToWindow()) return;
    observer = host.getViewTreeObserver();
    observer.addOnTouchModeChangeListener(touchListener);
  }

  void detach() {
    if (observer != null && observer.isAlive()) observer.removeOnTouchModeChangeListener(touchListener);
    observer = null;
    host.removeCallbacks(clearTouchModeFocus);
    focusBeforeTouchMode = null;
    secondaryPressOrigin = null;
    secondaryPressTime = -1;
    origins.clear();
    clearTabHandoff();
  }

  private void onTouchModeChanged(boolean inTouchMode) {
    // ViewRootImpl notifies the window before clearing its keyboard-focused View.
    focusBeforeTouchMode = inTouchMode ? host.getRootView().findFocus() : null;
    host.removeCallbacks(clearTouchModeFocus);
    host.post(clearTouchModeFocus);
  }

  void onTouch(MotionEvent event) {
    if (event.getActionMasked() != MotionEvent.ACTION_DOWN) return;
    boolean secondary = event.getToolType(0) == MotionEvent.TOOL_TYPE_MOUSE
        && (event.getButtonState() & MotionEvent.BUTTON_SECONDARY) != 0;
    View current = host.getRootView().findFocus();
    secondaryPressOrigin = secondary ? new WeakReference<>(current != null ? current : focusBeforeTouchMode) : null;
    secondaryPressTime = secondary ? event.getEventTime() : -1;
    focusBeforeTouchMode = null;
  }

  void focusPopup(int popupTag, int targetTag, long eventTime) {
    View popup = host.findViewById(popupTag);
    View target = host.findViewById(targetTag);
    if (popup == null || !host.hasWindowFocus() || !eligible(target) || !contains(popup, target)) return;
    OpeningFocus opening = origins.get(popup);
    if (opening == null || opening.time != eventTime) {
      boolean captured = secondaryPressTime == eventTime;
      View original = captured && secondaryPressOrigin != null ? secondaryPressOrigin.get() : null;
      origins.put(popup, new OpeningFocus(eventTime,
          new WeakReference<>(original != null && !contains(popup, original) ? original : null)));
      if (captured) {
        secondaryPressOrigin = null;
        secondaryPressTime = -1;
      }
    }
    RnbaseHardwareKeyScope.requestMouseFocus(target);
  }

  void beginTabClose(View source, int popupTag) {
    clearTabHandoff();
    View popup = host.findViewById(popupTag);
    if (popup == null || !contains(popup, source)) return;
    closingPopupTag = popupTag;
    OpeningFocus opening = origins.get(popup);
    returnOrigin = opening == null ? null : opening.origin;
    tabHandoff = new RnbaseMenuKeyboard.TabFocusHandoff(host.getRootView(), null, source);
    host.postDelayed(clearHandoff, RnbaseMenuKeyboard.TAB_FOCUS_TIMEOUT_MS);
  }

  void restoreAfterTab(int popupTag, int explicitTag) {
    if (tabHandoff == null || popupTag != closingPopupTag) return;
    View root = host.getRootView();
    boolean ownsFocus = tabHandoff.canMove(root, root.findFocus());
    View target = explicitTag > 0 ? root.findViewById(explicitTag) : returnOrigin == null ? null : returnOrigin.get();
    clearTabHandoff();
    if (!ownsFocus || !eligible(target) || root.findViewById(target.getId()) != target) return;
    if (target instanceof ReactEditText editor) editor.requestFocusFromJS();
    else RnbaseHardwareKeyScope.requestMouseFocus(target);
  }

  private void clearTabHandoff() {
    if (tabHandoff != null) tabHandoff.detach();
    tabHandoff = null;
    returnOrigin = null;
    closingPopupTag = 0;
    host.removeCallbacks(clearHandoff);
  }

  private static boolean eligible(View view) {
    return view != null && view.isAttachedToWindow() && view.isShown() && view.isEnabled() && view.isFocusable();
  }

  private static boolean contains(View container, View view) {
    for (View current = view; current != null;
        current = current.getParent() instanceof View parent ? parent : null) {
      if (current == container) return true;
    }
    return false;
  }
}
