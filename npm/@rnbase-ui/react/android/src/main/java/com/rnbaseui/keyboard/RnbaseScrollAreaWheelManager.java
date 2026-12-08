package com.rnbaseui.keyboard;

import android.os.Build;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.ViewParent;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.common.MapBuilder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.TouchTargetHelper;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventCategoryDef;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.scroll.ReactNestedScrollView;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/** Routes wheel ticks over an overlay track into its stock ScrollView. */
public final class RnbaseScrollAreaWheelManager extends ReactViewManager {
  private static final String WHEEL_EVENT = "topScrollAreaWheel";

  @Override public String getName() { return "RnbaseScrollAreaWheel"; }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new WheelRoot(context);
  }

  @ReactProp(name = "wheelTrackX")
  public void setTrackX(ReactViewGroup view, int tag) { ((WheelRoot) view).trackX = tag; }

  @ReactProp(name = "wheelTrackY")
  public void setTrackY(ReactViewGroup view, int tag) { ((WheelRoot) view).trackY = tag; }

  @ReactProp(name = "wheelViewportX")
  public void setViewportX(ReactViewGroup view, int tag) { ((WheelRoot) view).viewportX = tag; }

  @ReactProp(name = "wheelViewportY")
  public void setViewportY(ReactViewGroup view, int tag) { ((WheelRoot) view).viewportY = tag; }

  @ReactProp(name = "untabbableViewportX")
  public void setUntabbableX(ReactViewGroup view, int tag) { ((WheelRoot) view).untabbableX = tag; }

  @ReactProp(name = "untabbableViewportY")
  public void setUntabbableY(ReactViewGroup view, int tag) { ((WheelRoot) view).untabbableY = tag; }

  @Override
  public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
    Map<String, Object> inherited = super.getExportedCustomDirectEventTypeConstants();
    Map<String, Object> events = inherited == null ? new HashMap<>() : new HashMap<>(inherited);
    events.put(WHEEL_EVENT, MapBuilder.of("registrationName", "onScrollAreaWheel"));
    return events;
  }

  private static final class WheelRoot extends ReactViewGroup {
    private final ThemedReactContext context;
    private final int[] nativeTarget = new int[1];
    private int trackX;
    private int trackY;
    private int viewportX;
    private int viewportY;
    private int untabbableX;
    private int untabbableY;

    WheelRoot(ThemedReactContext context) {
      super(context);
      this.context = context;
    }

    // A stock ScrollView is a Tab stop even with nothing to scroll. Like tabIndex -1, this
    // removes it from sequential traversal and leaves explicit focus requests alone.
    @Override
    public void addFocusables(ArrayList<View> views, int direction, int mode) {
      int start = views.size();
      super.addFocusables(views, direction, mode);
      if (direction != View.FOCUS_FORWARD && direction != View.FOCUS_BACKWARD) return;
      for (int i = views.size() - 1; i >= start; i--) {
        View candidate = views.get(i);
        int tag = candidate.getId();
        // FocusFinder needs a focused viewport as the starting point of its next move.
        if (tag > 0 && (tag == untabbableX || tag == untabbableY) && !candidate.isFocused()) views.remove(i);
      }
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent event) {
      if (Build.VERSION.SDK_INT < 26 || event.getActionMasked() != MotionEvent.ACTION_SCROLL
          || !event.isFromSource(InputDevice.SOURCE_MOUSE) || (trackX <= 0 && trackY <= 0)
          || !context.hasActiveReactInstance()) {
        return super.dispatchGenericMotionEvent(event);
      }

      View track = findTrack(event);
      if (track == null) return super.dispatchGenericMotionEvent(event);
      int trackTag = track.getId();
      boolean horizontal = trackTag == trackX;
      int viewportTag = horizontal ? viewportX : viewportY;
      View viewport = viewportTag > 0 ? findViewById(viewportTag) : null;
      // Returning false here hands the tick to Android's ancestor dispatch. Calling super
      // would hit the viewport behind the overlay and let it handle the declined tick first.
      int modifiers = KeyEvent.normalizeMetaState(event.getMetaState());
      if ((modifiers & KeyEvent.META_CTRL_ON) != 0 || !canWheel(viewport, horizontal)) return false;

      int axis = horizontal ? MotionEvent.AXIS_HSCROLL : MotionEvent.AXIS_VSCROLL;
      float notch = event.getAxisValue(axis);
      if (!Float.isFinite(notch) || notch == 0) return false;
      ViewConfiguration configuration = ViewConfiguration.get(context);
      float factor = horizontal ? configuration.getScaledHorizontalScrollFactor()
          : configuration.getScaledVerticalScrollFactor();

      // Android's stock wheel defaults add HSCROLL and subtract VSCROLL. Using
      // the same signs lets an outward tick continue in the same direction at an edge.
      double delta = (horizontal ? notch : -notch) * (double) factor;
      int offset = horizontal ? viewport.getScrollX() : viewport.getScrollY();
      int extent = getExtent((ViewGroup) viewport, horizontal);
      if (extent == 0 || (offset <= 0 && delta < 0) || (offset >= extent && delta > 0)) return false;
      int target = (int) Math.max(0, Math.min(extent, Math.round(offset + delta)));
      if (target == offset) return false;

      int tag = getId();
      EventDispatcher dispatcher = UIManagerHelper.getEventDispatcherForReactTag(context, tag);
      if (dispatcher == null) return super.dispatchGenericMotionEvent(event);

      viewport.scrollTo(horizontal ? target : viewport.getScrollX(),
          horizontal ? viewport.getScrollY() : target);
      if ((horizontal ? viewport.getScrollX() : viewport.getScrollY()) == offset) return false;

      WritableMap payload = Arguments.createMap();
      payload.putBoolean("horizontal", horizontal);
      payload.putInt("trackTag", trackTag);
      payload.putInt("viewportTag", viewportTag);
      dispatcher.dispatchEvent(new WheelEvent(UIManagerHelper.getSurfaceId(this), tag, payload));
      return true;
    }

    private View findTrack(MotionEvent event) {
      nativeTarget[0] = 0;
      TouchTargetHelper.findTargetTagForTouch(event.getX(), event.getY(), this, nativeTarget);
      View view = nativeTarget[0] == 0 ? null : findViewById(nativeTarget[0]);
      while (view != null && view != this) {
        int tag = view.getId();
        if (tag > 0 && (tag == trackX || tag == trackY) && view.isShown()) return view;
        ViewParent parent = view.getParent();
        view = parent instanceof View ? (View) parent : null;
      }
      return null;
    }

    private static boolean canWheel(View viewport, boolean horizontal) {
      if (viewport == null || !viewport.isEnabled() || !viewport.isShown()) return false;
      if (horizontal) {
        return viewport instanceof ReactHorizontalScrollView
            && ((ReactHorizontalScrollView) viewport).getScrollEnabled();
      }
      if (viewport instanceof ReactScrollView) return ((ReactScrollView) viewport).getScrollEnabled();
      return viewport instanceof ReactNestedScrollView
          && ((ReactNestedScrollView) viewport).getScrollEnabled();
    }

    private static int getExtent(ViewGroup viewport, boolean horizontal) {
      View content = viewport.getChildAt(0);
      if (content == null) return 0;
      int viewportSize = horizontal
          ? viewport.getWidth() - viewport.getPaddingLeft() - viewport.getPaddingRight()
          : viewport.getHeight() - viewport.getPaddingTop() - viewport.getPaddingBottom();
      int contentSize = horizontal ? content.getWidth() : content.getHeight();
      return viewportSize > 0 ? Math.max(0, contentSize - viewportSize) : 0;
    }
  }

  private static final class WheelEvent extends Event<WheelEvent> {
    private final WritableMap data;

    WheelEvent(int surfaceId, int viewTag, WritableMap data) {
      super(surfaceId, viewTag);
      this.data = data;
    }

    @Override public String getEventName() { return WHEEL_EVENT; }
    @Override public boolean canCoalesce() { return false; }
    @Override public int getEventCategory() { return EventCategoryDef.DISCRETE; }
    @Override protected WritableMap getEventData() { return data; }
  }
}
