package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import java.lang.reflect.Method;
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
public class ComboboxTabTest {
  private ActivityController<Activity> controller;
  private RnbaseHardwareKeyScope host;
  private RnbaseHardwareKeyScope scope;
  private ReactEditText input;
  private ReactViewGroup one;
  private ReactViewGroup two;
  private ReactViewGroup after;
  private ReactViewGroup popup;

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
    ThemedReactContext context = new ThemedReactContext(bridge, activity, "Combobox Tab", 1);
    host = new RnbaseHardwareKeyScope(context);
    LinearLayout underlay = new LinearLayout(activity);
    underlay.setOrientation(LinearLayout.VERTICAL);
    input = new ReactEditText(context);
    input.setId(View.generateViewId());
    input.setSingleLine(true);
    after = button(context);
    underlay.addView(input, 240, 45);
    underlay.addView(after, 240, 45);
    host.addView(underlay);

    scope = new RnbaseHardwareKeyScope(context);
    host.addView(scope);
    popup = new ReactViewGroup(context);
    popup.setId(View.generateViewId());
    scope.addView(popup);
    one = button(context);
    two = button(context);
    popup.addView(one);
    popup.addView(two);

    activity.setContentView(host);
    host.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    host.layout(0, 0, 360, 640);
    underlay.layout(0, 0, 360, 640);
    scope.layout(0, 96, 240, 186);
    popup.layout(0, 0, 240, 90);
    one.layout(0, 0, 240, 45);
    two.layout(0, 45, 240, 90);
    controller.windowFocusChanged(true);
    acceptEditor();
  }

  @After
  public void unmountHosts() {
    if (controller != null) controller.close();
  }

  @Test
  public void trappedComboboxFocusesOneThenTwoThenOne() {
    scope.dialogKeyboard.setMode("trap");
    scope.dialogKeyboard.focusInitial(one.getId(), false);
    assertSame(one, host.findFocus());
    assertFalse(input.isFocused());
    assertConsumedTab(10, 0, two);
    assertConsumedTab(20, 0, one);
    assertFalse(after.isFocused());
  }

  @Test
  public void nonmodalEditorCanTabToOneAndShiftTabBack() throws Exception {
    registerPopup();
    assertSame(input, host.findFocus());
    assertConsumedTab(10, 0, one);
    assertConsumedTab(20, KeyEvent.META_SHIFT_ON, input);
    assertConsumedTab(30, 0, one);
    // Within the popup, the intermediate Tab remains ordinary Android focus search.
    assertPlatformTab(40, two);
    assertConsumedTab(50, 0, after);
  }

  @Test
  public void unlinkedEditorHasTheOrdinaryAndroidDestination() {
    assertPlatformTab(10, after);
  }

  @Test
  public void modalEditorOutsideThePopupCanTabOutAfterEachOpening() {
    scope.dialogKeyboard.setMode("trap");
    one.setFocusable(false);
    two.setFocusable(false);
    assertPlatformTab(10, after);
    host.removeView(scope);
    assertSame(after, host.findFocus());
    host.addView(scope);
    acceptEditor();
    assertPlatformTab(20, after);
    host.removeView(scope);
    assertSame(after, host.findFocus());
  }

  @Test
  public void skipsDisabledPopupControlsAndDelegatesWhenNoneRemain() throws Exception {
    registerPopup();
    one.setEnabled(false);
    assertConsumedTab(20, 0, two);
    assertConsumedTab(30, KeyEvent.META_SHIFT_ON, input);
    two.setEnabled(false);
    assertPlatformTab(40, after);
  }

  @Test
  public void virtualOptionsKeepAccessibilityWhileRealPopupControlsTakeTab() throws Exception {
    registerPopup();
    var views = new com.facebook.react.views.view.ReactViewManager();
    views.setRole(one, "option");
    views.setAccessible(one, true);
    assertTrue(one.isFocusable());
    assertConsumedTab(10, 0, two);
    assertConsumedTab(20, KeyEvent.META_SHIFT_ON, input);
    views.setRole(two, "option");
    views.setAccessible(two, true);
    assertPlatformTab(30, after);
    assertTrue(one.isFocusable());
    assertTrue(two.isFocusable());
  }

  @Test
  public void modifiedTabLeavesTheFocusedEditorAlone() throws Exception {
    registerPopup();
    assertFalse(host.dispatchKeyEvent(tab(10, KeyEvent.ACTION_DOWN, KeyEvent.META_ALT_ON)));
    assertSame(input, host.findFocus());
  }

  @Test
  public void shiftTabFromAPopupEditorPassesItsTrigger() throws Exception {
    // A popup that holds its editor is bound to its trigger, which follows `after` here.
    ReactViewGroup trigger = appendTrigger();
    register(trigger);
    assertTrue(one.requestFocusFromTouch());
    assertConsumedTab(10, KeyEvent.META_SHIFT_ON, after);
  }

  @Test
  public void shiftTabFromAPopupEditorKeepsALeadingTrigger() throws Exception {
    ReactViewGroup trigger = button((ThemedReactContext) input.getContext());
    LinearLayout underlay = (LinearLayout) input.getParent();
    underlay.addView(trigger, 0, new LinearLayout.LayoutParams(240, 45));
    layoutUnderlay(underlay);
    register(trigger);
    assertTrue(one.requestFocusFromTouch());
    // Nothing precedes the trigger, so the popup items must not stand in for a preceding control.
    assertConsumedTab(10, KeyEvent.META_SHIFT_ON, trigger);
  }

  @Test
  public void setsAndClearsAccessibilityTraversalOnInternalDismissTargets() throws Exception {
    ReactViewGroup startDismiss = button((ThemedReactContext) input.getContext());
    ReactViewGroup endDismiss = button((ThemedReactContext) input.getContext());
    popup.addView(startDismiss, 0);
    scope.addView(endDismiss);

    RnbaseHardwareKeyScope startReg = new RnbaseHardwareKeyScope((ThemedReactContext) input.getContext());
    RnbaseHardwareKeyScope endReg = new RnbaseHardwareKeyScope((ThemedReactContext) input.getContext());
    popup.addView(startReg);
    scope.addView(endReg);

    RnbaseHardwareKeyScopeManager manager = new RnbaseHardwareKeyScopeManager();
    manager.setInputTag(startReg, startDismiss.getId());
    manager.setAccessibilityTraversalBeforeTag(startReg, input.getId());
    manager.setAccessibilityTraversalAfterTag(startReg, View.NO_ID);
    startReg.attachInput();

    manager.setInputTag(endReg, endDismiss.getId());
    manager.setAccessibilityTraversalBeforeTag(endReg, View.NO_ID);
    manager.setAccessibilityTraversalAfterTag(endReg, popup.getId());
    endReg.attachInput();

    assertEquals(input.getId(), startDismiss.getAccessibilityTraversalBefore());
    assertEquals(View.NO_ID, startDismiss.getAccessibilityTraversalAfter());
    assertEquals(View.NO_ID, endDismiss.getAccessibilityTraversalBefore());
    assertEquals(popup.getId(), endDismiss.getAccessibilityTraversalAfter());

    popup.removeView(startReg);
    scope.removeView(endReg);
    assertEquals(View.NO_ID, startDismiss.getAccessibilityTraversalBefore());
    assertEquals(View.NO_ID, endDismiss.getAccessibilityTraversalAfter());
  }

  private ReactViewGroup appendTrigger() {
    ReactViewGroup trigger = button((ThemedReactContext) input.getContext());
    LinearLayout underlay = (LinearLayout) input.getParent();
    underlay.addView(trigger, 240, 45);
    layoutUnderlay(underlay);
    return trigger;
  }

  private static void layoutUnderlay(LinearLayout underlay) {
    underlay.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    underlay.layout(0, 0, 360, 640);
    // ReactViewGroup does not measure itself in a plain LinearLayout.
    for (int index = 0; index < underlay.getChildCount(); index++) {
      underlay.getChildAt(index).layout(0, index * 45, 240, (index + 1) * 45);
    }
  }

  private void register(View key) throws Exception {
    Method setter = RnbaseHardwareKeyScopeManager.class.getMethod(
        "setComboboxTabBindings", ReactViewGroup.class, ReadableArray.class);
    setter.invoke(new RnbaseHardwareKeyScopeManager(), host, JavaOnlyArray.of(
        JavaOnlyMap.of("inputTag", key.getId(), "popupTag", popup.getId())));
  }

  private void registerPopup() throws Exception {
    // Use the real React prop setter so this same test compiles against the baseline tarball.
    Method setter;
    try {
      setter = RnbaseHardwareKeyScopeManager.class.getMethod(
          "setComboboxTabBindings", ReactViewGroup.class, ReadableArray.class);
    } catch (NoSuchMethodException baseline) {
      return;
    }
    setter.invoke(new RnbaseHardwareKeyScopeManager(), host, JavaOnlyArray.of(
        JavaOnlyMap.of("inputTag", input.getId(), "popupTag", popup.getId())));
  }

  private void acceptEditor() {
    input.requestFocusFromJS();
    assertSame(input, host.findFocus());
    assertTrue(input.hasWindowFocus());
  }

  private void assertConsumedTab(long time, int modifiers, View expected) {
    host.dispatchKeyEvent(tab(time, KeyEvent.ACTION_DOWN, modifiers));
    assertSame(expected, host.findFocus());
    assertTrue(host.dispatchKeyEvent(tab(time, KeyEvent.ACTION_UP, modifiers)));
    assertSame(expected, host.findFocus());
  }

  private void assertPlatformTab(long time, View expected) {
    View current = host.findFocus();
    assertFalse(host.dispatchKeyEvent(tab(time, KeyEvent.ACTION_DOWN, 0)));
    assertSame(current, host.findFocus());
    View destination = FocusFinder.getInstance().findNextFocus(host, current, View.FOCUS_FORWARD);
    assertSame(expected, destination);
    assertTrue(destination.requestFocusFromTouch());
    assertFalse(host.dispatchKeyEvent(tab(time, KeyEvent.ACTION_UP, 0)));
    assertSame(expected, host.findFocus());
  }

  private static KeyEvent tab(long time, int action, int modifiers) {
    return new KeyEvent(time, time, action, KeyEvent.KEYCODE_TAB, 0, modifiers);
  }

  private static ReactViewGroup button(ThemedReactContext context) {
    ReactViewGroup view = new ReactViewGroup(context);
    view.setId(View.generateViewId());
    view.setFocusable(true);
    view.setClickable(true);
    return view;
  }
}
