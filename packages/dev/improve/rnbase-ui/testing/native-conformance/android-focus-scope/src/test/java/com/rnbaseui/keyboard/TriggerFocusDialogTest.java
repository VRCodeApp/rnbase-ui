package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.app.Dialog;
import android.os.Looper;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ReactStylesDiffMap;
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
public class TriggerFocusDialogTest {
  private enum TabBinding { LEGACY, BOUNDARY, CONTROLLED, COMBINED }

  @Test public void menuForward() { verify(true, false, true); }
  @Test public void menuBackward() { verify(true, true, true); }
  @Test public void popoverForward() { verify(false, false, true); }
  @Test public void popoverBackward() { verify(false, true, true); }
  @Test public void menuWithUnrelatedAnchorUsesStockTraversal() { verify(true, true, false); }
  @Test public void popoverWithUnrelatedAnchorUsesStockTraversal() { verify(false, true, false); }

  @Test public void menuControlledBackwardKeepsTheDialogTrap() {
    verify(true, true, true, TabBinding.COMBINED);
  }

  @Test public void popoverControlledBackwardKeepsTheDialogTrap() {
    verify(false, true, true, TabBinding.COMBINED);
  }

  @Test public void popoverBoundaryBackwardKeepsTheDialogTrap() {
    verify(false, true, true, TabBinding.BOUNDARY);
  }

  @Test public void popoverWithOnlyControlledBindingKeepsTheDialogTrap() {
    verify(false, true, true, TabBinding.CONTROLLED);
  }

  @Test public void popoverWithUnrelatedControlledTriggerUsesStockTraversal() {
    verify(false, true, false, TabBinding.COMBINED);
  }

  @Test public void modalTabSkipsAControlExcludedFromKeyboardTraversal() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      ThemedReactContext context = new ThemedReactContext(
          new BridgeReactContext(activity), activity, "Modal Tab exclusion", 2);
      RnbaseHardwareKeyScopeManager manager = new RnbaseHardwareKeyScopeManager();
      RnbaseHardwareKeyScope host = scope(manager, context, 41);
      ReactViewGroup popup = new ReactViewGroup(context);
      popup.setId(43);
      ReactViewGroup first = button(context, 45, true, "Editor");
      ReactViewGroup excluded = button(context, 47, true, "Dismiss");
      ReactViewGroup last = button(context, 49, true, "Extra control");
      RnbaseHardwareKeyScope registration = scope(manager, context, 51);
      for (View view : new View[] {first, excluded, last, registration}) popup.addView(view);
      host.addView(popup);
      manager.setModalTabRoots(host, JavaOnlyArray.of(43));
      manager.setInputTag(registration, 47);
      manager.setSkipKeyboardTab(registration, true);
      activity.setContentView(host);
      controller.windowFocusChanged(true);
      shadowOf(Looper.getMainLooper()).idle();
      host.layout(0, 0, 240, 300);
      popup.layout(0, 0, 240, 144);
      first.layout(0, 0, 240, 48);
      excluded.layout(0, 48, 240, 96);
      last.layout(0, 96, 240, 144);
      assertTrue(first.requestFocus());
      Object viewRoot = ReflectionHelpers.callInstanceMethod(
          activity.getWindow().getDecorView(), "getViewRootImpl");
      dispatch(viewRoot, 200, KeyEvent.ACTION_DOWN, false);
      dispatch(viewRoot, 200, KeyEvent.ACTION_UP, false);
      assertSame(last, activity.getWindow().getDecorView().findFocus());
      dispatch(viewRoot, 300, KeyEvent.ACTION_DOWN, true);
      dispatch(viewRoot, 300, KeyEvent.ACTION_UP, true);
      assertSame(first, activity.getWindow().getDecorView().findFocus());
    }
  }

  private void verify(boolean menu, boolean backward, boolean matchingTrigger) {
    verify(menu, backward, matchingTrigger, TabBinding.LEGACY);
  }

  private void verify(boolean menu, boolean backward, boolean matchingTrigger, TabBinding binding) {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    var events = AndroidMenuTabBridgeTest.EventBridge.events;
    events.clear();

    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      ThemedReactContext context = new ThemedReactContext(
          new BridgeReactContext(activity), activity, "Nested trigger focus", 2);
      RnbaseHardwareKeyScopeManager manager = new RnbaseHardwareKeyScopeManager();
      LinearLayout app = new LinearLayout(activity);
      ReactViewGroup outside = button(context, 11, true, "Outside dialog");
      app.addView(outside, 200, 48);
      activity.setContentView(app);
      controller.windowFocusChanged(true);
      assertTrue(outside.requestFocus());
      assertTrue(outside.hasWindowFocus());

      Dialog dialog = new Dialog(activity);
      try {
        RnbaseHardwareKeyScope host = scope(manager, context, 21);
        RnbaseHardwareKeyScope parent = scope(manager, context, 23);
        RnbaseHardwareKeyScope triggerRegistration = scope(manager, context, 25);
        ReactViewGroup inside = button(context, 27, true, "Inside dialog");
        ReactViewGroup trigger = button(context, 29, false, "Toggle");
        assertTrue(trigger.isFocusable()); // Stock RN accessible Views still allow direct focus.
        RnbaseHardwareKeyScope popup = scope(manager, context, 31);
        ReactViewGroup popupHost = new ReactViewGroup(context);
        popupHost.setId(35);
        new ReactViewManager().setAccessible(popupHost, menu);
        ReactViewGroup child = button(context, 33, true, "Inside");

        manager.setDialogKeyboardMode(parent, "modal");
        host.addView(parent);
        parent.addView(backward ? trigger : inside);
        parent.addView(backward ? inside : trigger);
        if (menu) {
          parent.addView(triggerRegistration);
          manager.setInputTag(triggerRegistration, trigger.getId());
          manager.setMenuTrigger(triggerRegistration, true);
        }
        dialog.setContentView(host);
        dialog.show();
        controller.windowFocusChanged(false);
        shadowOf(Looper.getMainLooper()).idle();
        View decor = dialog.getWindow().getDecorView();
        Object viewRoot = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
        ReflectionHelpers.callInstanceMethod(viewRoot, "windowFocusChanged",
            ClassParameter.from(boolean.class, true));
        shadowOf(Looper.getMainLooper()).idle();
        layout(host, parent, triggerRegistration, inside, trigger, backward);
        assertTrue(inside.requestFocus());
        assertSame(inside, decor.findFocus());
        assertTrue(inside.hasWindowFocus());
        assertNotSame(outside.getRootView(), inside.getRootView());
        assertNull(decor.findViewById(outside.getId()));

        // PortalHost places the child entry beside the parent boundary in the same modal window.
        host.addView(popup);
        popup.addView(popupHost);
        popupHost.addView(child);
        int anchorTag = (matchingTrigger ? trigger : inside).getId();
        if (menu) {
          manager.setMenuBindings(popup, JavaOnlyArray.of(
              JavaOnlyMap.of("tag", popupHost.getId(), "keys", JavaOnlyArray.of("Tab")),
              JavaOnlyMap.of("tag", child.getId(), "keys", JavaOnlyArray.of("Tab"))));
          manager.setMenuTabAnchor(popup,
              JavaOnlyMap.of("tag", anchorTag, "backwardOnly", false));
        } else if (binding == TabBinding.LEGACY) {
          manager.setPopoverTabBindings(host, JavaOnlyArray.of(JavaOnlyMap.of(
              "id", 1, "popupTag", popupHost.getId(), "triggerTag", anchorTag)));
        }
        JavaOnlyArray bindings = JavaOnlyArray.of(JavaOnlyMap.of(
            "id", 1, "popupTag", popupHost.getId(), "triggerTag", anchorTag, "backwardOnly", menu));
        if (binding == TabBinding.BOUNDARY || binding == TabBinding.COMBINED) {
          manager.updateProperties(host,
              new ReactStylesDiffMap(JavaOnlyMap.of("popupTabBindings", bindings)));
        }
        if (binding == TabBinding.CONTROLLED || binding == TabBinding.COMBINED) {
          manager.updateProperties(host,
              new ReactStylesDiffMap(JavaOnlyMap.of("controlledPopupTabBindings", bindings)));
        }
        layout(host, parent, triggerRegistration, inside, trigger, backward);
        popup.layout(0, 96, 240, 144);
        popupHost.layout(0, 0, 240, 48);
        child.layout(0, 0, 240, 48);
        View origin = backward ? trigger : child;
        assertTrue(origin.requestFocus());
        assertSame(origin, decor.findFocus());

        dispatch(viewRoot, 100, KeyEvent.ACTION_DOWN, backward);
        if (menu && !backward) {
          assertEquals(1, events.size());
          assertSame(origin, decor.findFocus());
          WritableMap payload = events.get(0).internal_getEventData$ReactAndroid();
          assertEquals("Tab", payload.getString("key"));
          assertFalse(payload.getBoolean("shiftKey"));
          assertEquals(origin.getId(), payload.getInt("focusedTag"));
          assertEquals(inside.getId(), payload.getInt("menuTabTarget"));
          manager.receiveCommand(triggerRegistration, "focusMenuTabTarget",
              JavaOnlyArray.of(origin.getId(), inside.getId()));
        } else {
          assertTrue(events.isEmpty());
        }
        View destination = matchingTrigger ? inside : child;
        assertSame("Tab key down", destination, decor.findFocus());
        assertFalse(outside.hasWindowFocus());
        dispatch(viewRoot, 100, KeyEvent.ACTION_UP, backward);
        assertSame("Tab key up", destination, decor.findFocus());
        if (matchingTrigger) {
          host.removeView(popup);
          assertSame("after child unmount", inside, decor.findFocus());
          assertTrue(inside.hasWindowFocus());
        }
      } finally {
        dialog.dismiss();
        shadowOf(Looper.getMainLooper()).idle();
      }
      controller.windowFocusChanged(true);
      assertTrue(outside.requestFocusFromTouch());
      assertSame(outside, activity.getWindow().getDecorView().findFocus());
      assertTrue(outside.hasWindowFocus());
    }
  }

  private static void dispatch(Object viewRoot, long time, int action, boolean backward) {
    KeyEvent event = new KeyEvent(time, time, action, KeyEvent.KEYCODE_TAB, 0,
        backward ? KeyEvent.META_SHIFT_ON : 0, -1, 0, 0, InputDevice.SOURCE_KEYBOARD);
    ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchInputEvent",
        ClassParameter.from(InputEvent.class, event));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private static void layout(View host, View parent, View registration, View inside,
      View trigger, boolean backward) {
    host.layout(0, 0, 240, 300);
    parent.layout(0, 0, 240, 96);
    registration.layout(0, 0, 0, 0);
    (backward ? trigger : inside).layout(0, 0, 240, 48);
    (backward ? inside : trigger).layout(0, 48, 240, 96);
  }

  private static RnbaseHardwareKeyScope scope(RnbaseHardwareKeyScopeManager manager,
      ThemedReactContext context, int id) {
    RnbaseHardwareKeyScope result = (RnbaseHardwareKeyScope) manager.createViewInstance(context);
    result.setId(id);
    result.setFocusable(false);
    return result;
  }

  private static ReactViewGroup button(ThemedReactContext context, int id, boolean tabbable,
      String label) {
    ReactViewGroup result = new ReactViewGroup(context);
    ReactViewManager manager = new ReactViewManager();
    result.setContentDescription(label);
    result.setId(id);
    manager.setAccessible(result, true);
    manager.setFocusable(result, tabbable);
    return result;
  }
}
