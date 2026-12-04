import static org.junit.Assert.assertEquals;

import android.app.Activity;
import android.view.MotionEvent;
import com.facebook.react.ReactRootView;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.uimanager.JSPointerDispatcher;
import com.facebook.react.uimanager.JSTouchDispatcher;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.events.BlackHoleEventDispatcher;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
import com.facebook.react.uimanager.events.FabricEventDispatcher;
import com.facebook.react.uimanager.events.RCTModernEventEmitter;
import java.lang.reflect.Proxy;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;

public class ReactInputTestRoot extends ReactRootView {
  // Keep the stock event dispatchers and replace their JNI map and array allocations.
  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory {
    @Implementation protected static WritableMap createMap() { return new JavaOnlyMap(); }
    @Implementation protected static WritableArray createArray() { return new JavaOnlyArray(); }
  }

  static class Context extends BridgeReactContext implements EventDispatcherProvider {
    EventDispatcher dispatcher = BlackHoleEventDispatcher.INSTANCE;
    Context(Activity activity) { super(activity); }
    @Override public boolean isBridgeless() { return true; }
    @Override public boolean isOnUiQueueThread() { return UiThreadUtil.isOnUiThread(); }
    @Override public EventDispatcher getEventDispatcher() { return dispatcher; }
  }

  private final JSTouchDispatcher dispatcher = new JSTouchDispatcher(this);
  private final EventDispatcher transport;
  private JSPointerDispatcher pointerDispatcher;
  private JSONArray events = new JSONArray();

  ReactInputTestRoot(ThemedReactContext context, int surface) {
    this(context, surface, null);
  }

  ReactInputTestRoot(ThemedReactContext context, int surface, Context application) {
    super(context);
    setRootViewTag(surface);
    setIsFabric(true);
    var emitter = (RCTModernEventEmitter) Proxy.newProxyInstance(
        RCTModernEventEmitter.class.getClassLoader(), new Class<?>[] { RCTModernEventEmitter.class },
        (proxy, method, args) -> {
          assertEquals("receiveEvent", method.getName());
          assertEquals(surface, args[0]);
          var payload = (ReadableMap) args[5];
          events.put(new JSONObject().put("type", args[2]).put("payload", jsonMap(payload)));
          return null;
        });
    if (application != null) {
      transport = new FabricEventDispatcher(application, emitter);
      application.dispatcher = transport;
      return;
    }
    transport = (EventDispatcher) Proxy.newProxyInstance(
        EventDispatcher.class.getClassLoader(), new Class<?>[] { EventDispatcher.class },
        (proxy, method, args) -> {
          assertEquals("dispatchEvent", method.getName());
          Event<?> event = (Event<?>) args[0];
          event.dispatchModern(emitter);
          event.dispose();
          return null;
        });
  }

  @Override protected void dispatchJSTouchEvent(MotionEvent event) {
    dispatcher.handleTouchEvent(event, transport);
  }

  void dispatchFocusedKey(android.view.KeyEvent event) {
    var keys = new com.facebook.react.uimanager.JSKeyDispatcher();
    keys.setFocusedView(findFocus().getId());
    keys.handleKeyEvent(event, transport, getRootViewTag());
  }

  void enablePointerEvents() {
    ReactFeatureFlags.dispatchPointerEvents = true;
    pointerDispatcher = new JSPointerDispatcher(this);
  }

  @Override protected void dispatchJSPointerEvent(MotionEvent event, boolean isCapture) {
    if (pointerDispatcher != null) {
      pointerDispatcher.handleMotionEvent(event, transport, isCapture);
    }
  }

  JSONArray takeEvents() {
    JSONArray result = events;
    events = new JSONArray();
    return result;
  }
  private static JSONObject jsonMap(ReadableMap map) {
    // The stock single-contact transport contains only scalar values and arrays of touch maps.
    var fields = map.toHashMap();
    for (String key : List.of("touches", "changedTouches")) {
      if (fields.get(key) instanceof ReadableArray contacts) {
        fields.put(key, contacts.toArrayList().stream().map(contact -> ((ReadableMap) contact).toHashMap()).toList());
      }
    }
    return new JSONObject(fields);
  }
}
