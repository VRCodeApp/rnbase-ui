package com.rnbaseui.keyboard;

import static org.junit.Assert.*;

import android.app.Activity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewStructure;
import android.view.autofill.AutofillValue;
import android.widget.LinearLayout;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.PointerEvents;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;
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
    SelectAutofillTest.EventBridge.class, SelectAutofillTest.MapFactory.class,
})
public class SelectAutofillTest {
  private static final int TRIGGER_TAG = 21;
  private static final int TARGET_TAG = 23;
  private static final String EVENT = "topSelectAutofill";
  private static final String HINT = "addressCountry";
  private static final String[] LETTERS = {"a", "b"};
  private static final String[] COUNTRIES = {"US", "CA"};
  private static final String[] COUNTRY_LABELS = {"United States", "Canada"};

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge {
    private static final List<Event<?>> events = new ArrayList<>();
    private static boolean active;
    private static boolean connected;

    @Implementation protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return (EventDispatcher) Proxy.newProxyInstance(EventDispatcher.class.getClassLoader(),
          new Class<?>[] {EventDispatcher.class}, (proxy, method, args) -> {
            if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
            return null;
          });
    }

    @Implementation protected static EventDispatcher getEventDispatcherForReactTag(
        ReactContext context, int tag) {
      return connected ? getEventDispatcher(context) : null;
    }
  }

  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory {
    @Implementation protected static WritableMap createMap() { return new JavaOnlyMap(); }
  }

  private ActivityController<Activity> controller;
  private ThemedReactContext context;
  private LinearLayout layout;
  private ReactViewManager manager;
  private ReactViewGroup trigger;
  private ReactViewGroup target;
  private ReactViewGroup other;

  @Before public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    EventBridge.events.clear();
    EventBridge.active = true;
    EventBridge.connected = true;
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetrics(activity);
    BridgeReactContext application = new BridgeReactContext(activity) {
      @Override public boolean isBridgeless() { return true; }
      @Override public boolean hasActiveReactInstance() { return EventBridge.active; }
    };
    context = new ThemedReactContext(application, activity, "SelectAutofillTest", 2);
    ReactViewManager stock = new ReactViewManager();
    trigger = stock.createViewInstance(context);
    trigger.setId(TRIGGER_TAG);
    stock.setFocusable(trigger, true);
    stock.setAccessible(trigger, true);
    trigger.setContentDescription("Country");
    other = stock.createViewInstance(context);
    stock.setFocusable(other, true);
    layout = new LinearLayout(activity);
    layout.setOrientation(LinearLayout.VERTICAL);
    layout.addView(trigger, 320, 56);
    layout.addView(other, 320, 56);
    manager = (ReactViewManager) new RnbaseHardwareKeyboardPackage().createViewManagers(null)
        .stream().filter(candidate -> "RnbaseSelectAutofill".equals(candidate.getName()))
        .findFirst().orElse(null);
    // The baseline has only the ordinary trigger. Test its real framework entry point too.
    target = manager == null ? trigger : addTarget(TARGET_TAG);
    activity.setContentView(layout);
    controller.windowFocusChanged(true);
    assertTrue(trigger.requestFocus());
    assertSame(trigger, layout.findFocus());
    assertSame(ReactViewGroup.class, trigger.getClass());
    assertTrue(target.isAttachedToWindow());
    EventBridge.events.clear();
  }

  private ReactViewGroup addTarget(int tag) {
    ReactViewGroup view = manager.createViewInstance(context);
    view.setId(tag);
    manager.setAccessible(view, false);
    manager.setFocusable(view, false);
    manager.setImportantForAccessibility(view, "no-hide-descendants");
    view.setPointerEvents(PointerEvents.NONE);
    trigger.addView(view);
    view.layout(0, 0, 320, 56);
    return view;
  }

  @After public void unmount() {
    if (controller != null) controller.pause().stop().destroy();
  }

  @Test public void publishesListOptionsAndTheCommittedValueThroughViewStructure() throws Exception {
    configure(COUNTRIES, COUNTRY_LABELS, false, 0);
    assertEquals(View.AUTOFILL_TYPE_LIST, target.getAutofillType());
    assertTrue(manager.getNativeProps().containsKey("autofillConfiguration"));
    assertEquals("onSelectAutofill", ((Map<?, ?>) manager.getExportedCustomDirectEventTypeConstants()
        .get(EVENT)).get("registrationName"));
    ViewStructure structure = newStructure();
    trigger.dispatchProvideAutofillStructure(structure, 0);
    Object root = structure.getClass().getMethod("getViewNode").invoke(structure);
    Object node = root.getClass().getMethod("getChildAt", int.class).invoke(root, 0);
    assertEquals(target.getAutofillId(), read(node, "getAutofillId"));
    assertEquals(View.AUTOFILL_TYPE_LIST, read(node, "getAutofillType"));
    assertArrayEquals(COUNTRY_LABELS, (CharSequence[]) read(node, "getAutofillOptions"));
    assertArrayEquals(new String[] {HINT}, (String[]) read(node, "getAutofillHints"));
    assertEquals(AutofillValue.forList(0), read(node, "getAutofillValue"));
    assertEquals(true, read(node, "isFocused"));
    assertFalse(target.isFocusable());
    assertFalse(target.isClickable());
    assertEquals(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS,
        target.getImportantForAccessibility());

    target.autofill(AutofillValue.forList(1));
    assertEquals("CA", attempt().getString("optionId"));
    assertEquals(AutofillValue.forList(0), target.getAutofillValue());
    configure(COUNTRIES, COUNTRY_LABELS, false, 1);
    assertEquals(AutofillValue.forList(1), target.getAutofillValue());
    assertSame(trigger, layout.findFocus());
  }

  @Test public void capturesListDatasetsAndRejectsScalarOrLockedAttempts() throws Exception {
    configure(LETTERS, LETTERS, false, -1);
    assertTrue(other.requestFocus());
    JSONObject receipt = new JSONObject();
    receipt.put("letters", fill(1, "b"));
    assertNull(target.getAutofillValue());
    assertSame(other, layout.findFocus());

    replaceTarget();
    configure(COUNTRIES, COUNTRY_LABELS, false, 0);
    receipt.put("country", fill(1, "CA"));
    reject(AutofillValue.forText("CA"));
    reject(AutofillValue.forText("Canada"));
    reject(AutofillValue.forText("canada"));
    reject(AutofillValue.forText("not-an-option"));
    reject(AutofillValue.forList(-1));
    reject(AutofillValue.forList(2));
    assertEquals(AutofillValue.forList(0), target.getAutofillValue());

    replaceTarget();
    configure(new String[] {"CA", "US"}, new String[] {"US", "United States"}, false, -1);
    receipt.put("collision", fill(1, "US"));
    reject(AutofillValue.forText("US"));
    replaceTarget();
    configure(COUNTRIES, new String[] {"US", "Canada"}, false, -1);
    receipt.put("emptyEarlierLabel", fill(1, "CA"));

    replaceTarget();
    configure(LETTERS, LETTERS, true, 0);
    assertEquals(View.AUTOFILL_TYPE_NONE, target.getAutofillType());
    reject(AutofillValue.forList(1));
    assertNull(target.getAutofillValue());
    configure(LETTERS, LETTERS, false, 0);
    trigger.setEnabled(false);
    reject(AutofillValue.forList(1));
    trigger.setEnabled(true);
    EventBridge.connected = false;
    reject(AutofillValue.forList(1));
    EventBridge.connected = true;
    EventBridge.active = false;
    reject(AutofillValue.forList(1));
    assertSame(other, layout.findFocus());
    if (System.getProperty("rnbase.autofill.receipt") != null) {
      Files.writeString(Path.of(System.getProperty("rnbase.autofill.receipt")), receipt.toString(2) + "\n");
    }
  }

  @Test public void retiringACatalogRetiresItsAutofillId() throws Exception {
    configure(LETTERS, LETTERS, false, 0);
    assertEquals(View.AUTOFILL_TYPE_LIST, target.getAutofillType());
    ReactViewGroup previous = target;
    View old = previous;
    var oldId = old.getAutofillId();
    replaceTarget();
    configure(new String[] {"b", "a"}, new String[] {"b", "a"}, false, 1);
    assertNotEquals(oldId, target.getAutofillId());
    EventBridge.events.clear();
    old.autofill(AutofillValue.forList(1));
    assertTrue(EventBridge.events.isEmpty());
    assertEquals("a", fill(1, "a").getString("optionId"));
    assertSame(trigger, layout.findFocus());
  }

  @Test public void stockClickKeyboardFocusAndAutofillAreIndependent() throws Exception {
    configure(LETTERS, LETTERS, false, 0);
    assertEquals(View.AUTOFILL_TYPE_NONE, trigger.getAutofillType());
    trigger.autofill(AutofillValue.forList(1));
    trigger.autofill(AutofillValue.forText("b"));
    assertTrue(EventBridge.events.isEmpty());

    assertTrue(trigger.performClick());
    assertStockClicks(1);
    trigger.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_CENTER));
    trigger.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DPAD_CENTER));
    assertStockClicks(2);
    assertSame(trigger, layout.findFocus());
    if (target != trigger) {
      assertEquals(AutofillValue.forList(0), target.getAutofillValue());
      assertFalse(target.requestFocus());
    }
  }

  private void replaceTarget() {
    if (manager == null) return;
    int nextTag = target.getId() + 2;
    trigger.removeView(target);
    manager.onDropViewInstance(target);
    target = addTarget(nextTag);
  }

  private void configure(String[] ids, String[] labels, boolean locked, int selected) {
    if (manager == null) return;
    ReadableMap configuration = JavaOnlyMap.of("hint", HINT, "ids", JavaOnlyArray.of((Object[]) ids),
        "labels", JavaOnlyArray.of((Object[]) labels), "locked", locked, "selected", selected);
    manager.updateProperties(target, new ReactStylesDiffMap(JavaOnlyMap.of("autofillConfiguration", configuration)));
  }

  private JSONObject fill(int index, String id) throws Exception {
    EventBridge.events.clear();
    View datasetTarget = target;
    datasetTarget.autofill(AutofillValue.forList(index));
    WritableMap event = attempt();
    assertEquals(id, event.getString("optionId"));
    EventBridge.events.clear();
    return new JSONObject(event.toHashMap());
  }

  private void reject(AutofillValue value) {
    target.autofill(value);
    assertTrue(EventBridge.events.isEmpty());
  }

  private WritableMap attempt() throws Exception {
    assertEquals("a mounted list delivery emits one direct event", 1, EventBridge.events.size());
    Event<?> event = EventBridge.events.get(0);
    assertEquals(EVENT, event.getEventName());
    assertEquals(target.getId(), event.getViewTag());
    assertEquals(2, event.getSurfaceId());
    assertFalse(event.canCoalesce());
    Method method = event.getClass().getDeclaredMethod("getEventData");
    method.setAccessible(true);
    WritableMap data = (WritableMap) method.invoke(event);
    assertEquals(TRIGGER_TAG, data.getInt("triggerTag"));
    return data;
  }

  private void assertStockClicks(int count) throws Exception {
    assertEquals(count, EventBridge.events.size());
    for (Event<?> event : EventBridge.events) {
      assertEquals("topClick", event.getEventName());
      assertEquals(TRIGGER_TAG, event.getViewTag());
      assertEquals(2, event.getSurfaceId());
      assertFalse(event.canCoalesce());
      Method payload = event.getClass().getDeclaredMethod("getEventData");
      payload.setAccessible(true);
      assertTrue(((WritableMap) payload.invoke(event)).toHashMap().isEmpty());
    }
  }

  private static ViewStructure newStructure() throws Exception {
    return (ViewStructure) Class.forName("android.app.assist.AssistStructure$ViewNodeBuilder")
        .getConstructor().newInstance();
  }

  private static Object read(Object node, String method) throws Exception {
    return node.getClass().getMethod(method).invoke(node);
  }
}
