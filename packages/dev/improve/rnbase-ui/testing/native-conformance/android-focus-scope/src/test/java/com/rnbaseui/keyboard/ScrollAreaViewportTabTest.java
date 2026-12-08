package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.view.ReactViewGroup;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi")
public class ScrollAreaViewportTabTest {
  private static final int BEFORE = 11;
  private static final int VERTICAL = 13;
  private static final int HORIZONTAL = 15;
  private static final int AFTER = 17;

  @Test public void stockViewportsAreTabStops() {
    assertEquals("13,15,17,11", walk(0, 0, false));
  }

  @Test public void excludedViewportsLeaveTheTabOrder() {
    assertEquals("15,17,11,15", walk(0, VERTICAL, false));
    assertEquals("13,17,11,13", walk(HORIZONTAL, 0, false));
    assertEquals("17,11,17,11", walk(HORIZONTAL, VERTICAL, false));
    assertEquals("17,11,17,11", walk(HORIZONTAL, VERTICAL, true));
  }

  @Test public void aFocusedViewportStillTabsOnward() {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Screen screen = new Screen(controller.get(), HORIZONTAL, VERTICAL);
      controller.setup().visible();
      screen.show(controller.get());
      controller.windowFocusChanged(true);
      assertTrue(screen.root.findViewById(VERTICAL).requestFocus());
      assertEquals(AFTER, screen.tab(controller.get(), false));
    }
  }

  private static String walk(int untabbableX, int untabbableY, boolean backward) {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Screen screen = new Screen(controller.get(), untabbableX, untabbableY);
      controller.setup().visible();
      screen.show(controller.get());
      controller.windowFocusChanged(true);
      assertTrue(screen.root.findViewById(BEFORE).requestFocus());
      StringBuilder stops = new StringBuilder();
      for (int i = 0; i < 4; i++) {
        if (i > 0) stops.append(',');
        stops.append(screen.tab(controller.get(), backward));
      }
      return stops.toString();
    }
  }

  private static final class Screen {
    final ReactViewGroup root;
    private final ReactViewGroup wheel;

    Screen(Activity activity, int untabbableX, int untabbableY) {
      ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var context = new ThemedReactContext(new BridgeReactContext(activity), activity, "ScrollAreaTab", 1);
      var manager = new RnbaseScrollAreaWheelManager();
      wheel = manager.createViewInstance(context);
      manager.setUntabbableX(wheel, untabbableX);
      manager.setUntabbableY(wheel, untabbableY);
      root = new ReactViewGroup(context);
      add(root, stop(context, BEFORE), 0);
      add(wheel, new ReactScrollView(context), VERTICAL, 0);
      add(wheel, new ReactHorizontalScrollView(context), HORIZONTAL, 100);
      root.addView(wheel);
      wheel.layout(0, 100, 200, 300);
      add(root, stop(context, AFTER), 400);
    }

    private static View stop(ThemedReactContext context, int id) {
      View view = new View(context);
      view.setFocusable(true);
      view.setId(id);
      return view;
    }

    private static void add(ViewGroup parent, View child, int top) {
      parent.addView(child);
      child.layout(0, top, 200, top + 80);
    }

    private static void add(ViewGroup parent, View child, int id, int top) {
      child.setId(id);
      add(parent, child, top);
    }

    void show(Activity activity) {
      activity.setContentView(root, new ViewGroup.LayoutParams(400, 720));
      shadowOf(Looper.getMainLooper()).idle();
      Object window = ReflectionHelpers.callInstanceMethod(activity.getWindow().getDecorView(), "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(window, "ensureTouchMode", ClassParameter.from(boolean.class, false));
    }

    int tab(Activity activity, boolean backward) {
      View decor = activity.getWindow().getDecorView();
      Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      long now = SystemClock.uptimeMillis();
      int modifiers = backward ? KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON : 0;
      for (int action : new int[] { KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP }) {
        KeyEvent key = new KeyEvent(now, now, action, KeyEvent.KEYCODE_TAB, 0, modifiers, 1, 0, 0,
            InputDevice.SOURCE_KEYBOARD);
        ReflectionHelpers.callInstanceMethod(window, "dispatchInputEvent", ClassParameter.from(InputEvent.class, key));
        shadowOf(Looper.getMainLooper()).idle();
      }
      View focused = decor.findFocus();
      return focused == null ? View.NO_ID : focused.getId();
    }
  }
}
