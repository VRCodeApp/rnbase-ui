package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.KeyEvent;
import android.view.View;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;

/** Arrow keys that would carry Android focus out of an open popup list. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
@LooperMode(LooperMode.Mode.PAUSED)
public class PopupListArrowTest {
  private static final int[] ARROWS = {KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_DPAD_RIGHT,
      KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN};
  private ActivityController<Activity> controller;
  private ThemedReactContext context;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup list;
  private View first;
  private View second;
  private View outside;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext bridge = new BridgeReactContext(activity) {
      @Override public <T extends NativeModule> T getNativeModule(Class<T> module) {
        return null;
      }
    };
    context = new ThemedReactContext(bridge, activity, "Select", 1);
    scope = new RnbaseHardwareKeyScope(context);
    activity.setContentView(scope);
    scope.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    scope.layout(0, 0, 360, 640);
    // Neighbors on every side of a two option list.
    add(scope, 11, 120, 0, 220, 40);
    outside = add(scope, 12, 240, 60, 340, 120);
    add(scope, 13, 0, 60, 100, 120);
    add(scope, 14, 120, 200, 220, 240);
    list = add(scope, 50, 120, 60, 220, 180);
    list.setFocusable(false);
    first = add(list, 51, 0, 0, 100, 60);
    second = add(list, 52, 0, 60, 100, 120);
    controller.windowFocusChanged(true);
  }

  @After
  public void unmount() {
    if (controller != null) controller.close();
  }

  private ReactViewGroup add(ReactViewGroup parent, int id, int left, int top, int right, int bottom) {
    ReactViewGroup view = new ReactViewGroup(context);
    view.setId(id);
    view.setFocusable(true);
    view.setFocusableInTouchMode(true);
    parent.addView(view);
    view.layout(left, top, right, bottom);
    return view;
  }

  private void register(Object... tags) {
    new RnbaseHardwareKeyScopeManager().setPopupArrowRoots(scope, JavaOnlyArray.of(tags));
  }

  /** Which of left, right, up and down the scope keeps from the window's focus search. */
  private String consumed(View focused, int meta) {
    assertTrue(focused.requestFocus());
    StringBuilder result = new StringBuilder();
    for (int code : ARROWS) {
      result.append(scope.dispatchKeyEvent(
          new KeyEvent(0, 0, KeyEvent.ACTION_DOWN, code, 0, meta)) ? '1' : '0');
      assertTrue(focused.isFocused());
    }
    return result.toString();
  }

  @Test
  public void keepsArrowsThatWouldLeaveTheRegisteredList() {
    register(list.getId());
    // The other option is a target inside the list, so the window may move there.
    assertEquals("1110", consumed(first, 0));
    assertEquals("1101", consumed(second, 0));
  }

  @Test
  public void leavesOtherViewsModifiersAndClosedListsToTheWindow() {
    assertEquals("0000", consumed(first, 0));
    register(list.getId());
    assertEquals("0000", consumed(outside, 0));
    assertEquals("0000", consumed(first, KeyEvent.META_CTRL_ON | KeyEvent.META_CTRL_LEFT_ON));
    register();
    assertEquals("0000", consumed(first, 0));
  }
}
