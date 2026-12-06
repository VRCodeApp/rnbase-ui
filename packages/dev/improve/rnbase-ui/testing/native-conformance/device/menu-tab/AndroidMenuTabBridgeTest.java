package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class AndroidMenuTabBridgeTest {
  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge {
    static final List<Event<?>> events = new ArrayList<>();
    static final List<EventDispatcherListener> listeners = new CopyOnWriteArrayList<>();

    @Implementation
    protected static EventDispatcher getEventDispatcherForReactTag(ReactContext context, int tag) {
      return (EventDispatcher) Proxy.newProxyInstance(EventDispatcher.class.getClassLoader(),
          new Class<?>[] { EventDispatcher.class }, (proxy, method, args) -> {
            switch (method.getName()) {
              case "addListener" -> listeners.add((EventDispatcherListener) args[0]);
              case "removeListener" -> listeners.remove((EventDispatcherListener) args[0]);
              case "dispatchEvent" -> {
                Event<?> event = (Event<?>) args[0];
                for (EventDispatcherListener listener : listeners) listener.onEventDispatch(event);
                events.add(event);
              }
            }
            return null;
          });
    }
  }

  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory {
    @Implementation
    protected static WritableMap createMap() {
      return new JavaOnlyMap();
    }
  }

  private ActivityController<Activity> controller;
  private Activity activity;
  private ThemedReactContext context;
  private RnbaseHardwareKeyScopeManager manager;

  @Before
  public void setup() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    manager = new RnbaseHardwareKeyScopeManager();
    assertTrue(manager.getNativeProps().containsKey("menuTabAnchor"));
    EventBridge.events.clear();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    activity = controller.get();
    context = new ThemedReactContext(new BridgeReactContext(activity), activity, "MenuTest", 2);
  }

  @After
  public void teardown() {
    if (controller != null) controller.pause().stop().destroy();
  }

  @Test
  public void forwardsFromTheTriggerPastPortalItemsToTheNextEditor() {
    for (boolean detached : new boolean[] { false, true }) {
      LinearLayout root = column();
      EditText before = new EditText(activity);
      before.setId(21);
      root.addView(before);
      Button trigger = button(23);
      if (detached) {
        root.addView(trigger);
      } else {
        LinearLayout triggerContainer = column();
        root.addView(triggerContainer);
        triggerContainer.addView(trigger);
      }
      EditText after = new EditText(activity);
      after.setId(25);
      root.addView(after);
      RnbaseHardwareKeyScope triggerScope = scope(35);
      root.addView(triggerScope);
      RnbaseHardwareKeyScope popup = scope(27);
      Button first = button(29);
      Button second = button(31);
      popup.addView(first);
      popup.addView(second);
      root.addView(popup);
      arm(popup, trigger, false, first, second);
      mount(root, first);
      EventBridge.events.clear();

      assertTrue(popup.dispatchKeyEvent(tab(101, KeyEvent.ACTION_DOWN, false)));
      assertSame(first, root.findFocus());
      assertTrue(popup.dispatchKeyEvent(new KeyEvent(101, 110, KeyEvent.ACTION_DOWN,
          KeyEvent.KEYCODE_TAB, 1)));
      assertTarget(first, after, false);
      assertTrue(popup.dispatchKeyEvent(tab(101, KeyEvent.ACTION_UP, false)));
      manager.receiveCommand(triggerScope, "focusMenuTabTarget", JavaOnlyArray.of(first.getId(), after.getId()));
      root.removeView(popup);
      assertSame(after, root.findFocus());

      root.addView(popup);
      mount(root, first);
      EventBridge.events.clear();
      assertTrue(popup.dispatchKeyEvent(tab(102, KeyEvent.ACTION_DOWN, true)));
      assertTarget(first, trigger, true);
      manager.receiveCommand(triggerScope, "focusMenuTabTarget", JavaOnlyArray.of(first.getId(), trigger.getId()));
      assertSame(trigger, root.findFocus());
    }
  }

  @Test
  public void forwardTabRespectsTriggerOrderWithAnOverlappingPortalAndExplicitFocusLink() {
    LinearLayout root = column();
    Button before = button(21);
    Button trigger = button(23);
    Button after = button(25);
    RnbaseHardwareKeyScope popup = scope(27);
    Button item = button(29);
    root.addView(before);
    root.addView(trigger);
    root.addView(after);
    root.addView(popup);
    popup.addView(item);
    arm(popup, trigger, false, item);
    mount(root, item);
    before.layout(0, 80, 128, 120);
    trigger.layout(0, 120, 64, 160);
    after.layout(0, 160, 128, 200);
    popup.layout(0, 0, 360, 640);
    item.layout(0, 200, 128, 240);

    assertTrue(popup.dispatchKeyEvent(tab(201, KeyEvent.ACTION_DOWN, false)));
    assertTarget(item, after, false);
    assertTrue(popup.dispatchKeyEvent(tab(201, KeyEvent.ACTION_UP, false)));
    EventBridge.events.clear();
    trigger.setNextFocusForwardId(before.getId());
    assertTrue(popup.dispatchKeyEvent(tab(202, KeyEvent.ACTION_DOWN, false)));
    assertTarget(item, before, false);
  }

  @Test
  public void popupFocusResolvesTheRequestedDescendantAtDraw() {
    LinearLayout root = column();
    Button trigger = button(21);
    RnbaseHardwareKeyScope host = scope(23);
    root.addView(trigger);
    root.addView(host);
    manager.setPopupViewFocus(host, true);
    mount(root, trigger);

    Button popup = button(25);
    manager.receiveCommand(host, "focusPopupView", JavaOnlyArray.of(popup.getId()));
    assertSame(trigger, root.findFocus());
    host.addView(popup);
    popup.layout(0, 0, 100, 48);
    host.getViewTreeObserver().dispatchOnPreDraw();
    assertSame(popup, root.findFocus());
  }

  @Test
  public void obsoletePopupCommandsLeaveFocusWithTheCaller() {
    for (String change : new String[] { "outside focus", "new request", "disabled", "detached", "lost window", "superseded at draw" }) {
      LinearLayout root = column();
      Button trigger = button(21);
      Button outside = button(23);
      RnbaseHardwareKeyScope host = scope(25);
      root.addView(trigger);
      root.addView(outside);
      root.addView(host);
      manager.setPopupViewFocus(host, true);
      mount(root, trigger);
      Button popup = button(27);
      if (change.equals("superseded at draw")) {
        host.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
          @Override public boolean onPreDraw() {
            host.getViewTreeObserver().removeOnPreDrawListener(this);
            manager.receiveCommand(host, "focusPopupView", JavaOnlyArray.of(29));
            return true;
          }
        });
      }
      manager.receiveCommand(host, "focusPopupView", JavaOnlyArray.of(popup.getId()));
      View expected = trigger;
      switch (change) {
        case "outside focus":
          assertTrue(outside.requestFocusFromTouch());
          expected = outside;
          break;
        case "new request":
          manager.receiveCommand(host, "focusPopupView", JavaOnlyArray.of(29));
          break;
        case "disabled":
          manager.setPopupViewFocus(host, false);
          manager.setPopupViewFocus(host, true);
          break;
        case "detached":
          root.removeView(host);
          root.addView(host);
          break;
        case "lost window":
          controller.windowFocusChanged(false);
          controller.windowFocusChanged(true);
          break;
        case "superseded at draw": break;
        default: throw new AssertionError(change);
      }
      host.addView(popup);
      popup.layout(0, 0, 100, 48);
      host.getViewTreeObserver().dispatchOnPreDraw();
      assertSame(change, expected, root.findFocus());
    }
  }

  @Test
  public void backwardSubmenuStopsAtItsOwnTriggerAndDefersForwardTab() {
    LinearLayout root = column();
    Button mainTrigger = button(23);
    root.addView(mainTrigger);
    RnbaseHardwareKeyScope parent = scope(25);
    Button submenuTrigger = button(27);
    parent.addView(submenuTrigger);
    root.addView(parent);
    RnbaseHardwareKeyScope submenu = scope(29);
    Button item = button(31);
    submenu.addView(item);
    root.addView(submenu);
    arm(parent, mainTrigger, false, submenuTrigger);
    arm(submenu, submenuTrigger, true, item);
    mount(root, item);

    submenu.dispatchKeyEvent(tab(203, KeyEvent.ACTION_DOWN, false));
    assertTrue(EventBridge.events.isEmpty());
    assertTrue(submenu.dispatchKeyEvent(tab(204, KeyEvent.ACTION_DOWN, true)));
    assertTarget(item, submenuTrigger, true);
    manager.receiveCommand(parent, "focusMenuTabTarget", JavaOnlyArray.of(item.getId(), submenuTrigger.getId()));
    assertSame(submenuTrigger, root.findFocus());
  }

  @Test
  public void leavesUnarmedEditorsAndAnInnerDialogToTheirOwnKeyboardScope() {
    LinearLayout root = column();
    Button trigger = button(23);
    root.addView(trigger);
    RnbaseHardwareKeyScope menu = scope(25);
    root.addView(menu);
    EditText editor = new EditText(activity);
    editor.setId(27);
    menu.addView(editor);
    RnbaseHardwareKeyScope dialog = scope(29);
    menu.addView(dialog);
    Button a = button(31);
    Button b = button(33);
    dialog.addView(a);
    dialog.addView(b);
    arm(menu, trigger, false, editor, a, b);
    manager.setDialogKeyboardMode(dialog, "trap");
    mount(root, editor);
    // Fabric lays out each child of these native scopes directly.
    menu.layout(0, 80, 360, 300);
    editor.layout(0, 0, 360, 48);
    dialog.layout(0, 48, 360, 180);
    a.layout(0, 0, 360, 48);
    b.layout(0, 48, 360, 96);

    menu.dispatchKeyEvent(tab(304, KeyEvent.ACTION_DOWN, true));
    assertTrue(EventBridge.events.isEmpty());
    assertTrue(b.requestFocusFromTouch());
    assertSame(b, dialog.findFocus());
    assertTrue(menu.dispatchKeyEvent(tab(305, KeyEvent.ACTION_DOWN, true)));
    assertSame(a, root.findFocus());
    assertTrue(EventBridge.events.isEmpty());
  }

  @Test
  public void leavesProgrammaticEditorFocusAndRejectsModifiedOrUnarmedTab() {
    LinearLayout root = column();
    EditText editor = new EditText(activity);
    editor.setId(23);
    root.addView(editor);
    Button trigger = button(25);
    root.addView(trigger);
    RnbaseHardwareKeyScope popup = scope(27);
    Button item = button(29);
    popup.addView(item);
    root.addView(popup);
    mount(root, item);
    popup.dispatchKeyEvent(tab(402, KeyEvent.ACTION_DOWN, true));
    assertTrue(EventBridge.events.isEmpty());

    arm(popup, trigger, false, item);
    assertTrue(item.requestFocusFromTouch());
    popup.dispatchKeyEvent(new KeyEvent(403, 403, KeyEvent.ACTION_DOWN,
        KeyEvent.KEYCODE_TAB, 0, KeyEvent.META_CTRL_ON));
    assertTrue(EventBridge.events.isEmpty());
    assertTrue(item.requestFocusFromTouch());
    assertTrue(popup.dispatchKeyEvent(tab(404, KeyEvent.ACTION_DOWN, true)));
    assertTarget(item, trigger, true);
    assertTrue(editor.requestFocus());
    manager.receiveCommand(popup, "focusMenuTabTarget", JavaOnlyArray.of(item.getId(), trigger.getId()));
    assertSame(editor, root.findFocus());
  }

  @Test
  public void forwardTabReturnsToTheOnlyTriggerWhenNoOutsideControlIsEligible() {
    for (boolean triggerFocusableProp : new boolean[] { true, false }) {
      LinearLayout root = column();
      ReactViewGroup trigger = new ReactViewGroup(context);
      trigger.setId(23);
      ReactViewManager hostManager = new ReactViewManager();
      hostManager.setAccessible(trigger, true);
      hostManager.setFocusable(trigger, triggerFocusableProp);
      root.addView(trigger, new LinearLayout.LayoutParams(200, 48));
      RnbaseHardwareKeyScope registration = scope(25);
      manager.setInputTag(registration, trigger.getId());
      manager.setMenuTrigger(registration, true);
      root.addView(registration);
      RnbaseHardwareKeyScope popup = scope(27);
      Button inside = button(29);
      popup.addView(inside);
      root.addView(popup);
      arm(popup, trigger, false, inside);
      mount(root, inside);
      EventBridge.events.clear();

      assertTrue(popup.dispatchKeyEvent(tab(502, KeyEvent.ACTION_DOWN, false)));
      assertTarget(inside, null, false);
      assertTrue(popup.dispatchKeyEvent(tab(502, KeyEvent.ACTION_UP, false)));
      manager.receiveCommand(registration, "focusMenuTabTarget", JavaOnlyArray.of(inside.getId(), 0));
      assertSame(trigger, root.findFocus());
      root.removeView(popup);
      assertSame(trigger, root.findFocus());

      root.addView(popup);
      mount(root, inside);
      EventBridge.events.clear();
      assertTrue(popup.dispatchKeyEvent(tab(503, KeyEvent.ACTION_DOWN, false)));
      assertTarget(inside, null, false);
      Button inserted = button(31);
      root.addView(inserted, 1);
      mount(root, inside);
      manager.receiveCommand(registration, "focusMenuTabTarget", JavaOnlyArray.of(inside.getId(), 0));
      assertSame(inserted, root.findFocus());

      mount(root, inside);
      EventBridge.events.clear();
      assertTrue(popup.dispatchKeyEvent(tab(504, KeyEvent.ACTION_DOWN, false)));
      assertTarget(inside, inserted, false);
      root.removeView(inserted);
      manager.receiveCommand(registration, "focusMenuTabTarget", JavaOnlyArray.of(inside.getId(), inserted.getId()));
      assertSame(trigger, root.findFocus());
    }
  }

  @Test
  public void forwardTabUsesTheOrderCommittedDuringControlledClose() {
    for (String change : new String[] { "disabled", "tabIndex", "hidden", "removed", "inserted", "reordered" }) {
      EventBridge.events.clear();
      LinearLayout root = column();
      ReactViewGroup trigger = new ReactViewGroup(context);
      trigger.setId(23);
      ReactViewManager hostManager = new ReactViewManager();
      hostManager.setAccessible(trigger, true);
      hostManager.setFocusable(trigger, false);
      assertTrue(trigger.isFocusable());
      Button candidate = button(25);
      Button target = button(27);
      root.addView(trigger, new LinearLayout.LayoutParams(200, 48));
      root.addView(candidate);
      if (!change.equals("inserted")) root.addView(target);
      RnbaseHardwareKeyScope registration = scope(29);
      manager.setInputTag(registration, trigger.getId());
      manager.setMenuTrigger(registration, true);
      root.addView(registration);
      RnbaseHardwareKeyScope popup = scope(31);
      Button inside = button(33);
      popup.addView(inside);
      root.addView(popup);
      arm(popup, trigger, false, inside);
      mount(root, inside);

      assertTrue(popup.dispatchKeyEvent(tab(501, KeyEvent.ACTION_DOWN, false)));
      assertTarget(inside, candidate, false);
      assertTrue(popup.dispatchKeyEvent(tab(501, KeyEvent.ACTION_UP, false)));
      switch (change) {
        case "disabled": candidate.setEnabled(false); break;
        case "tabIndex": candidate.setFocusable(false); break;
        case "hidden": candidate.setVisibility(View.GONE); break;
        case "removed": root.removeView(candidate); break;
        case "inserted": root.addView(target, root.indexOfChild(candidate)); break;
        case "reordered":
          root.removeView(target);
          root.addView(target, root.indexOfChild(candidate));
          break;
        default: throw new AssertionError(change);
      }
      root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
      root.layout(0, 0, 360, 640);
      manager.receiveCommand(registration, "focusMenuTabTarget", JavaOnlyArray.of(inside.getId(), candidate.getId()));
      assertSame(change, target, root.findFocus());
      root.removeView(popup);
      assertSame(change, target, root.findFocus());
    }
  }

  @Test
  public void forwardTabDistinguishesWindowFallbackFromCallerFocus() {
    for (String move : new String[] {
        "fallback", "explicit-before", "explicit-trigger", "after-clear", "window-lost"
    }) {
      LinearLayout root = column();
      Button before = button(21);
      root.addView(before);
      ReactViewGroup trigger = new ReactViewGroup(context);
      trigger.setId(23);
      trigger.setFocusable(true);
      root.addView(trigger, new LinearLayout.LayoutParams(200, 48));
      Button after = button(25);
      root.addView(after);
      RnbaseHardwareKeyScope registration = scope(27);
      manager.setInputTag(registration, trigger.getId());
      manager.setMenuTrigger(registration, true);
      root.addView(registration);
      RnbaseHardwareKeyScope popup = scope(29);
      Button inside = button(31);
      popup.addView(inside);
      root.addView(popup);
      arm(popup, trigger, false, inside);
      mount(root, inside);
      EventBridge.events.clear();

      assertTrue(popup.dispatchKeyEvent(tab(601, KeyEvent.ACTION_DOWN, false)));
      assertTarget(inside, after, false);
      View destination = switch (move) {
        case "explicit-before" -> before;
        case "explicit-trigger" -> trigger;
        default -> null;
      };
      if (destination != null) assertTrue(destination.requestFocus());
      if (move.equals("after-clear")) {
        before.setFocusable(false);
        after.setFocusable(false);
        trigger.setFocusable(false);
      }
      root.removeView(popup);
      if (move.equals("after-clear")) {
        assertNull(root.findFocus());
        after.setFocusable(true);
        trigger.setFocusable(true);
        before.setFocusable(true);
        destination = before;
        assertTrue(destination.requestFocus());
      } else {
        assertSame(move, destination == null ? before : destination, root.findFocus());
      }
      if (move.equals("window-lost")) {
        controller.windowFocusChanged(false);
        controller.windowFocusChanged(true);
      }
      manager.receiveCommand(registration, "focusMenuTabTarget",
          JavaOnlyArray.of(inside.getId(), after.getId()));
      View expected = move.equals("fallback") ? after : destination == null ? before : destination;
      assertSame(move, expected, root.findFocus());
    }
  }

  private void assertTarget(View source, View target, boolean backward) {
    assertEquals(1, EventBridge.events.size());
    Event<?> event = EventBridge.events.get(0);
    assertEquals("topHardwareKey", event.getEventName());
    WritableMap payload = event.internal_getEventData$ReactAndroid();
    assertEquals("Tab", payload.getString("key"));
    assertEquals(source.getId(), payload.getInt("focusedTag"));
    assertEquals(target == null ? 0 : target.getId(), payload.getInt("menuTabTarget"));
    assertEquals(backward, payload.getBoolean("shiftKey"));
    assertFalse(payload.getBoolean("repeat"));
  }

  private void arm(RnbaseHardwareKeyScope scope, View anchor, boolean backwardOnly, View... items) {
    JavaOnlyArray bindings = new JavaOnlyArray();
    for (View item : items) {
      bindings.pushMap(JavaOnlyMap.of("tag", item.getId(), "keys", JavaOnlyArray.of("Tab")));
    }
    manager.setMenuBindings(scope, bindings);
    manager.setMenuTabAnchor(scope, JavaOnlyMap.of("tag", anchor.getId(), "backwardOnly", backwardOnly));
  }

  private RnbaseHardwareKeyScope scope(int id) {
    RnbaseHardwareKeyScope scope = (RnbaseHardwareKeyScope) manager.createViewInstance(context);
    scope.setId(id);
    scope.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
    scope.setFocusable(false);
    return scope;
  }

  private LinearLayout column() {
    LinearLayout view = new LinearLayout(activity);
    view.setOrientation(LinearLayout.VERTICAL);
    return view;
  }

  private Button button(int id) {
    Button view = new Button(activity);
    view.setId(id);
    return view;
  }

  private void mount(LinearLayout root, View focused) {
    if (root.getParent() == null) activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    controller.windowFocusChanged(true);
    assertTrue(focused.requestFocusFromTouch());
    assertTrue(focused.hasWindowFocus());
  }

  private static KeyEvent tab(long time, int action, boolean backward) {
    return new KeyEvent(time, time, action, KeyEvent.KEYCODE_TAB, 0,
        backward ? KeyEvent.META_SHIFT_ON : 0);
  }
}
