package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.res.Resources;
import android.graphics.Rect;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.LinearLayout;
import com.facebook.react.R;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.modules.systeminfo.ReactNativeVersion;
import com.facebook.react.touch.JSResponderHandler;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ReactStylesDiffMap;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.ViewManager;
import com.facebook.react.uimanager.events.BlackHoleEventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
import com.facebook.react.views.text.ReactTextView;
import com.facebook.react.views.text.ReactTextViewManager;
import com.facebook.react.views.textinput.ReactTextInputManager;
import com.facebook.react.views.view.ReactViewManager;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.util.ReflectionHelpers;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "w400dp-h720dp-mdpi")
public class ChoiceLabelWindowTest {
  @Test public void readsMountedChoiceLabelNodes() throws Exception {
    replay("rnbase.choiceLabelExchange", "choice-label-cases.json", (projection, root) -> projection.read());
  }

  @Test public void readsMountedModalAccessibilityTraversal() throws Exception {
    replay("rnbase.modalInsideExchange", "modal-inside-cases.json", Projection::readTraversal);
  }

  @Test public void readsMountedOtpSlotLabelNodes() throws Exception {
    replay("rnbase.otpLabelExchange", "otp-label-cases.json", Projection::readOtpLabels);
  }

  @FunctionalInterface
  private interface ReadFrame {
    JSONObject read(Projection projection, View root) throws Exception;
  }

  private static void replay(String property, String casesFile, ReadFrame reader) throws Exception {
    String path = System.getProperty(property);
    Assume.assumeNotNull(path);
    assertEquals(88, ReactNativeVersion.VERSION.get("minor"));
    assertEquals(1, ReactNativeVersion.VERSION.get("patch"));
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    Path directory = Path.of(path);
    JSONArray cases = new JSONArray(read(directory.resolve(casesFile)));
    for (int index = 0; index < cases.length(); index++) {
      String id = cases.getString(index);
      JSONArray frames = new JSONArray(read(directory.resolve(id + "-tree.json")));
      var output = new JSONObject();
      try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
        Activity activity = controller.get();
        shadowOf(activity.getSystemService(AccessibilityManager.class)).setEnabled(true);
        DisplayMetricsHolder.initDisplayMetrics(activity);
        var react = new ReplayReactContext(activity);
        var root = new LinearLayout(activity);
        root.setOrientation(LinearLayout.VERTICAL);
        activity.setContentView(root);
        controller.windowFocusChanged(true);
        var projection = new Projection(new ThemedReactContext(react, withReactStrings(activity), "ChoiceLabel", 1));
        for (int step = 0; step < frames.length(); step++) {
          JSONObject frame = frames.getJSONObject(step);
          projection.named.clear();
          JSONObject tree = frame.getJSONObject("tree");
          if (root.getChildCount() > 0 && root.getChildAt(0).getId() != tree.getInt("tag")) {
            root.removeAllViews();
          }
          projection.sync(root, tree, 0);
          shadowOf(Looper.getMainLooper()).idle();
          View decor = activity.getWindow().getDecorView();
          decor.measure(View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY),
              View.MeasureSpec.makeMeasureSpec(720, View.MeasureSpec.EXACTLY));
          decor.layout(0, 0, 400, 720);
          // Seed the window bounds that the real ViewRoot clipping check normally gets from WMS.
          Object window = ReflectionHelpers.callInstanceMethod(decor, "getViewRootImpl");
          ReflectionHelpers.setField(window, "mWidth", decor.getWidth());
          ReflectionHelpers.setField(window, "mHeight", decor.getHeight());
          Object attachInfo = ReflectionHelpers.getField(window, "mAttachInfo");
          ReflectionHelpers.setField(attachInfo, "mWindowVisibility", View.VISIBLE);
          layout(root, 0);
          output.put(frame.getString("name"), reader.read(projection, root));
        }
      }
      Path result = directory.resolve(id + "-nodes.json");
      Path temporary = result.resolveSibling(result.getFileName() + ".tmp");
      Files.writeString(temporary, output.toString());
      Files.move(temporary, result, StandardCopyOption.ATOMIC_MOVE);
    }
  }

  private static final class ReplayReactContext extends BridgeReactContext
      implements EventDispatcherProvider {
    ReplayReactContext(Context context) { super(context); }

    @Override public <T extends NativeModule> T getNativeModule(Class<T> type) { return null; }

    @Override public EventDispatcher getEventDispatcher() { return BlackHoleEventDispatcher.INSTANCE; }
  }

  // This JVM harness has the React Android classes and resource IDs without its resource table.
  private static Context withReactStrings(Context base) {
    Resources original = base.getResources();
    var resources = new Resources(original.getAssets(), original.getDisplayMetrics(), original.getConfiguration()) {
      @Override public String getString(int id) {
        if (id == R.string.link_description) return "Link";
        if (id == R.string.radiogroup_description) return "Radio Group";
        if (id == R.string.combobox_description) return "Combo Box";
        return original.getString(id);
      }
    };
    return new ContextWrapper(base) {
      @Override public Resources getResources() { return resources; }
    };
  }

  private static String read(Path file) throws Exception {
    long until = System.nanoTime() + 180_000_000_000L;
    while (!Files.isRegularFile(file) && System.nanoTime() < until) Thread.sleep(10);
    return Files.readString(file);
  }

  // Fabric's layout engine is out of process in this replay. Give each child a visible row.
  private static int layout(View view, int top) {
    int height = 0;
    if (view instanceof ViewGroup group) {
      for (int i = 0; i < group.getChildCount(); i++) height += layout(group.getChildAt(i), height);
    }
    height = Math.max(30, height);
    view.measure(View.MeasureSpec.makeMeasureSpec(300, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
    view.layout(0, top, 300, top + height);
    return height;
  }

  private static Object value(Object value) throws Exception {
    if (value instanceof JSONObject source) {
      var pairs = new ArrayList<Object>();
      for (var keys = source.keys(); keys.hasNext();) {
        String key = keys.next();
        pairs.add(key);
        pairs.add(value(source.get(key)));
      }
      return JavaOnlyMap.of(pairs.toArray());
    }
    if (value instanceof JSONArray source) {
      var array = new JavaOnlyArray();
      for (int i = 0; i < source.length(); i++) array.pushString(source.getString(i));
      return array;
    }
    return value == JSONObject.NULL ? null : value;
  }

  private static Object stringOrNull(Object value) {
    return value == null ? JSONObject.NULL : value.toString();
  }

  private static String nodeId(AccessibilityNodeInfo node) {
    return Long.toString(ReflectionHelpers.<Long>callInstanceMethod(node, "getSourceNodeId"));
  }

  private static JSONObject identity(AccessibilityNodeInfo node) throws Exception {
    return new JSONObject().put("testID", stringOrNull(node.getViewIdResourceName()))
        .put("nodeId", nodeId(node)).put("text", stringOrNull(node.getText()))
        .put("description", stringOrNull(node.getContentDescription()));
  }

  private static void snapshotNodes(View view, Map<String, AccessibilityNodeInfo> nodes) {
    var node = view.createAccessibilityNodeInfo();
    nodes.put(nodeId(node), node);
    if (view instanceof ViewGroup group) {
      for (int index = 0; index < group.getChildCount(); index++) snapshotNodes(group.getChildAt(index), nodes);
    }
  }

  private static void collectChildren(AccessibilityNodeInfo node,
      Map<String, AccessibilityNodeInfo> snapshots, JSONArray result, Set<String> seen) throws Exception {
    String id = nodeId(node);
    assertTrue("accessibility node is only reached once: " + id, seen.add(id));
    if (node.getViewIdResourceName() != null) result.put(identity(node));
    for (int index = 0; index < node.getChildCount(); index++) {
      long childId = ReflectionHelpers.callInstanceMethod(node, "getChildId",
          ReflectionHelpers.ClassParameter.from(int.class, index));
      AccessibilityNodeInfo child = snapshots.get(Long.toString(childId));
      assertTrue("stock child " + childId + " is mounted and can be traversed from " + id, child != null);
      collectChildren(child, snapshots, result, seen);
    }
  }

  private static JSONArray nativeTree(View root, int flags, Set<String> reached) throws Exception {
    Object attachInfo = ReflectionHelpers.getField(root, "mAttachInfo");
    int previousFlags = ReflectionHelpers.getField(attachInfo, "mAccessibilityFetchFlags");
    var tree = new JSONArray();
    try {
      // Use the same fetch flags as Android's accessibility interaction controller. The app-process
      // getChild connection forcibly includes unimportant views, so join the framework child IDs
      // to attached node snapshots built with the selected flags in effect.
      ReflectionHelpers.setField(attachInfo, "mAccessibilityFetchFlags", flags);
      var snapshots = new HashMap<String, AccessibilityNodeInfo>();
      snapshotNodes(root, snapshots);
      var rootNode = root.createAccessibilityNodeInfo();
      collectChildren(rootNode, snapshots, tree, reached);
    } finally {
      ReflectionHelpers.setField(attachInfo, "mAccessibilityFetchFlags", previousFlags);
    }
    return tree;
  }

  private static final class Projection {
    final ThemedReactContext context;
    final ReactViewManager views = new ReactViewManager();
    final ReactTextViewManager texts = new ReactTextViewManager();
    final ReactTextInputManager inputs = new ReactTextInputManager();
    final JSResponderHandler responder = new JSResponderHandler();
    final Map<Integer, View> mounted = new HashMap<>();
    final Map<Integer, JSONObject> previous = new HashMap<>();
    final Map<String, View> named = new LinkedHashMap<>();

    Projection(ThemedReactContext context) { this.context = context; }

    @SuppressWarnings({"rawtypes", "unchecked"})
    void sync(ViewGroup parent, JSONObject node, int index) throws Exception {
      int tag = node.getInt("tag");
      JSONObject props = node.getJSONObject("props");
      JSONObject old = previous.put(tag, props);
      var differences = new JSONObject();
      for (var keys = props.keys(); keys.hasNext();) {
        String key = keys.next();
        if (old == null || !String.valueOf(old.opt(key)).equals(String.valueOf(props.get(key))))
          differences.put(key, props.get(key));
      }
      if (old != null) for (var keys = old.keys(); keys.hasNext();) {
        String key = keys.next();
        if (!props.has(key)) differences.put(key, JSONObject.NULL);
      }
      var diff = new ReactStylesDiffMap((JavaOnlyMap) value(differences));
      ViewManager manager = switch (node.optString("name")) {
        case "AndroidTextInput" -> inputs;
        default -> node.has("text") ? texts : views;
      };
      View view = mounted.get(tag);
      if (view == null) {
        view = manager.createView(tag, context, diff, null, responder);
        mounted.put(tag, view);
      } else if (differences.length() != 0) {
        manager.updateProperties(view, diff);
      }
      // The renderer supplies the flattened RawText string instead of Fabric's text measurement state.
      if (view instanceof ReactTextView text) text.setText(node.getString("text"));
      if (view.getParent() == null) parent.addView(view, index);
      if (props.has("testID")) named.put(props.getString("testID"), view);
      if (view instanceof ViewGroup group) {
        JSONArray children = node.getJSONArray("children");
        var tags = new HashSet<Integer>();
        for (int child = 0; child < children.length(); child++) tags.add(children.getJSONObject(child).getInt("tag"));
        for (int child = group.getChildCount() - 1; child >= 0; child--) {
          if (!tags.contains(group.getChildAt(child).getId())) group.removeViewAt(child);
        }
        for (int child = 0; child < children.length(); child++) sync(group, children.getJSONObject(child), child);
      }
    }

    JSONObject read() throws Exception {
      var result = new JSONObject();
      for (var entry : named.entrySet()) {
        View view = entry.getValue();
        assertTrue(view.isAttachedToWindow());
        AccessibilityNodeInfo node = view.createAccessibilityNodeInfo();
        node.setQueryFromAppProcessEnabled(view, true);
        AccessibilityNodeInfo label = node.getLabeledBy();
        result.put(entry.getKey(), identity(node).put("tag", view.getId())
            .put("visible", node.isVisibleToUser()).put("windowId", node.getWindowId())
            .put("globalVisible", view.getGlobalVisibleRect(new Rect()))
            .put("connectionId", ReflectionHelpers.<Integer>callInstanceMethod(node, "getConnectionId"))
            .put("labeledByNodeId", Long.toString(ReflectionHelpers.<Long>getField(node, "mLabeledById")))
            .put("nativeID", stringOrNull(view.getTag(R.id.view_tag_native_id)))
            .put("labelTag", stringOrNull(view.getTag(R.id.labelled_by)))
            .put("nameTag", stringOrNull(view.getTag(R.id.accessibility_label)))
            .put("hintTag", stringOrNull(view.getTag(R.id.accessibility_hint)))
            .put("tooltip", stringOrNull(node.getTooltipText()))
            .put("className", stringOrNull(node.getClassName())).put("checkable", node.isCheckable())
            .put("label", label == null ? JSONObject.NULL : identity(label)));
      }
      return result;
    }

    JSONObject readTraversal(View root) throws Exception {
      var reached = new HashSet<String>();
      int reportIds = ReflectionHelpers.getStaticField(AccessibilityNodeInfo.class,
          "FLAG_SERVICE_REQUESTS_REPORT_VIEW_IDS");
      int includeUnimportant = ReflectionHelpers.getStaticField(AccessibilityNodeInfo.class,
          "FLAG_SERVICE_REQUESTS_INCLUDE_NOT_IMPORTANT_VIEWS");
      var tree = nativeTree(root, reportIds, reached);
      var inspection = nativeTree(root, reportIds | includeUnimportant, new HashSet<>());

      var views = new JSONObject();
      for (var entry : named.entrySet()) {
        View view = entry.getValue();
        assertTrue(view.isAttachedToWindow());
        var actual = view.createAccessibilityNodeInfo();
        var ancestors = new JSONArray();
        for (var ancestor = view.getParent(); ancestor instanceof View parent;
            ancestor = ancestor.getParent()) {
          ancestors.put(new JSONObject().put("tag", parent.getId())
              .put("importance", parent.getImportantForAccessibility()));
        }
        views.put(entry.getKey(), identity(actual).put("tag", view.getId())
            .put("reachable", reached.contains(nodeId(actual)))
            .put("importantForService", actual.isImportantForAccessibility())
            .put("importance", view.getImportantForAccessibility()).put("ancestors", ancestors));
      }
      return new JSONObject().put("traversal", tree).put("inspection", inspection).put("views", views);
    }

    JSONObject readOtpLabels(View root) throws Exception {
      int reportIds = ReflectionHelpers.getStaticField(AccessibilityNodeInfo.class,
          "FLAG_SERVICE_REQUESTS_REPORT_VIEW_IDS");
      var traversal = nativeTree(root, reportIds, new HashSet<>());
      return new JSONObject().put("views", read()).put("traversal", traversal);
    }
  }
}
