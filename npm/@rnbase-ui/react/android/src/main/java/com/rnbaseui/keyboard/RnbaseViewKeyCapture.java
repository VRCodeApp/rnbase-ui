package com.rnbaseui.keyboard;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewParent;
import android.view.Window;
import androidx.appcompat.view.WindowCallbackWrapper;
import com.facebook.react.ReactRootView;
import java.util.LinkedHashSet;
import java.util.Set;

/** Routes linked View keys that need to be delivered before generic ReactRootView dispatch. */
final class RnbaseViewKeyCapture extends WindowCallbackWrapper {
  private final Window window;
  private int registrations;
  private final Set<Runnable> touchObservers = new LinkedHashSet<>();
  private RnbaseHardwareKeyScope unfocusedEscapeHost;

  private RnbaseViewKeyCapture(Window window, Window.Callback callback) {
    super(callback);
    this.window = window;
  }

  static boolean hasReactRoot(View target) {
    for (ViewParent parent = target.getParent(); parent != null; parent = parent.getParent()) {
      if (parent instanceof ReactRootView) return true;
    }
    return false;
  }

  static RnbaseViewKeyCapture attach(View target, Activity activity) {
    RnbaseViewKeyCapture capture = install(target, activity);
    if (capture != null) capture.registrations++;
    return capture;
  }

  static RnbaseViewKeyCapture observeTouch(View target, Activity activity, Runnable observer) {
    RnbaseViewKeyCapture capture = install(target, activity);
    if (capture != null) capture.touchObservers.add(observer);
    return capture;
  }

  static RnbaseViewKeyCapture attachUnfocusedEscape(RnbaseHardwareKeyScope host, Activity activity) {
    RnbaseViewKeyCapture capture = install(host, activity);
    if (capture != null) capture.unfocusedEscapeHost = host;
    return capture;
  }

  private static RnbaseViewKeyCapture install(View target, Activity activity) {
    if (!hasReactRoot(target)) return null;
    if (activity == null) {
      for (Context context = target.getContext(); context instanceof ContextWrapper;
          context = ((ContextWrapper) context).getBaseContext()) {
        if (context instanceof Activity owner) {
          activity = owner;
          break;
        }
      }
    }
    Window window = activity == null ? null : activity.getWindow();
    if (window == null || window.peekDecorView() != target.getRootView()) return null;
    Window.Callback callback = window.getCallback();
    if (callback == null) return null;
    RnbaseViewKeyCapture capture;
    if (callback instanceof RnbaseViewKeyCapture existing) {
      capture = existing;
    } else {
      capture = new RnbaseViewKeyCapture(window, callback);
      window.setCallback(capture);
    }
    return capture;
  }

  void detach() {
    registrations--;
    removeIfUnused();
  }

  void stopObservingTouch(Runnable observer) {
    touchObservers.remove(observer);
    removeIfUnused();
  }

  void detachUnfocusedEscape(RnbaseHardwareKeyScope host) {
    if (unfocusedEscapeHost == host) unfocusedEscapeHost = null;
    removeIfUnused();
  }

  boolean isInstalled() {
    return window.getCallback() == this;
  }

  private void removeIfUnused() {
    if (registrations == 0 && touchObservers.isEmpty() && unfocusedEscapeHost == null && isInstalled()) {
      window.setCallback(getWrapped());
    }
  }

  @Override public boolean dispatchTouchEvent(MotionEvent event) {
    if (event.getActionMasked() == MotionEvent.ACTION_DOWN
        || event.getActionMasked() == MotionEvent.ACTION_POINTER_DOWN
        || event.getActionMasked() == MotionEvent.ACTION_CANCEL) {
      for (Runnable observer : touchObservers) observer.run();
    }
    return super.dispatchTouchEvent(event);
  }

  @Override public boolean dispatchKeyEvent(KeyEvent event) {
    View focus = window.getCurrentFocus();
    if (registrations > 0 && RnbaseHardwareKeyScope.captureRegisteredKey(event, focus)) return true;
    RnbaseHardwareKeyScope escapeHost = unfocusedEscapeHost;
    boolean handled = super.dispatchKeyEvent(event);
    if (escapeHost != null && escapeHost == unfocusedEscapeHost
        && event.getKeyCode() == KeyEvent.KEYCODE_ESCAPE) {
      // Observe the app's unhandled Window press. The JS close decision arrives asynchronously.
      escapeHost.observeUnfocusedEscape(event,
          !handled && focus == null && window.getCurrentFocus() == null);
    }
    return handled;
  }
}
