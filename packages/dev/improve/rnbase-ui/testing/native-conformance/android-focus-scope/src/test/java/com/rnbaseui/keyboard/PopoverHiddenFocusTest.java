package com.rnbaseui.keyboard;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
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
import java.time.Duration;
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
public class PopoverHiddenFocusTest {
  private ActivityController<Activity> controller;
  private LinearLayout root;
  private RnbaseHardwareKeyScope scope;
  private ReactViewGroup trigger;
  private ReactViewGroup popup;
  private ReactViewGroup hide;
  private ReactEditText editor;
  private ReactViewGroup outside;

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
    ThemedReactContext context = new ThemedReactContext(bridge, activity, "Popover", 1);
    root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.VERTICAL);
    trigger = button(context, 10);
    outside = button(context, 16);
    scope = new RnbaseHardwareKeyScope(context);
    popup = new ReactViewGroup(context);
    popup.setId(50);
    hide = button(context, 44);
    editor = new ReactEditText(context);
    popup.addView(hide);
    popup.addView(editor);
    scope.addView(popup);
    root.addView(trigger, 300, 60);
    root.addView(scope, 300, 120);
    root.addView(outside, 300, 60);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    popup.layout(0, 0, 300, 120);
    hide.layout(0, 0, 300, 60);
    editor.layout(0, 60, 300, 120);
    controller.windowFocusChanged(true);
  }

  @After
  public void unmount() {
    if (controller != null) controller.close();
  }

  @Test
  public void initializesAndRecoversStockHostsAfterLayout() {
    scope.popoverFocus.setPopupTag(popup.getId());
    scope.popoverFocus.focusInitial(popup.getId(), hide.getId());
    assertSame(hide, root.findFocus());
    assertFalse(popup.isFocusable());

    hide.layout(0, 0, 300, 60);
    advanceFrame();
    assertSame(hide, root.findFocus());

    hide.layout(0, 0, 0, 0);
    hide.setVisibility(View.INVISIBLE);
    assertFalse(hide.isFocused());
    assertTrue(hide.isAttachedToWindow());
    advanceFrame();
    assertSame(popup, root.findFocus());
    assertFalse(editor.isFocused());

    assertTrue(outside.requestFocusFromTouch());
    assertSame(outside, root.findFocus());
    assertFalse(popup.isFocusable());
    assertFalse(popup.isFocusableInTouchMode());
  }

  @Test
  public void replacesDefaultFocusWhenTheCommandArrivesBeforeTheScopeAttaches() {
    root.removeView(scope);
    // Fabric can run a view command ahead of the mount items that attach these views.
    scope.popoverFocus.focusInitial(popup.getId(), hide.getId());
    root.addView(scope, 1, new LinearLayout.LayoutParams(300, 120));
    scope.popoverFocus.setPopupTag(popup.getId());
    assertTrue(trigger.requestFocusFromTouch());
    advanceFrame();
    assertSame(hide, root.findFocus());
  }

  @Test
  public void focusesATargetThatMountsAfterTheCommand() {
    popup.removeView(hide);
    scope.popoverFocus.focusInitial(popup.getId(), hide.getId());
    assertTrue(trigger.requestFocusFromTouch());
    popup.addView(hide);
    hide.layout(0, 0, 300, 60);
    advanceFrame();
    assertSame(hide, root.findFocus());
  }

  @Test
  public void givesUpOnAnInitialTargetThatNeverMounts() {
    popup.removeView(hide);
    scope.popoverFocus.focusInitial(popup.getId(), hide.getId());
    assertTrue(trigger.requestFocusFromTouch());
    for (int frame = 0; frame < 5; frame++) advanceFrame();
    popup.addView(hide);
    hide.layout(0, 0, 300, 60);
    advanceFrame();
    assertSame(trigger, root.findFocus());
  }

  @Test
  public void keepsFocusThatReachedThePopupBeforeTheRetry() {
    popup.removeView(hide);
    scope.popoverFocus.focusInitial(popup.getId(), hide.getId());
    assertTrue(editor.requestFocusFromTouch());
    popup.addView(hide);
    hide.layout(0, 0, 300, 60);
    advanceFrame();
    assertSame(editor, root.findFocus());
  }

  @Test
  public void recoversAPressWhoseCommandArrivesBeforeTheButtonIsHidden() {
    // Touch mode leaves nothing focused once a press blurs the button.
    scope.popoverFocus.setPopupTag(popup.getId());
    assertNull(root.findFocus());
    scope.popoverFocus.recoverHiddenPress(popup.getId(), hide.getId());
    // Fabric can run a view command ahead of the mount items of the same frame.
    hide.setVisibility(View.INVISIBLE);
    advanceFrame();
    assertSame(popup, root.findFocus());
  }

  @Test
  public void givesUpOnAPressedButtonThatStaysVisible() {
    scope.popoverFocus.setPopupTag(popup.getId());
    scope.popoverFocus.recoverHiddenPress(popup.getId(), hide.getId());
    for (int frame = 0; frame < 5; frame++) advanceFrame();
    hide.setVisibility(View.INVISIBLE);
    advanceFrame();
    assertNull(root.findFocus());
  }

  @Test
  public void leavesAndroidFocusFallbackInPlaceWithoutTheRegistration() {
    assertTrue(hide.requestFocusFromTouch());
    hide.setVisibility(View.INVISIBLE);
    advanceFrame();
    assertSame(trigger, root.findFocus());
    assertFalse(popup.isFocusable());
  }

  @Test
  public void preservesAnIntentionalMoveWhileTheButtonIsVisible() {
    scope.popoverFocus.setPopupTag(popup.getId());
    assertTrue(hide.requestFocusFromTouch());
    assertTrue(outside.requestFocusFromTouch());
    hide.setVisibility(View.INVISIBLE);
    advanceFrame();
    assertSame(outside, root.findFocus());
  }

  @Test
  public void aFollowingFocusMoveSupersedesTheAutomaticFallback() {
    scope.popoverFocus.setPopupTag(popup.getId());
    assertTrue(hide.requestFocusFromTouch());
    hide.setVisibility(View.INVISIBLE);
    assertSame(trigger, root.findFocus());
    assertTrue(outside.requestFocusFromTouch());
    advanceFrame();
    assertSame(outside, root.findFocus());
  }

  @Test
  public void preservesTheFirstExplicitFocusWhenAndroidHadNoFallback() {
    scope.popoverFocus.setPopupTag(popup.getId());
    assertTrue(hide.requestFocusFromTouch());
    trigger.setFocusable(false);
    editor.setFocusable(false);
    outside.setFocusable(false);
    hide.setVisibility(View.INVISIBLE);
    assertNull(root.findFocus());
    outside.setFocusable(true);
    assertTrue(outside.requestFocusFromTouch());
    advanceFrame();
    assertSame(outside, root.findFocus());
  }

  private static void advanceFrame() {
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(50));
  }

  private static ReactViewGroup button(ThemedReactContext context, int id) {
    ReactViewGroup button = new ReactViewGroup(context);
    button.setId(id);
    button.setClickable(true);
    button.setFocusable(true);
    return button;
  }
}
