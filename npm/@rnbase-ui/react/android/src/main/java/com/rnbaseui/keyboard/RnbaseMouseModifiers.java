package com.rnbaseui.keyboard;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.uimanager.PixelUtil;
import com.facebook.react.uimanager.events.BlackHoleEventDispatcher;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
import com.facebook.react.uimanager.events.TouchEvent;
import com.facebook.react.uimanager.events.TouchEventType;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

public final class RnbaseMouseModifiers extends ReactContextBaseJavaModule
    implements EventDispatcherListener {
  private static final int MAX_PENDING_CONTACTS = 32;
  private final ArrayDeque<Press> nonPrimaryPresses = new ArrayDeque<>();
  private final ArrayDeque<Press> primaryPresses = new ArrayDeque<>();
  private final ArrayDeque<Release> releases = new ArrayDeque<>();
  private final Map<MouseDevice, Long> nonPrimaryDowns = new HashMap<>();
  private final Map<MouseDevice, ClickDown> responderDowns = new HashMap<>();
  private EventDispatcher dispatcher;

  private record MouseDevice(int surface, int deviceId) {}
  private record Press(int surface, int target, int pointer, long time, boolean pointerEvents) {}
  private record ClickDown(int target, int pointer, long downTime, float x, float y) {}

  private static final class Release {
    final int surface, target, pointer, modifiers;
    final long time;
    final boolean nonPrimary, primaryResponderClick;

    Release(TouchEvent event, MotionEvent motion, boolean nonPrimary, boolean primaryResponderClick) {
      surface = event.getSurfaceId();
      target = event.getViewTag();
      pointer = motion.getPointerId(motion.getActionIndex());
      time = event.getTimestampMs();
      this.nonPrimary = nonPrimary;
      this.primaryResponderClick = primaryResponderClick;
      int state = KeyEvent.normalizeMetaState(motion.getMetaState());
      modifiers = ((state & KeyEvent.META_SHIFT_ON) != 0 ? 1 : 0)
          | ((state & KeyEvent.META_CTRL_ON) != 0 ? 2 : 0)
          | ((state & KeyEvent.META_ALT_ON) != 0 ? 4 : 0)
          | ((state & KeyEvent.META_META_ON) != 0 ? 8 : 0);
    }
  }

  public RnbaseMouseModifiers(ReactApplicationContext context) {
    super(context);
  }

  @Override public String getName() { return "RnbaseMouseModifiers"; }

  @Override public synchronized void initialize() {
    super.initialize();
    if (dispatcher == null && getReactApplicationContext() instanceof EventDispatcherProvider) {
      dispatcher = ((EventDispatcherProvider) getReactApplicationContext()).getEventDispatcher();
      if (dispatcher == BlackHoleEventDispatcher.INSTANCE) dispatcher = null;
      if (dispatcher != null) dispatcher.addListener(this);
    }
  }

  @Override public synchronized void invalidate() {
    if (dispatcher != null) dispatcher.removeListener(this);
    dispatcher = null;
    nonPrimaryPresses.clear();
    primaryPresses.clear();
    releases.clear();
    nonPrimaryDowns.clear();
    responderDowns.clear();
    super.invalidate();
  }

  @Override public void onEventDispatch(Event<?> event) {
    if (!(event instanceof TouchEvent)) return;
    TouchEvent touch = (TouchEvent) event;
    MotionEvent motion = touch.getMotionEvent();
    if (!motion.isFromSource(InputDevice.SOURCE_MOUSE)) return;
    synchronized (this) {
      if (dispatcher == null) return;
      var device = new MouseDevice(touch.getSurfaceId(), motion.getDeviceId());
      if (touch.getTouchEventType() == TouchEventType.START
          && motion.getActionMasked() == MotionEvent.ACTION_DOWN) {
        int buttons = motion.getButtonState();
        responderDowns.remove(device);
        if (!ReactFeatureFlags.dispatchPointerEvents && buttons == MotionEvent.BUTTON_PRIMARY
            && motion.getPointerCount() == 1 && motion.getToolType(0) == MotionEvent.TOOL_TYPE_MOUSE) {
          if (responderDowns.size() >= MAX_PENDING_CONTACTS) responderDowns.clear();
          responderDowns.put(device, new ClickDown(touch.getViewTag(), motion.getPointerId(0),
              motion.getDownTime(), motion.getX(), motion.getY()));
        }
        boolean primary = (buttons & MotionEvent.BUTTON_PRIMARY) != 0;
        boolean nonPrimary = buttons != 0 && !primary;
        if (nonPrimary) {
          nonPrimaryDowns.put(device, motion.getDownTime());
        } else {
          nonPrimaryDowns.remove(device);
        }
        // The compatibility touch lacks the button and arrives before any pointer packet.
        if (nonPrimary || primary) {
          var presses = nonPrimary ? nonPrimaryPresses : primaryPresses;
          if (presses.size() == MAX_PENDING_CONTACTS) presses.removeLast();
          presses.addFirst(new Press(touch.getSurfaceId(), touch.getViewTag(),
              motion.getPointerId(motion.getActionIndex()), touch.getTimestampMs(),
              ReactFeatureFlags.dispatchPointerEvents));
        }
        return;
      }
      if (touch.getTouchEventType() == TouchEventType.CANCEL) {
        nonPrimaryDowns.remove(device, motion.getDownTime());
        responderDowns.remove(device);
        return;
      }
      if (touch.getTouchEventType() == TouchEventType.MOVE) {
        var down = responderDowns.get(device);
        if (down != null && (motion.getButtonState() != MotionEvent.BUTTON_PRIMARY
            || !matchesClick(down, touch, motion))) responderDowns.remove(device);
        return;
      }
      if (motion.getPointerCount() > 1) {
        responderDowns.remove(device);
      }
      if (touch.getTouchEventType() != TouchEventType.END
          || motion.getActionMasked() != MotionEvent.ACTION_UP) return;
      // An Android UP has already cleared buttonState. Match it to its own DOWN.
      boolean nonPrimary = nonPrimaryDowns.remove(device, motion.getDownTime());
      var down = responderDowns.remove(device);
      boolean primaryResponderClick = !ReactFeatureFlags.dispatchPointerEvents && down != null
          && motion.getButtonState() == 0 && matchesClick(down, touch, motion);
      // The JS responder can run several releases behind the Android dispatcher.
      if (releases.size() == MAX_PENDING_CONTACTS) releases.removeLast();
      releases.addFirst(new Release(touch, motion, nonPrimary, primaryResponderClick));
    }
  }

  private static boolean matchesClick(ClickDown down, TouchEvent touch, MotionEvent motion) {
    if (down.target() != touch.getViewTag() || down.downTime() != motion.getDownTime()
        || motion.getPointerCount() != 1 || down.pointer() != motion.getPointerId(0)
        || motion.getToolType(0) != MotionEvent.TOOL_TYPE_MOUSE) return false;
    float slop = PixelUtil.toPixelFromDIP(8);
    for (int i = 0; i < motion.getHistorySize(); i++) {
      if (Math.hypot(motion.getHistoricalX(i) - down.x(), motion.getHistoricalY(i) - down.y()) > slop) {
        return false;
      }
    }
    return Math.hypot(motion.getX() - down.x(), motion.getY() - down.y()) <= slop;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized boolean isNonPrimaryPress(
      double surface, double target, double pointer, double time) {
    return findPress(nonPrimaryPresses, surface, target, pointer, time) != null;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized double getPrimaryPressRoute(
      double surface, double target, double pointer, double time) {
    Press press = findPress(primaryPresses, surface, target, pointer, time);
    if (press == null) return 0;
    return press.pointerEvents() ? 2 : 1;
  }

  private static Press findPress(ArrayDeque<Press> presses, double surface, double target,
      double pointer, double time) {
    for (Press press : presses) {
      if (press.time() == time && press.surface() == surface
          && press.target() == target && press.pointer() == pointer) {
        return press;
      }
    }
    return null;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized boolean isNonPrimaryRelease(
      double surface, double target, double pointer, double time) {
    for (Release release : releases) {
      if (release.time == time && release.surface == surface
          && release.target == target && release.pointer == pointer) {
        return release.nonPrimary;
      }
    }
    return false;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized boolean isPrimaryResponderClick(
      double surface, double target, double pointer, double time) {
    for (Release release : releases) {
      if (release.time == time && release.surface == surface
          && release.target == target && release.pointer == pointer) {
        return release.primaryResponderClick;
      }
    }
    return false;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized double consumeReleaseModifiers(
      double surface, double target, double pointer, double time) {
    Iterator<Release> pending = releases.iterator();
    while (pending.hasNext()) {
      Release release = pending.next();
      if (release.time == time && release.surface == surface
          && release.target == target && release.pointer == pointer) {
        pending.remove();
        return release.modifiers;
      }
    }
    return -1;
  }
}
