package com.rnbaseui.keyboard;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewParent;
import android.view.Window;
import androidx.appcompat.view.WindowCallbackWrapper;
import com.facebook.react.ReactRootView;

/** Routes linked View keys that need to be delivered before generic ReactRootView dispatch. */
final class RnbaseViewKeyCapture extends WindowCallbackWrapper {
  private final Window window;
  private int registrations;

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
    capture.registrations++;
    return capture;
  }

  void detach() {
    if (--registrations == 0 && window.getCallback() == this) {
      window.setCallback(getWrapped());
    }
  }

  @Override public boolean dispatchKeyEvent(KeyEvent event) {
    return (registrations > 0 && RnbaseHardwareKeyScope.captureRegisteredKey(event, window.getCurrentFocus()))
        || super.dispatchKeyEvent(event);
  }
}
