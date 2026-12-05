package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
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
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsDefaults;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import org.junit.After;
import org.junit.Assume;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;
import org.robolectric.util.ReflectionHelpers;
import org.robolectric.util.ReflectionHelpers.ClassParameter;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    SliderHardwareKeyTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class SliderHardwareKeyTest {
  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge {
    static final List<Event<?>> events = new ArrayList<>();
    static boolean available;

    private static final EventDispatcher dispatcher =
        (EventDispatcher) Proxy.newProxyInstance(EventDispatcher.class.getClassLoader(),
            new Class<?>[] { EventDispatcher.class }, (proxy, method, args) -> {
              if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
              return null;
            });

    @Implementation
    protected static EventDispatcher getEventDispatcherForReactTag(ReactContext context, int tag) {
      return available ? dispatcher : null;
    }

    @Implementation
    protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return available ? dispatcher : null;
    }

    @Implementation
    protected static UIManager getUIManager(ReactContext context, int type) {
      return (UIManager) Proxy.newProxyInstance(UIManager.class.getClassLoader(),
          new Class<?>[] { UIManager.class }, (proxy, method, args) ->
              method.getName().equals("getEventDispatcher") ? dispatcher : null);
    }
  }

  private ActivityController<Activity> controller;
  private Activity activity;
  private ThemedReactContext react;
  private LinearLayout root;
  private ReactViewGroup first, second, outside;
  private RnbaseHardwareKeyScope outerScope;
  private ReactViewManager views;
  private RnbaseHardwareKeyScopeManager manager;
  private long downTime = 100;

  @Before public void reset() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    EventBridge.available = true;
    EventBridge.events.clear();
  }

  @After public void unmount() {
    if (controller != null) controller.close();
    EventBridge.events.clear();
  }

  private boolean supportsSliderThumb() {
    return manager.getNativeProps().containsKey("sliderThumb");
  }

  private void mount(boolean nested) {
    views = new ReactViewManager();
    manager = new RnbaseHardwareKeyScopeManager();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext context = new BridgeReactContext(activity) {
      @Override public boolean hasActiveReactInstance() { return true; }
      @Override public <T extends NativeModule> T getNativeModule(Class<T> module) {
        return null;
      }
    };
    react = new ThemedReactContext(context, activity, "SliderTest", 1);
    root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.HORIZONTAL);
    if (nested) {
      outerScope = (RnbaseHardwareKeyScope) manager.createViewInstance(react);
      root.addView(outerScope, 200, 80);
    }
    first = host("adjustable");
    second = host("adjustable");
    outside = host(null);
    if (nested) {
      outerScope.addView(first);
      outerScope.addView(second);
    } else {
      root.addView(first, 100, 80);
      root.addView(second, 100, 80);
    }
    root.addView(outside, 100, 80);
    activity.setContentView(root);
    root.measure(exact(360), exact(160));
    root.layout(0, 0, 360, 160);
    if (nested) {
      first.layout(0, 0, 100, 80);
      second.layout(100, 0, 200, 80);
    }
    controller.windowFocusChanged(true);
    focus(first);
    EventBridge.events.clear();
  }

  private ReactViewGroup host(String role) {
    ReactViewGroup view = views.createViewInstance(react);
    configureHost(view, role);
    return view;
  }

  private void configureHost(ReactViewGroup view, String role) {
    view.setId(View.generateViewId());
    JavaOnlyMap props = JavaOnlyMap.of("focusable", true);
    if ("adjustable".equals(role)) {
      props.putString("accessibilityRole", role);
      props.putBoolean("accessible", true);
      props.putArray("accessibilityActions", JavaOnlyArray.of(
          JavaOnlyMap.of("name", "increment"), JavaOnlyMap.of("name", "decrement")));
      props.putMap("accessibilityValue", JavaOnlyMap.of("min", 0, "max", 100, "now", 40));
      props.putMap("accessibilityState", JavaOnlyMap.of("disabled", false));
    }
    views.updateProperties(view, new ReactStylesDiffMap(props));
  }

  private RnbaseHardwareKeyScope register(View target) {
    RnbaseHardwareKeyScope registration = (RnbaseHardwareKeyScope) manager.createViewInstance(react);
    registration.setId(View.generateViewId());
    if (supportsSliderThumb()) {
      manager.updateProperties(registration, new ReactStylesDiffMap(JavaOnlyMap.of(
          "inputTag", target.getId(), "sliderThumb", true)));
    }
    registration.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    root.addView(registration, 0, 0);
    return registration;
  }

  private static int exact(int size) {
    return View.MeasureSpec.makeMeasureSpec(size, View.MeasureSpec.EXACTLY);
  }

  private void focus(View host) {
    assertTrue(host.requestFocusFromTouch());
    assertSame(host, decor().findFocus());
    assertTrue(host.hasWindowFocus());
  }

  private View decor() {
    return activity.getWindow().getDecorView();
  }

  private KeyEvent key(int code, int phase, int mods, int repeat) {
    return new KeyEvent(downTime, downTime + repeat, phase, code, repeat, mods,
        1, 0, 0, InputDevice.SOURCE_KEYBOARD);
  }

  private boolean dispatch(int code, int phase, int mods, int repeat) {
    return decor().dispatchKeyEvent(key(code, phase, mods, repeat));
  }

  private void windowKey(int code, int phase) {
    Object viewRoot = ReflectionHelpers.callInstanceMethod(decor(), "getViewRootImpl");
    ReflectionHelpers.callInstanceMethod(viewRoot, "dispatchInputEvent",
        ClassParameter.from(InputEvent.class, key(code, phase, 0, 0)));
    shadowOf(Looper.getMainLooper()).idle();
  }

  private void assertKey(int index, View host, String phase, String name, boolean shift) {
    Event<?> event = EventBridge.events.get(index);
    assertEquals(phase, event.getEventName());
    assertEquals(host.getId(), event.getViewTag());
    assertEquals(1, event.getSurfaceId());
    assertFalse(event.canCoalesce());
    WritableMap data = event.internal_getEventData$ReactAndroid();
    assertEquals(host.getId(), data.getInt("target"));
    assertEquals(host.getId(), data.getInt("focusedTag"));
    assertEquals(name, data.getString("key"));
    assertEquals(name, data.getString("code"));
    assertEquals(shift, data.getBoolean("shiftKey"));
    assertFalse(data.getBoolean("repeat"));
  }

  @Test public void comparesTheSameStockThumbAndArrowWithTheInstalledManager() {
    mount(false);
    register(first);
    windowKey(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN);
    windowKey(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_UP);
    if (supportsSliderThumb()) {
      assertSame(first, decor().findFocus());
      assertEquals(2, EventBridge.events.size());
      assertKey(0, first, "topKeyDown", "ArrowRight", false);
      assertKey(1, first, "topKeyUp", "ArrowRight", false);
    } else {
      assertTrue(EventBridge.events.isEmpty());
    }
  }

  @Test public void routesOnlyOneDownAndOneMatchedUpForEachAdjustment() {
    mount(true);
    assertTrue(supportsSliderThumb());
    register(first);
    register(second);
    int[] codes = { KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_DPAD_LEFT,
        KeyEvent.KEYCODE_DPAD_UP, KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_PAGE_UP,
        KeyEvent.KEYCODE_PAGE_DOWN, KeyEvent.KEYCODE_MOVE_HOME, KeyEvent.KEYCODE_MOVE_END };
    String[] names = { "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown",
        "PageUp", "PageDown", "Home", "End" };
    for (int i = 0; i < codes.length; i++) {
      EventBridge.events.clear();
      int code = codes[i];
      int mods = i % 2 == 0 ? KeyEvent.META_SHIFT_LEFT_ON | KeyEvent.META_SHIFT_ON : 0;
      ReactViewGroup host = i % 2 == 0 ? first : second;
      focus(host);
      downTime++;
      assertFalse(dispatch(code, KeyEvent.ACTION_UP, mods, 0));
      assertTrue(outerScope.dispatchKeyEventPreIme(key(code, KeyEvent.ACTION_DOWN, mods, 0)));
      assertTrue(dispatch(code, KeyEvent.ACTION_DOWN, mods, 0));
      assertTrue(dispatch(code, KeyEvent.ACTION_DOWN, mods, 1));
      assertEquals(1, EventBridge.events.size());
      assertKey(0, host, "topKeyDown", names[i], mods != 0);
      assertTrue(dispatch(code, KeyEvent.ACTION_UP, 0, 0));
      assertFalse(dispatch(code, KeyEvent.ACTION_UP, 0, 0));
      assertEquals(2, EventBridge.events.size());
      assertKey(1, host, "topKeyUp", names[i], false);
      assertSame(host, decor().findFocus());
    }
  }

  @Test public void delegatesTabAndDoesNotTakeOverAnEditorOrUnregisteredThumb() {
    mount(false);
    register(first);
    windowKey(KeyEvent.KEYCODE_TAB, KeyEvent.ACTION_DOWN);
    windowKey(KeyEvent.KEYCODE_TAB, KeyEvent.ACTION_UP);
    assertSame(second, decor().findFocus());
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_DOWN, 0, 0));
    assertTrue(EventBridge.events.isEmpty());

    ReactEditText editor = new ReactEditText(react);
    editor.setId(View.generateViewId());
    root.addView(editor, 40, 40);
    register(editor);
    shadowOf(Looper.getMainLooper()).idle();
    focus(editor);
    editor.setText("abc");
    editor.measure(exact(40), exact(40));
    editor.layout(300, 0, 340, 40);
    editor.setSelection(2);
    assertEquals(2, editor.getSelectionStart());
    downTime++;
    dispatch(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.ACTION_DOWN, 0, 0);
    dispatch(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.ACTION_UP, 0, 0);
    assertTrue(editor.getSelectionStart() >= 0 && editor.getSelectionStart() < 2);
    assertSame(editor, decor().findFocus());
    assertTrue(EventBridge.events.isEmpty());
  }

  @Test public void rejectsIneligibleTargetsAndUnownedPresses() {
    mount(false);
    assertTrue(supportsSliderThumb());
    RnbaseHardwareKeyScope registration = register(first);
    register(outside);
    assertFalse(dispatch(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN,
        KeyEvent.META_CTRL_ON, 0));
    assertFalse(dispatch(KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.ACTION_DOWN,
        KeyEvent.META_ALT_ON, 0));
    assertFalse(dispatch(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN,
        KeyEvent.META_META_ON, 0));
    assertFalse(dispatch(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN, 0, 1));
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_UP, 0, 0));
    assertFalse(dispatch(KeyEvent.KEYCODE_ESCAPE, KeyEvent.ACTION_DOWN, 0, 0));

    views.setViewState(first, JavaOnlyMap.of("disabled", true));
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_DOWN, 0, 0));
    views.setViewState(first, JavaOnlyMap.of("disabled", false));
    focus(first);
    EventBridge.available = false;
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_DOWN, 0, 0));
    EventBridge.available = true;

    ReactViewGroup custom = new ReactViewGroup(react) {};
    configureHost(custom, "adjustable");
    root.addView(custom, 40, 40);
    register(custom);
    focus(custom);
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_DOWN, 0, 0));
    focus(outside);
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_DOWN, 0, 0));
    focus(first);
    root.removeView(registration);
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_DOWN, 0, 0));
    assertTrue(EventBridge.events.isEmpty());
  }

  @Test public void theGenericSliderListenerDefersWhenThereIsNoReactRootToCapture() {
    ReactNativeFeatureFlags.INSTANCE.override(new ReactNativeFeatureFlagsDefaults() {
      @Override public boolean enableKeyEvents() { return true; }
    });
    mount(false);
    register(first);
    assertFalse(dispatch(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_DOWN, 0, 0));
    assertFalse(dispatch(KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.ACTION_UP, 0, 0));
    assertFalse(dispatch(KeyEvent.KEYCODE_PAGE_UP, KeyEvent.ACTION_DOWN, 0, 0));
    assertTrue(EventBridge.events.isEmpty());
  }

  @Test public void keepsStockAccessibilityActionDispatchOnTheSameHost() {
    mount(false);
    AccessibilityNodeInfo before = first.createAccessibilityNodeInfo();
    assertEquals("android.widget.SeekBar", before.getClassName().toString());
    assertEquals(40f, before.getRangeInfo().getCurrent(), 0f);
    register(first);
    Object delegate = first.getAccessibilityDelegate();
    AccessibilityNodeInfo after = first.createAccessibilityNodeInfo();
    assertEquals(before.getClassName(), after.getClassName());
    assertEquals(before.getActionList(), after.getActionList());
    first.performAccessibilityAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD, null);
    first.performAccessibilityAction(AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD, null);
    assertSame(delegate, first.getAccessibilityDelegate());
    assertSame(first, decor().findFocus());
    assertEquals(2, EventBridge.events.size());
    for (int i = 0; i < 2; i++) {
      Event<?> event = EventBridge.events.get(i);
      assertEquals(first.getId(), event.getViewTag());
      assertEquals("topAccessibilityAction", event.getEventName());
      assertEquals(i == 0 ? "increment" : "decrement",
          event.internal_getEventData$ReactAndroid().getString("actionName"));
    }
  }

  @Test public void stockAdjustableRangeExposesIntegersForFractionalValues() {
    mount(false);
    views.updateProperties(first, new ReactStylesDiffMap(JavaOnlyMap.of(
        "accessibilityValue", JavaOnlyMap.of("min", 0, "max", 1, "now", 0.3))));
    var info = first.createAccessibilityNodeInfo();
    assertEquals("android.widget.SeekBar", info.getClassName().toString());
    assertEquals(1f, info.getRangeInfo().getMax(), 0f);
    assertEquals(0f, info.getRangeInfo().getCurrent(), 0f);
  }

  @Test public void sliderRangeRegistrationRestoresDelegatesWhenClearedRetargetedAndDetached() {
    mount(false);
    Assume.assumeTrue(manager.getNativeProps().containsKey("sliderAccessibilityRange"));
    var registration = manager.createViewInstance(react);
    var firstDelegate = first.getAccessibilityDelegate();
    var secondDelegate = second.getAccessibilityDelegate();
    var committed = JavaOnlyMap.of("accessibilityValue",
        JavaOnlyMap.of("min", 0, "max", 1, "now", 0.3));
    views.updateProperties(first, new ReactStylesDiffMap(committed));
    views.updateProperties(second, new ReactStylesDiffMap(committed));
    root.addView(registration, 0, 0);
    manager.updateProperties(registration, new ReactStylesDiffMap(JavaOnlyMap.of(
        "inputTag", first.getId(), "sliderAccessibilityRange", true)));
    assertTrue(first.getAccessibilityDelegate() != firstDelegate);
    assertSame(secondDelegate, second.getAccessibilityDelegate());

    manager.updateProperties(registration,
        new ReactStylesDiffMap(JavaOnlyMap.of("inputTag", second.getId())));
    assertSame(firstDelegate, first.getAccessibilityDelegate());
    assertTrue(second.getAccessibilityDelegate() != secondDelegate);
    manager.updateProperties(registration,
        new ReactStylesDiffMap(JavaOnlyMap.of("sliderAccessibilityRange", false)));
    assertSame(secondDelegate, second.getAccessibilityDelegate());

    manager.updateProperties(registration, new ReactStylesDiffMap(JavaOnlyMap.of(
        "inputTag", first.getId(), "sliderAccessibilityRange", true)));
    root.removeView(first);
    assertSame(firstDelegate, first.getAccessibilityDelegate());
    root.addView(first, 0, new LinearLayout.LayoutParams(100, 80));
    shadowOf(Looper.getMainLooper()).idle();
    assertTrue(first.getAccessibilityDelegate() != firstDelegate);
    root.removeView(registration);
    assertSame(firstDelegate, first.getAccessibilityDelegate());
    assertSame(secondDelegate, second.getAccessibilityDelegate());
  }

  @Test public void sliderRangeRegistrationPreservesAnAppSuppliedDelegate() {
    mount(false);
    Assume.assumeTrue(manager.getNativeProps().containsKey("sliderAccessibilityRange"));
    var registration = manager.createViewInstance(react);
    var appDelegate = new View.AccessibilityDelegate();
    second.setAccessibilityDelegate(appDelegate);
    root.addView(registration, 0, 0);
    manager.updateProperties(registration, new ReactStylesDiffMap(JavaOnlyMap.of(
        "inputTag", second.getId(), "sliderAccessibilityRange", true)));
    assertSame(appDelegate, second.getAccessibilityDelegate());
    manager.updateProperties(registration,
        new ReactStylesDiffMap(JavaOnlyMap.of("inputTag", first.getId())));
    first.setAccessibilityDelegate(appDelegate);
    root.removeView(registration);
    assertSame(appDelegate, first.getAccessibilityDelegate());
  }
}
