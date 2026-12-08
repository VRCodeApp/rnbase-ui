package com.rnbaseui.keyboard;

import android.util.SparseArray;
import android.view.View;
import android.view.ViewParent;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.scroll.ReactScrollView;
import java.util.ArrayList;
import java.util.List;

/**
 * Stops the page behind a popup from panning while a finger is on the popup's anchor.
 *
 * <p>Holding the JS responder is not enough on Android: an editor gives its parents their
 * intercept permission back on its first move. Turning scrolling off does not depend on the
 * touched view.
 */
public final class RnbaseScrollHold extends ReactContextBaseJavaModule {
  private final SparseArray<List<View>> holds = new SparseArray<>();

  public RnbaseScrollHold(ReactApplicationContext context) { super(context); }
  @Override public String getName() { return "RnbaseScrollHold"; }

  @ReactMethod
  public void hold(double viewTag) {
    int tag = (int) viewTag;
    UiThreadUtil.runOnUiThread(() -> {
      var manager = getReactApplicationContext().getFabricUIManager();
      if (manager == null || holds.get(tag) != null) return;
      try {
        View view = manager.resolveView(tag);
        if (view != null) holds.put(tag, disableAncestorScroll(view));
      } catch (IllegalViewOperationException removed) {
        // The anchor unmounted before the touch reached JavaScript.
      }
    });
  }

  @ReactMethod
  public void release(double viewTag) {
    int tag = (int) viewTag;
    UiThreadUtil.runOnUiThread(() -> {
      List<View> held = holds.get(tag);
      if (held == null) return;
      holds.remove(tag);
      restoreScroll(held);
    });
  }

  @Override public void invalidate() {
    UiThreadUtil.runOnUiThread(() -> {
      for (int index = 0; index < holds.size(); index++) restoreScroll(holds.valueAt(index));
      holds.clear();
    });
    super.invalidate();
  }

  /** Returns only the scroll views this call disabled, so an app's own lock survives release. */
  static List<View> disableAncestorScroll(View view) {
    List<View> disabled = new ArrayList<>();
    for (ViewParent parent = view.getParent(); parent != null; parent = parent.getParent()) {
      if (parent instanceof ReactScrollView scroll && scroll.getScrollEnabled()) {
        scroll.setScrollEnabled(false);
        disabled.add(scroll);
      } else if (parent instanceof ReactHorizontalScrollView scroll && scroll.getScrollEnabled()) {
        scroll.setScrollEnabled(false);
        disabled.add(scroll);
      }
    }
    return disabled;
  }

  static void restoreScroll(List<View> disabled) {
    for (View view : disabled) {
      if (view instanceof ReactScrollView scroll) scroll.setScrollEnabled(true);
      else if (view instanceof ReactHorizontalScrollView scroll) scroll.setScrollEnabled(true);
    }
  }
}
