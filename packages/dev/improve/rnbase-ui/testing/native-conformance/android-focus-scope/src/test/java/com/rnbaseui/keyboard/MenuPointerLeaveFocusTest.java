package com.rnbaseui.keyboard;

import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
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

/** A mouse leaving a Menu row can return focus to the popup after focus has moved on. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
@LooperMode(LooperMode.Mode.PAUSED)
public class MenuPointerLeaveFocusTest {
  private ActivityController<Activity> controller;
  private LinearLayout root;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup popup;
  private ReactViewGroup item;
  private ReactViewGroup dialogButton;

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
    ThemedReactContext context = new ThemedReactContext(bridge, activity, "Menu", 1);
    root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.VERTICAL);
    scope = new RnbaseHardwareKeyScope(context);
    popup = focusable(context, 50);
    item = focusable(context, 20);
    popup.addView(item);
    scope.addView(popup);
    dialogButton = focusable(context, 30);
    root.addView(scope, 300, 120);
    root.addView(dialogButton, 300, 60);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    popup.layout(0, 0, 300, 120);
    item.layout(0, 0, 300, 40);
    controller.windowFocusChanged(true);
    scope.setMenuBindings(JavaOnlyArray.of(
        JavaOnlyMap.of("tag", popup.getId(), "keys", JavaOnlyArray.of())));
  }

  @After
  public void unmount() {
    if (controller != null) controller.close();
  }

  @Test
  public void movesTheFocusTheLeavingRowStillHolds() {
    assertTrue(item.requestFocus());
    leave();
    assertSame(popup, root.findFocus());
  }

  @Test
  public void keepsFocusThatAlreadyMovedOutOfTheRow() {
    assertTrue(dialogButton.requestFocus());
    leave();
    assertSame(dialogButton, root.findFocus());
  }

  private void leave() {
    new RnbaseHardwareKeyScopeManager().receiveCommand(
        scope, "focusMenuTargetFrom", JavaOnlyArray.of(item.getId(), popup.getId()));
  }

  private static ReactViewGroup focusable(ThemedReactContext context, int id) {
    ReactViewGroup view = new ReactViewGroup(context);
    view.setId(id);
    view.setFocusable(true);
    view.setFocusableInTouchMode(true);
    return view;
  }
}
