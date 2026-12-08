package com.rnbaseui.keyboard;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
@LooperMode(LooperMode.Mode.PAUSED)
public class DialogModalTabTrapTest {
  @Test
  public void singleButtonModalDialogInPortalHostKeepsFocusOnTabAndShiftTab() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      ThemedReactContext context = new ThemedReactContext(
          new BridgeReactContext(activity), activity, "Modal dialog trap", 1);
      RnbaseHardwareKeyScopeManager manager = new RnbaseHardwareKeyScopeManager();
      LinearLayout root = new LinearLayout(activity);
      root.setOrientation(LinearLayout.VERTICAL);

      ReactViewGroup outsideBefore = button(context, 10, "Outside before");
      RnbaseHardwareKeyScope dialogScope = scope(manager, context, 20);
      manager.setDialogKeyboardMode(dialogScope, "modal");
      ReactViewGroup backdrop = nonFocusableBackdrop(context, 21);
      ReactViewGroup close = button(context, 22, "Close");
      ReactViewGroup outsideAfter = button(context, 30, "Outside after");

      root.addView(outsideBefore, 200, 48);
      root.addView(dialogScope, 200, 200);
      dialogScope.addView(backdrop, 200, 200);
      dialogScope.addView(close, 200, 48);
      root.addView(outsideAfter, 200, 48);

      activity.setContentView(root);
      controller.windowFocusChanged(true);
      layoutVertical(root, outsideBefore, dialogScope, outsideAfter);
      backdrop.layout(0, 0, 200, 200);
      close.layout(0, 48, 200, 96);

      View decor = activity.getWindow().getDecorView();
      Object viewRoot = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(viewRoot, "ensureTouchMode",
          ClassParameter.from(boolean.class, false));

      assertTrue(close.requestFocus());
      assertSame(close, decor.findFocus());

      for (int i = 0; i < 3; i++) {
        sendTab(viewRoot, 100 + i * 10L, false);
        assertSame("Tab #" + (i + 1), close, decor.findFocus());
      }
      for (int i = 0; i < 3; i++) {
        sendTab(viewRoot, 200 + i * 10L, true);
        assertSame("Shift+Tab #" + (i + 1), close, decor.findFocus());
      }
      assertFalse(backdrop.isFocused());
      assertFalse(outsideBefore.isFocused());
      assertFalse(outsideAfter.isFocused());
    }
  }

  @Test
  public void modalDialogOpenedFromMenuNeverTabsIntoMenuItems() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    var events = AndroidMenuTabBridgeTest.EventBridge.events;
    events.clear();
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      ThemedReactContext context = new ThemedReactContext(
          new BridgeReactContext(activity), activity, "Menu dialog trap", 1);
      RnbaseHardwareKeyScopeManager manager = new RnbaseHardwareKeyScopeManager();
      RnbaseHardwareKeyScope portalHost = scope(manager, context, 1);

      ReactViewGroup menuTrigger = button(context, 10, "Open Menu");
      RnbaseHardwareKeyScope menuScope = scope(manager, context, 20);
      ReactViewGroup menuItem1 = button(context, 21, "Item 1");
      ReactViewGroup dialogTrigger = button(context, 22, "Open Dialog");
      ReactViewGroup menuItem2 = button(context, 23, "Item 2");
      manager.setMenuBindings(menuScope, JavaOnlyArray.of(
          JavaOnlyMap.of("tag", menuItem1.getId(), "keys", JavaOnlyArray.of("Tab")),
          JavaOnlyMap.of("tag", dialogTrigger.getId(), "keys", JavaOnlyArray.of("Tab")),
          JavaOnlyMap.of("tag", menuItem2.getId(), "keys", JavaOnlyArray.of("Tab"))));
      manager.setMenuTabAnchor(menuScope,
          JavaOnlyMap.of("tag", menuTrigger.getId(), "backwardOnly", false));

      RnbaseHardwareKeyScope dialogScope = scope(manager, context, 30);
      manager.setDialogKeyboardMode(dialogScope, "modal");
      ReactViewGroup backdrop = nonFocusableBackdrop(context, 31);
      ReactViewGroup first = button(context, 32, "First");
      ReactViewGroup second = button(context, 33, "Second");

      portalHost.addView(menuTrigger);
      portalHost.addView(menuScope);
      menuScope.addView(menuItem1);
      menuScope.addView(dialogTrigger);
      menuScope.addView(menuItem2);
      portalHost.addView(dialogScope);
      dialogScope.addView(backdrop);
      dialogScope.addView(first);
      dialogScope.addView(second);

      activity.setContentView(portalHost);
      controller.windowFocusChanged(true);
      portalHost.layout(0, 0, 320, 480);
      menuTrigger.layout(0, 0, 200, 48);
      menuScope.layout(0, 48, 200, 192);
      menuItem1.layout(0, 0, 200, 48);
      dialogTrigger.layout(0, 48, 200, 96);
      menuItem2.layout(0, 96, 200, 144);
      dialogScope.layout(0, 0, 320, 480);
      backdrop.layout(0, 0, 320, 480);
      first.layout(40, 120, 240, 168);
      second.layout(40, 176, 240, 224);

      View decor = activity.getWindow().getDecorView();
      Object viewRoot = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
      ReflectionHelpers.callInstanceMethod(viewRoot, "ensureTouchMode",
          ClassParameter.from(boolean.class, false));

      assertTrue(first.requestFocus());
      assertSame(first, decor.findFocus());

      sendTab(viewRoot, 100, false);
      assertSame(second, decor.findFocus());
      sendTab(viewRoot, 110, false);
      assertSame(first, decor.findFocus());
      sendTab(viewRoot, 120, true);
      assertSame(second, decor.findFocus());
      sendTab(viewRoot, 130, true);
      assertSame(first, decor.findFocus());
      assertTrue("Menu should receive no Tab events", events.isEmpty());
      assertFalse(backdrop.isFocused());
      assertFalse(menuItem1.isFocused());
      assertFalse(dialogTrigger.isFocused());
      assertFalse(menuItem2.isFocused());
      assertFalse(menuTrigger.isFocused());
    }
  }

  private static void sendTab(Object viewRoot, long time, boolean shift) {
    int meta = shift ? KeyEvent.META_SHIFT_ON : 0;
    for (int action : new int[] { KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP }) {
      KeyEvent event = new KeyEvent(time, time, action, KeyEvent.KEYCODE_TAB, 0, meta, -1, 0, 0,
          InputDevice.SOURCE_KEYBOARD);
      ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchInputEvent",
          ClassParameter.from(InputEvent.class, event));
      shadowOf(Looper.getMainLooper()).idle();
    }
  }

  private static void layoutVertical(View root, View... children) {
    root.measure(View.MeasureSpec.makeMeasureSpec(320, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(480, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 320, 480);
    int top = 0;
    for (View child : children) {
      int height = child.getLayoutParams().height;
      child.layout(0, top, 200, top + height);
      top += height;
    }
  }

  private static RnbaseHardwareKeyScope scope(RnbaseHardwareKeyScopeManager manager,
      ThemedReactContext context, int id) {
    RnbaseHardwareKeyScope result = (RnbaseHardwareKeyScope) manager.createViewInstance(context);
    result.setId(id);
    result.setFocusable(false);
    return result;
  }

  private static ReactViewGroup button(ThemedReactContext context, int id, String label) {
    ReactViewGroup result = new ReactViewGroup(context);
    ReactViewManager manager = new ReactViewManager();
    result.setContentDescription(label);
    result.setId(id);
    manager.setAccessible(result, true);
    manager.setFocusable(result, true);
    return result;
  }

  private static ReactViewGroup nonFocusableBackdrop(ThemedReactContext context, int id) {
    ReactViewGroup result = new ReactViewGroup(context);
    ReactViewManager manager = new ReactViewManager();
    result.setId(id);
    manager.setAccessible(result, false);
    manager.setFocusable(result, false);
    return result;
  }
}
