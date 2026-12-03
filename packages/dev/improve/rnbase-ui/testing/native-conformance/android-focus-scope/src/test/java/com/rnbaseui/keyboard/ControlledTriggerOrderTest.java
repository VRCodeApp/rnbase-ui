package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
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
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    AndroidMenuTabBridgeTest.EventBridge.class, AndroidMenuTabBridgeTest.MapFactory.class,
})
public class ControlledTriggerOrderTest {
  private static Path exchange() {
    String directory = System.getProperty("rnbase.triggerOrderExchange");
    Assume.assumeTrue("Run the renderer exchange to supply the committed hierarchy", directory != null);
    return Path.of(directory);
  }

  @Test
  public void captureKeyDown() throws Exception {
    Path exchange = exchange();
    for (Path file : cases(exchange)) {
      JSONObject open = json(file);
      try (Hierarchy hierarchy = new Hierarchy(open)) {
        JSONObject result = hierarchy.keyDown(open);
        Files.writeString(exchange.resolve("key").resolve(file.getFileName()), result.toString());
      }
    }
  }

  @Test
  public void replayCommittedCommands() throws Exception {
    Path exchange = exchange();
    List<String> failures = new ArrayList<>();
    for (Path file : cases(exchange)) {
      JSONObject key = json(exchange.resolve("key").resolve(file.getFileName()));
      JSONObject closed = json(exchange.resolve("close").resolve(file.getFileName()));
      JSONObject open = closed.getJSONObject("initial");
      JSONArray commands = closed.getJSONArray("commands");
      if (key.has("payload") && commands.length() == 1) {
        try (Hierarchy unchanged = new Hierarchy(open)) {
          unchanged.keyDown(open);
          JSONObject command = commands.getJSONObject(0);
          unchanged.command(command.getString("name"), command.getJSONArray("args"));
          if (!"candidate".equals(unchanged.focused())) {
            failures.add(file.getFileName() + " unchanged command reached " + unchanged.focused());
          }
        }
        JSONObject command = commands.getJSONObject(0);
        JSONObject committed = command.getJSONObject("commit");
        if ("tabIndex".equals(open.getString("change")) && committed.getJSONArray("excluded").length() > 0) {
          try (Hierarchy stockOnly = new Hierarchy(open)) {
            JSONObject withoutExclusion = new JSONObject(committed.toString());
            withoutExclusion.remove("excluded");
            stockOnly.commit(withoutExclusion);
            stockOnly.command(command.getString("name"), command.getJSONArray("args"));
            assertEquals("Stock focusable=false leaves the accessible candidate in Tab order",
                "candidate", stockOnly.focused());
          }
        }
      }
      try (Hierarchy hierarchy = new Hierarchy(open)) {
        hierarchy.keyDown(open);
        if (key.has("focus")) hierarchy.focus(key.getString("focus"));
        String beforeCommand = hierarchy.focused();
        for (int index = 0; index < commands.length(); index++) {
          JSONObject command = commands.getJSONObject(index);
          hierarchy.commit(command.getJSONObject("commit"));
          beforeCommand = hierarchy.focused();
          hierarchy.command(command.getString("name"), command.getJSONArray("args"));
        }
        String focused = hierarchy.focused();
        hierarchy.commit(closed);
        String report = file.getFileName() + " native=" + key + " commands=" + commands
            + " beforeCommand=" + beforeCommand + " afterCommand=" + focused
            + " afterUnmount=" + hierarchy.focused();
        System.out.println(report);
        if (!"target".equals(focused) || !"target".equals(hierarchy.focused()) || commands.length() != 1) {
          failures.add(report);
        }
        if (commands.length() == 1) {
          JSONObject command = commands.getJSONObject(0);
          hierarchy.focusExternal();
          hierarchy.command(command.getString("name"), command.getJSONArray("args"));
          assertEquals("Consumer's external focus must survive the command", "external", hierarchy.focused());
        }
      }
    }
    assertTrue(String.join("\n", failures), failures.isEmpty());
  }

  private static List<Path> cases(Path exchange) throws Exception {
    try (var paths = Files.list(exchange.resolve("open"))) {
      List<Path> files = paths.sorted(Comparator.naturalOrder()).toList();
      assertEquals(24, files.size());
      return files;
    }
  }

  private static JSONObject json(Path file) throws Exception {
    return new JSONObject(Files.readString(file));
  }

  private static final class Hierarchy implements AutoCloseable {
    private final ActivityController<Activity> controller;
    private final RnbaseHardwareKeyScopeManager manager;
    private final ReactViewManager views;
    private final ThemedReactContext context;
    private final RnbaseHardwareKeyScope root;
    private final RnbaseHardwareKeyScope menu;
    private final RnbaseHardwareKeyScope registration;
    private final LinearLayout underlay;
    private final LinearLayout popupLayout;
    private final Map<String, ReactViewGroup> hosts = new HashMap<>();
    private final List<RnbaseHardwareKeyScope> excluded = new ArrayList<>();

    Hierarchy(JSONObject open) throws Exception {
      ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
      manager = new RnbaseHardwareKeyScopeManager();
      views = new ReactViewManager();
      controller = Robolectric.buildActivity(Activity.class).setup().visible();
      Activity activity = controller.get();
      context = new ThemedReactContext(new BridgeReactContext(activity), activity, "ControlledTriggerOrder", 2);
      root = scope(501);
      menu = scope(503);
      registration = scope(505);
      underlay = new LinearLayout(activity);
      underlay.setOrientation(LinearLayout.VERTICAL);
      popupLayout = new LinearLayout(activity);
      popupLayout.setOrientation(LinearLayout.VERTICAL);
      root.addView(underlay, new ViewGroup.LayoutParams(360, 200));
      root.addView(registration, new ViewGroup.LayoutParams(0, 0));
      root.addView(menu, new ViewGroup.LayoutParams(360, 200));
      menu.addView(popupLayout, new ViewGroup.LayoutParams(360, 200));
      commit(open);
      if (open.has("menu")) {
        JSONObject anchor = open.getJSONObject("menu");
        manager.setMenuTabAnchor(menu, JavaOnlyMap.of("tag", anchor.getInt("tag"),
            "backwardOnly", anchor.getBoolean("backwardOnly")));
        JavaOnlyArray rows = new JavaOnlyArray();
        JSONArray bindings = open.getJSONArray("menuBindings");
        for (int i = 0; i < bindings.length(); i++) {
          JSONObject entry = bindings.getJSONObject(i);
          rows.pushMap(JavaOnlyMap.of("tag", entry.getInt("tag"), "keys", args(entry.getJSONArray("keys"))));
        }
        manager.setMenuBindings(menu, rows);
      }
      if (open.has("triggerScope")) {
        manager.setInputTag(registration, open.getInt("triggerScope"));
        manager.setMenuTrigger(registration, true);
      }
      manager.setPopoverTabBindings(root, bindings(open.getJSONArray("popover")));
      // Use the stock manager prop delegate so this fixture also compiles against the baseline.
      if (manager.getNativeProps().containsKey("popupTabBindings") && open.has("popup")) {
        manager.updateProperties(root, new ReactStylesDiffMap(
            JavaOnlyMap.of("popupTabBindings", bindings(open.getJSONArray("popup")))));
      }
      if (manager.getNativeProps().containsKey("controlledPopupTabBindings")) {
        manager.updateProperties(root, new ReactStylesDiffMap(
            JavaOnlyMap.of("controlledPopupTabBindings", bindings(open.getJSONArray("controlled")))));
      }
      activity.setContentView(root);
      layout();
      controller.windowFocusChanged(true);
      focus("backward".equals(open.getString("direction")) ? "trigger" : "inside");
    }

    private RnbaseHardwareKeyScope scope(int id) {
      RnbaseHardwareKeyScope view = (RnbaseHardwareKeyScope) manager.createViewInstance(context);
      view.setId(id);
      view.setFocusable(false);
      return view;
    }

    void commit(JSONObject snapshot) throws Exception {
      JSONArray current = snapshot.getJSONArray("hosts");
      List<String> live = new ArrayList<>();
      for (int i = 0; i < current.length(); i++) live.add(current.getJSONObject(i).getString("id"));
      for (String id : List.copyOf(hosts.keySet())) {
        if (live.contains(id)) continue;
        ReactViewGroup view = hosts.remove(id);
        if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
      }
      int underlayIndex = 0;
      for (int i = 0; i < current.length(); i++) {
        JSONObject props = current.getJSONObject(i);
        String id = props.getString("id");
        ReactViewGroup view = hosts.computeIfAbsent(id, key -> views.createViewInstance(context));
        boolean mounted = view.getParent() != null;
        view.setId(props.getInt("tag"));
        if (!mounted) views.setAccessible(view, props.optBoolean("accessible"));
        views.setFocusable(view, props.optBoolean("focusable"));
        if (props.has("disabled")) views.setViewState(view, JavaOnlyMap.of("disabled", props.getBoolean("disabled")));
        view.setVisibility("none".equals(props.optString("display")) ? View.GONE : View.VISIBLE);
        ViewGroup parent = switch (id) {
          case "popup" -> popupLayout;
          case "inside" -> hosts.get("popup");
          default -> underlay;
        };
        int index = parent == underlay ? underlayIndex++ : 0;
        if (parent.indexOfChild(view) != index) {
          if (mounted) parent.removeView(view);
          parent.addView(view, index, new ViewGroup.LayoutParams(180, 40));
        }
      }
      for (RnbaseHardwareKeyScope scope : excluded) root.removeView(scope);
      excluded.clear();
      JSONArray tags = snapshot.optJSONArray("excluded");
      if (tags != null) {
        for (int i = 0; i < tags.length(); i++) {
          RnbaseHardwareKeyScope scope = scope(507 + i * 2);
          manager.updateProperties(scope, new ReactStylesDiffMap(
              JavaOnlyMap.of("inputTag", tags.getInt(i), "skipKeyboardTab", true)));
          root.addView(scope, new ViewGroup.LayoutParams(0, 0));
          excluded.add(scope);
        }
      }
      layout();
    }

    private void layout() {
      root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
      root.layout(0, 0, 360, 640);
      underlay.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(240, View.MeasureSpec.EXACTLY));
      underlay.layout(0, 0, 360, 240);
      menu.layout(0, 300, 360, 500);
      popupLayout.layout(0, 0, 360, 200);
      ReactViewGroup popup = hosts.get("popup");
      if (popup != null) popup.layout(0, 0, 180, 80);
      ReactViewGroup inside = hosts.get("inside");
      if (inside != null) inside.layout(0, 0, 180, 40);
    }

    JSONObject keyDown(JSONObject open) throws Exception {
      boolean backward = "backward".equals(open.getString("direction"));
      AndroidMenuTabBridgeTest.EventBridge.events.clear();
      int meta = backward ? KeyEvent.META_SHIFT_ON : 0;
      boolean down = root.dispatchKeyEvent(new KeyEvent(100, 100, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB, 0, meta));
      JSONObject result = new JSONObject();
      if (!AndroidMenuTabBridgeTest.EventBridge.events.isEmpty()) {
        assertTrue(down);
        assertEquals(1, AndroidMenuTabBridgeTest.EventBridge.events.size());
        WritableMap event = AndroidMenuTabBridgeTest.EventBridge.events.get(0).internal_getEventData$ReactAndroid();
        result.put("payload", new JSONObject(event.toHashMap()));
        assertTrue(root.dispatchKeyEvent(
            new KeyEvent(100, 101, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_TAB, 1, meta)));
        assertEquals(1, AndroidMenuTabBridgeTest.EventBridge.events.size());
      } else {
        // Android's ordinary ViewRoot traversal runs after the scope delegates the key.
        View next = FocusFinder.getInstance().findNextFocus(root, root.findFocus(),
            backward ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD);
        for (Map.Entry<String, ReactViewGroup> host : hosts.entrySet()) {
          if (host.getValue() == next) result.put("focus", host.getKey());
        }
      }
      boolean up = root.dispatchKeyEvent(new KeyEvent(100, 101, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_TAB, 0, meta));
      if (result.has("payload")) {
        assertTrue(up);
        assertEquals(1, AndroidMenuTabBridgeTest.EventBridge.events.size());
      }
      return result;
    }

    void focus(String id) {
      assertTrue(id, hosts.get(id).requestFocusFromTouch());
    }

    void focusExternal() {
      ReactViewGroup view = views.createViewInstance(context);
      view.setId(997);
      views.setFocusable(view, true);
      underlay.addView(view, new ViewGroup.LayoutParams(180, 40));
      hosts.put("external", view);
      layout();
      focus("external");
    }

    String focused() {
      return hosts.entrySet().stream().filter(entry -> entry.getValue() == root.findFocus())
          .map(Map.Entry::getKey).findFirst().orElse("none");
    }

    void command(String name, JSONArray values) throws Exception {
      manager.receiveCommand(name.equals("focusMenuTabTarget") ? registration : root, name, args(values));
    }

    @Override
    public void close() {
      controller.pause().stop().destroy();
    }
  }

  private static JavaOnlyArray args(JSONArray values) throws Exception {
    JavaOnlyArray array = new JavaOnlyArray();
    for (int i = 0; i < values.length(); i++) {
      Object value = values.get(i);
      if (value instanceof Boolean) array.pushBoolean((Boolean) value);
      else if (value instanceof Number) array.pushInt(((Number) value).intValue());
      else array.pushString((String) value);
    }
    return array;
  }

  private static JavaOnlyArray bindings(JSONArray bindings) throws Exception {
    JavaOnlyArray array = new JavaOnlyArray();
    for (int i = 0; i < bindings.length(); i++) {
      JSONObject row = bindings.getJSONObject(i);
      array.pushMap(JavaOnlyMap.of("id", row.getInt("id"), "popupTag", row.getInt("popupTag"),
          "triggerTag", row.getInt("triggerTag"), "backwardOnly", row.optBoolean("backwardOnly")));
    }
    return array;
  }
}
