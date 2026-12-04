package com.rnbaseui.keyboard;

import android.graphics.Rect;
import android.view.View;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.ArrayList;

/** Keeps the public adjustable Views out of sequential focus search when requested. */
public final class RnbaseSliderControlManager extends ReactViewManager {
  @Override public String getName() { return "RnbaseSliderControl"; }

  @Override public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new ReactViewGroup(context) {
      @Override public void addFocusables(ArrayList<View> views, int direction, int mode) {
        int start = views.size();
        super.addFocusables(views, direction, mode);
        if (direction == View.FOCUS_FORWARD || direction == View.FOCUS_BACKWARD) {
          for (int i = views.size() - 1; i >= start; i--) {
            View candidate = views.get(i);
            // A thumb focused explicitly is still the starting point for Tab.
            if (!candidate.isFocused() && RnbaseHardwareKeyScope.skipsSliderTab(candidate)) {
              views.remove(i);
            }
          }
        }
      }

      @Override protected boolean onRequestFocusInDescendants(int direction, Rect previous) {
        if (direction != View.FOCUS_DOWN || previous != null || getRootView().hasFocus()
            || !RnbaseHardwareKeyScope.hasSliderTabExclusion(this)) {
          return super.onRequestFocusInDescendants(direction, previous);
        }
        // When the window has no focused View, Android restores default focus
        // with FOCUS_DOWN instead of using FocusFinder's relative search.
        for (View candidate : getFocusables(View.FOCUS_FORWARD)) {
          if (candidate != this && candidate.requestFocus(direction, previous)) return true;
        }
        return false;
      }
    };
  }
}
