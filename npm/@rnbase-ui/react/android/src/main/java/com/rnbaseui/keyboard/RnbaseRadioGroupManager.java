package com.rnbaseui.keyboard;

import android.view.View;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.ArrayList;

/** Keeps all radios reachable by arrows and exposes the roving radio to sequential traversal. */
public final class RnbaseRadioGroupManager extends ReactViewManager {
  @Override public String getName() { return "RnbaseRadioGroup"; }

  @Override public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new ReactViewGroup(context) {
      @Override public void addFocusables(ArrayList<View> views, int direction, int mode) {
        int start = views.size();
        super.addFocusables(views, direction, mode);
        if (direction == View.FOCUS_FORWARD || direction == View.FOCUS_BACKWARD) {
          for (int i = views.size() - 1; i >= start; i--) {
            if (RnbaseHardwareKeyScope.skipsRadioTab(views.get(i))) views.remove(i);
          }
        }
      }
    };
  }
}
