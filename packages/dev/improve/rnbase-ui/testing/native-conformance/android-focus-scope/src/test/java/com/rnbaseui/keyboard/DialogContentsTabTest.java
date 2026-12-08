package com.rnbaseui.keyboard;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.textinput.ReactEditText;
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

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
@LooperMode(LooperMode.Mode.PAUSED)
public class DialogContentsTabTest {
  private ActivityController<Activity> controller;
  private LinearLayout root;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup popup;
  private ReactViewGroup before;
  private ReactEditText first;
  private ReactViewGroup second;
  private ReactViewGroup after;

  @Before
  public void mountHosts() {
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
    ThemedReactContext context = new ThemedReactContext(bridge, activity, "Dialog contents", 1);
    root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.VERTICAL);
    before = button(context, "Outside before");
    scope = new RnbaseHardwareKeyScope(context);
    popup = new ReactViewGroup(context);
    first = new ReactEditText(context);
    first.setSingleLine(true);
    second = button(context, "Second");
    after = button(context, "Outside after");

    // Use the mounted hierarchy with the layout-only ancestor already flattened.
    root.addView(before, 300, 80);
    root.addView(scope, 300, 160);
    scope.addView(popup);
    popup.addView(first);
    popup.addView(second);
    root.addView(after, 300, 80);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    popup.layout(0, 0, 300, 160);
    first.layout(0, 0, 300, 80);
    second.layout(0, 80, 300, 160);
    controller.windowFocusChanged(true);

    // The packed component requests this editor focus through TextInput.
    first.requestFocusFromJS();
    assertSame(first, root.findFocus());
    assertTrue(first.hasWindowFocus());
  }

  @After
  public void unmountHosts() {
    if (controller != null) controller.close();
  }

  @Test
  public void cyclesInsidePopupThroughTabTabShiftTab() {
    scope.dialogKeyboard.setMode("trap");
    assertTab(10, 0, second);
    assertTab(20, 0, first);
    assertFalse(before.isFocused());
    assertFalse(after.isFocused());
    assertTab(30, KeyEvent.META_SHIFT_ON, second);
    assertSame(second, popup.findFocus());
  }

  @Test
  public void ordinaryFocusOrderCanReachBothOutsideControlsWhenNonModal() {
    scope.dialogKeyboard.setMode(null);
    FocusFinder finder = FocusFinder.getInstance();
    assertSame(before, finder.findNextFocus(root, first, View.FOCUS_BACKWARD));
    assertTrue(second.requestFocus());
    assertSame(after, finder.findNextFocus(root, second, View.FOCUS_FORWARD));
    assertFalse(scope.dispatchKeyEvent(tab(10, KeyEvent.ACTION_DOWN, 0)));
    assertSame(second, root.findFocus());
  }

  @Test
  public void modalScopeTrapsTabInsidePopupWhenSharingWindow() {
    scope.dialogKeyboard.setMode("modal");
    assertTrue(second.requestFocus());
    assertTab(10, 0, first);
    assertTab(20, KeyEvent.META_SHIFT_ON, second);
    assertFalse(before.isFocused());
    assertFalse(after.isFocused());
  }

  private void assertTab(long down, int modifiers, View expected) {
    assertTrue(scope.dispatchKeyEvent(tab(down, KeyEvent.ACTION_DOWN, modifiers)));
    assertSame(expected, root.findFocus());
    assertTrue(scope.dispatchKeyEvent(tab(down, KeyEvent.ACTION_UP, modifiers)));
    assertSame(expected, root.findFocus());
  }

  private static KeyEvent tab(long down, int action, int modifiers) {
    return new KeyEvent(down, down, action, KeyEvent.KEYCODE_TAB, 0, modifiers);
  }

  private static ReactViewGroup button(ThemedReactContext context, String label) {
    ReactViewGroup host = new ReactViewGroup(context);
    host.setContentDescription(label);
    host.setFocusable(true);
    host.setClickable(true);
    return host;
  }
}
