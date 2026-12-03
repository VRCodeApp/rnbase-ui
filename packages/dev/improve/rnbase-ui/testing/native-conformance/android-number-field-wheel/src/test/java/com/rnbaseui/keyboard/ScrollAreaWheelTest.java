package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ScrollView;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReactContext;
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
import com.facebook.react.views.scroll.ReactHorizontalScrollView;
import com.facebook.react.views.scroll.ReactScrollView;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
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
    ScrollAreaWheelTest.EventBridge.class, NumberFieldWheelTest.MapFactory.class,
    NumberFieldWheelTest.MouseCursor.class,
})
public class ScrollAreaWheelTest {
  private static final int EXTENT = 800;
  private static final int ROOT_TAG = 21;
  private static final int TRACK_TAG = 23;
  private static final int VIEWPORT_TAG = 25;
  private static final int ANCESTOR_SCROLL = 80;

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge {
    private static final List<Event<?>> events = new ArrayList<>();

    @Implementation
    protected static EventDispatcher getEventDispatcher(ReactContext context) { return null; }

    @Implementation
    protected static EventDispatcher getEventDispatcherForReactTag(ReactContext context, int tag) {
      return (EventDispatcher) Proxy.newProxyInstance(EventDispatcher.class.getClassLoader(),
          new Class<?>[] { EventDispatcher.class }, (proxy, method, args) -> {
            if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
            return null;
          });
    }
  }

  private ActivityController<Activity> controller;
  private ThemedReactContext context;
  private ReactViewManager manager;
  private ScrollView ancestorY;
  private HorizontalScrollView ancestorX;
  private int parentCallsX;
  private int parentCallsY;
  private ReactViewGroup root;
  private ReactViewGroup track;
  private ViewGroup viewport;
  private boolean horizontal;
  private boolean rtl;
  private long time;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    EventBridge.events.clear();
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetrics(activity);
    BridgeReactContext application = new BridgeReactContext(activity) {
      @Override public boolean isBridgeless() { return true; }
      @Override public boolean hasActiveReactInstance() { return true; }
    };
    context = new ThemedReactContext(application, activity, "ScrollAreaWheelTest", 2);
    manager = (ReactViewManager) new RnbaseHardwareKeyboardPackage().createViewManagers(null)
        .stream().filter(candidate -> "RnbaseScrollAreaWheel".equals(candidate.getName()))
        .findFirst().orElseThrow(() -> new AssertionError("packed ScrollArea wheel manager missing"));
    assertEquals("onScrollAreaWheel", ((Map<?, ?>) manager.getExportedCustomDirectEventTypeConstants()
        .get("topScrollAreaWheel")).get("registrationName"));

    ancestorY = new ScrollView(activity) {
      @Override public boolean onGenericMotionEvent(MotionEvent event) {
        if (event.getActionMasked() == MotionEvent.ACTION_SCROLL) parentCallsY++;
        return super.onGenericMotionEvent(event);
      }
    };
    ancestorX = new HorizontalScrollView(activity) {
      @Override public boolean onGenericMotionEvent(MotionEvent event) {
        if (event.getActionMasked() == MotionEvent.ACTION_SCROLL) parentCallsX++;
        return super.onGenericMotionEvent(event);
      }
    };
    FrameLayout content = new FrameLayout(activity);
    content.setMinimumWidth(1200);
    content.setMinimumHeight(1200);
    root = manager.createViewInstance(context);
    root.setId(ROOT_TAG);
    FrameLayout.LayoutParams rootParams = new FrameLayout.LayoutParams(200, 200);
    rootParams.leftMargin = 120;
    rootParams.topMargin = 120;
    content.addView(root, rootParams);
    ancestorX.addView(content, 1200, 1200);
    ancestorY.addView(ancestorX, 320, 1200);
    activity.setContentView(ancestorY);
    ancestorY.measure(exactly(320), exactly(400));
    ancestorY.layout(0, 0, 320, 400);
    content.measure(exactly(1200), exactly(1200));
    content.layout(0, 0, 1200, 1200);
    controller.windowFocusChanged(true);
  }

  @After
  public void unmount() {
    if (controller != null) controller.pause().stop().destroy();
  }

  @Test
  public void replaysPinnedWheelRowsThroughTheStockScrollViews() throws Exception {
    JSONObject rows = new JSONObject();

    show(true, true, true);
    sample(rows, 781, 0, -50, 0, 0, 50, true);

    show(true, false, true);
    sample(rows, 789, 0, -50, 0, 0, 0, false);
    sample(rows, 789, 790, 50, 0, 0, 800, true);
    sample(rows, 789, 800, 50, 0, 0, 800, false);

    show(true, true, true);
    sample(rows, 803, 0, 50, 0, 0, 0, false);
    sample(rows, 803, 100, 50, 0, 0, 50, true);
    sample(rows, 803, 790, -50, 0, 0, 800, true);
    sample(rows, 803, 800, -50, 0, 0, 800, false);
    sample(rows, 803, 10, 50, 0, 0, 0, true);

    show(false, false, true);
    sample(rows, 825, 0, 0, -50, 0, 0, false);
    sample(rows, 825, 790, 0, 50, 0, 800, true);
    sample(rows, 825, 800, 0, 50, 0, 800, false);
    sample(rows, 839, 400, 0, 50, 0, 450, true);
    sample(rows, 839, 800, 0, 50, 0, 800, false);
    sample(rows, 839, 0, 0, -50, 0, 0, false);
    sample(rows, 856, 400, 0, 0, 0, 400, false);
    sample(rows, 867, 400, 0, 50, KeyEvent.META_CTRL_LEFT_ON, 400, false);
    sample(rows, 878, 0, 0, 50, 0, 50, true);

    show(true, false, true);
    sample(rows, 886, 0, 50, 0, 0, 50, true);

    show(false, false, true);
    sample(rows, 894, 800, 0, 50, 0, 800, false);

    show(true, true, false);
    assertEquals(1, root.getChildCount());
    View growingContent = viewport.getChildAt(0);
    assertEquals(200, growingContent.getWidth());
    growingContent.measure(exactly(1000), exactly(200));
    growingContent.layout(0, 0, 1000, 200);
    mountTrack();
    registerTrack(true);
    sample(rows, 905, 0, -50, 0, 0, 50, true);

    Files.writeString(Path.of(System.getProperty("rnbase.wheel.scrollAreaReceipt")),
        rows.toString(2) + "\n");
  }

  @Test
  public void mixedAxesSourceSubstitutionAndTouchDoNotClaimTheWrongInput() throws Exception {
    show(false, false, true);
    sample(new JSONObject(), 0, 400, 150, 50, KeyEvent.META_SHIFT_LEFT_ON, 450, true);
    sample(new JSONObject(), 0, 400, 50, 0, 0, 400, false);

    int count = EventBridge.events.size();
    place(400);
    send(0, 50, 0, InputDevice.SOURCE_STYLUS, MotionEvent.ACTION_SCROLL, 196, 80);
    assertEquals(count, EventBridge.events.size());

    place(400);
    track.setPointerEvents(PointerEvents.NONE);
    send(0, 50, 0, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL, 196, 80);
    assertEquals(count, EventBridge.events.size());
    assertTrue(logicalOffset() > 400);

    place(400);
    // A native touch drag inside the stock viewport goes through Android touch dispatch.
    send(0, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, MotionEvent.ACTION_DOWN, 80, 150);
    send(0, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, MotionEvent.ACTION_MOVE, 80, 75);
    send(0, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, MotionEvent.ACTION_MOVE, 80, 30);
    send(0, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, MotionEvent.ACTION_UP, 80, 30);
    assertEquals(count, EventBridge.events.size());
    assertTrue(logicalOffset() > 400 || ancestorY.getScrollY() > ANCESTOR_SCROLL);

    show(true, false, true);
    ReactScrollView behindTrack = new ReactScrollView(context);
    behindTrack.setId(29);
    View content = new ReactViewGroup(context);
    behindTrack.addView(content, 200, 1000);
    root.addView(behindTrack, 0, new ViewGroup.LayoutParams(200, 200));
    behindTrack.measure(exactly(200), exactly(200));
    behindTrack.layout(0, 0, 200, 200);
    content.layout(0, 0, 200, 1000);
    behindTrack.scrollTo(0, 400);
    sample(new JSONObject(), 0, 400, 0, 50, 0, 400, false);
    assertEquals(400, behindTrack.getScrollY());
  }

  private void show(boolean horizontal, boolean rtl, boolean visible) {
    this.horizontal = horizontal;
    this.rtl = rtl;
    root.removeAllViews();
    root.setLayoutDirection(rtl ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
    viewport = horizontal ? new ReactHorizontalScrollView(context) : new ReactScrollView(context);
    viewport.setId(VIEWPORT_TAG);
    View content = new ReactViewGroup(context);
    int width = horizontal && visible ? 1000 : 200;
    int height = !horizontal && visible ? 1000 : 200;
    viewport.addView(content, width, height);
    root.addView(viewport, 200, 200);
    track = new ReactViewGroup(context);
    track.setId(TRACK_TAG);
    ReactViewGroup thumb = new ReactViewGroup(context);
    thumb.setId(27);
    track.addView(thumb, horizontal ? 40 : 8, horizontal ? 8 : 40);
    // Fabric supplies exact child layout coordinates for ReactViewGroup and the scroll hosts.
    viewport.measure(exactly(200), exactly(200));
    content.measure(exactly(width), exactly(height));
    viewport.layout(0, 0, 200, 200);
    content.layout(0, 0, width, height);
    thumb.layout(0, 0, horizontal ? 40 : 8, horizontal ? 8 : 40);
    if (visible) mountTrack();
    registerTrack(visible);
    assertTrue(viewport.isAttachedToWindow());
    assertEquals(200, root.getWidth());
  }

  private void mountTrack() {
    root.addView(track, horizontal ? 200 : 8, horizontal ? 8 : 200);
    track.layout(horizontal ? 0 : 192, horizontal ? 192 : 0, 200, 200);
  }

  private void registerTrack(boolean visible) {
    manager.updateProperties(root, new ReactStylesDiffMap(JavaOnlyMap.of(
        "wheelTrackX", horizontal && visible ? TRACK_TAG : 0,
        "wheelTrackY", !horizontal && visible ? TRACK_TAG : 0,
        "wheelViewportX", horizontal ? VIEWPORT_TAG : 0,
        "wheelViewportY", horizontal ? 0 : VIEWPORT_TAG)));
  }

  private void sample(JSONObject rows, int line, int before, int dx, int dy, int modifiers,
      int after, boolean consumed) throws Exception {
    place(before);
    int count = EventBridge.events.size();
    boolean handled = send(dx, dy, modifiers, InputDevice.SOURCE_MOUSE, MotionEvent.ACTION_SCROLL,
        horizontal ? 30 : 196, horizontal ? 196 : 30);
    assertEquals("line " + line, after, logicalOffset());
    assertEquals(count + (consumed ? 1 : 0), EventBridge.events.size());
    JSONObject sample = new JSONObject();
    sample.put("axis", horizontal ? "x" : "y");
    sample.put("rtl", rtl);
    sample.put("before", before);
    sample.put("after", after);
    sample.put("deltaX", dx);
    sample.put("deltaY", dy);
    sample.put("ctrlKey", (modifiers & KeyEvent.META_CTRL_MASK) != 0);
    sample.put("ancestorX", ancestorX.getScrollX());
    sample.put("ancestorY", ancestorY.getScrollY());
    sample.put("ancestorCallsX", parentCallsX);
    sample.put("ancestorCallsY", parentCallsY);
    if (consumed) {
      assertTrue(handled);
      assertEquals(0, parentCallsX + parentCallsY);
      assertEquals(ANCESTOR_SCROLL, ancestorX.getScrollX());
      assertEquals(ANCESTOR_SCROLL, ancestorY.getScrollY());
      Event<?> event = EventBridge.events.get(count);
      assertEquals("topScrollAreaWheel", event.getEventName());
      assertEquals(ROOT_TAG, event.getViewTag());
      assertFalse(event.canCoalesce());
      Method method = event.getClass().getDeclaredMethod("getEventData");
      method.setAccessible(true);
      WritableMap payload = (WritableMap) method.invoke(event);
      assertEquals(horizontal, payload.getBoolean("horizontal"));
      assertEquals(TRACK_TAG, payload.getInt("trackTag"));
      assertEquals(VIEWPORT_TAG, payload.getInt("viewportTag"));
      sample.put("event", new JSONObject(payload.toHashMap()));
    } else {
      assertEquals(1, parentCallsX);
      assertEquals(ANCESTOR_SCROLL + dx, ancestorX.getScrollX());
      assertEquals(ANCESTOR_SCROLL + dy, ancestorY.getScrollY());
      if (dx == 0 && dy == 0) assertFalse(handled);
    }
    rows.append(Integer.toString(line), sample);
  }

  private int logicalOffset() {
    if (!horizontal) return viewport.getScrollY();
    return rtl ? EXTENT - viewport.getScrollX() : viewport.getScrollX();
  }

  private void place(int offset) {
    viewport.scrollTo(horizontal ? (rtl ? EXTENT - offset : offset) : 0, horizontal ? 0 : offset);
    ancestorY.scrollTo(0, ANCESTOR_SCROLL);
    ancestorX.scrollTo(ANCESTOR_SCROLL, 0);
    parentCallsX = parentCallsY = 0;
    assertEquals(offset, logicalOffset());
    assertEquals("horizontal ancestor width/child " + ancestorX.getWidth() + "/"
        + ancestorX.getChildAt(0).getWidth(), ANCESTOR_SCROLL, ancestorX.getScrollX());
    assertEquals("vertical ancestor", ANCESTOR_SCROLL, ancestorY.getScrollY());
  }

  private boolean send(int deltaX, int deltaY, int modifiers, int source, int action,
      int localX, int localY) {
    ViewConfiguration configuration = ViewConfiguration.get(context);
    MotionEvent.PointerCoords coordinates = new MotionEvent.PointerCoords();
    coordinates.x = localX + root.getLeft() - ancestorX.getScrollX();
    coordinates.y = localY + root.getTop() - ancestorY.getScrollY();
    coordinates.pressure = 1;
    coordinates.setAxisValue(MotionEvent.AXIS_HSCROLL,
        deltaX / configuration.getScaledHorizontalScrollFactor());
    coordinates.setAxisValue(MotionEvent.AXIS_VSCROLL,
        -deltaY / configuration.getScaledVerticalScrollFactor());
    MotionEvent.PointerProperties pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = source == InputDevice.SOURCE_MOUSE ? MotionEvent.TOOL_TYPE_MOUSE
        : source == InputDevice.SOURCE_TOUCHSCREEN ? MotionEvent.TOOL_TYPE_FINGER
        : MotionEvent.TOOL_TYPE_STYLUS;
    MotionEvent event = MotionEvent.obtain(1, time += 30, action, 1,
        new MotionEvent.PointerProperties[] { pointer }, new MotionEvent.PointerCoords[] { coordinates },
        modifiers, 0, 1, 1, 0, 0, source, 0);
    try {
      return source == InputDevice.SOURCE_TOUCHSCREEN ? ancestorY.dispatchTouchEvent(event)
          : ancestorY.dispatchGenericMotionEvent(event);
    } finally {
      event.recycle();
    }
  }

  private static int exactly(int size) {
    return View.MeasureSpec.makeMeasureSpec(size, View.MeasureSpec.EXACTLY);
  }
}
