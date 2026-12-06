package com.rnbaseui.keyboard;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.config.ReactFeatureFlags;
import com.facebook.react.uimanager.PixelUtil;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.uimanager.RootViewUtil;
import com.facebook.react.uimanager.TouchTargetHelper;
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
  private record DragHit(int surface, int target, int pointer, long time, boolean release, int[] path) {}
  private final ArrayDeque<DragHit> dragHits = new ArrayDeque<>();
  private final ArrayDeque<Release> releases = new ArrayDeque<>();
  private final Map<MouseDevice, Long> nonPrimaryDowns = new HashMap<>();
  private final Map<MouseDevice, MouseDown> responderDowns = new HashMap<>();
  private EventDispatcher dispatcher;

  private record MouseDevice(int surface, int deviceId) {}
  private record Press(int surface, int target, int pointer, long time, boolean pointerEvents) {}
  private static final class MouseDown {
    final int target, pointer;
    final long downTime, timestamp;
    final float x, y;
    boolean withinClickSlop = true;
    boolean trackRelease;
    boolean trackMoves;

    MouseDown(TouchEvent touch, MotionEvent motion) {
      target = touch.getViewTag();
      pointer = motion.getPointerId(0);
      downTime = motion.getDownTime();
      timestamp = touch.getTimestampMs();
      x = motion.getX();
      y = motion.getY();
    }

    boolean matches(TouchEvent touch, MotionEvent motion) {
      return target == touch.getViewTag() && downTime == motion.getDownTime()
          && motion.getPointerCount() == 1 && pointer == motion.getPointerId(0)
          && motion.getToolType(0) == MotionEvent.TOOL_TYPE_MOUSE;
    }
  }

  private static final class Release {
    final int surface, target, pointer, modifiers;
    final long time;
    final boolean nonPrimary, primaryResponderClick;
    int[] dragHitPath;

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
    dragHits.clear();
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
          responderDowns.put(device, new MouseDown(touch, motion));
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
        if (down != null) {
          if (motion.getButtonState() != MotionEvent.BUTTON_PRIMARY || !down.matches(touch, motion)) {
            responderDowns.remove(device);
          } else {
            down.withinClickSlop &= withinClickSlop(down, motion);
            if (down.trackMoves) {
              rememberDragHit(touch, down, false, dragHitPath(down.target, motion));
            }
          }
        }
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
      boolean matchingRelease = !ReactFeatureFlags.dispatchPointerEvents && down != null
          && motion.getButtonState() == 0 && !nonPrimary && down.matches(touch, motion);
      boolean primaryResponderClick = matchingRelease && down.withinClickSlop && withinClickSlop(down, motion);
      // The JS responder can run several releases behind the Android dispatcher.
      if (releases.size() == MAX_PENDING_CONTACTS) releases.removeLast();
      var release = new Release(touch, motion, nonPrimary, primaryResponderClick);
      if (matchingRelease && down.trackRelease) {
        release.dragHitPath = dragHitPath(down.target, motion);
        if (down.trackMoves) rememberDragHit(touch, down, true, release.dragHitPath);
      }
      releases.addFirst(release);
    }
  }

  // Selection and keyboard modifier handlers can read the same release in either order.
  private void rememberDragHit(TouchEvent touch, MouseDown down, boolean release, int[] path) {
    if (dragHits.size() == MAX_PENDING_CONTACTS) dragHits.removeLast();
    dragHits.addFirst(new DragHit(touch.getSurfaceId(), down.target, down.pointer,
        touch.getTimestampMs(), release, path));
  }

  // RN's responder END targets the original trigger, even after moving over the new popup.
  // Take the hit at dispatch time so a later mount cannot change the selected row.
  private int[] dragHitPath(int origin, MotionEvent motion) {
    if (!UiThreadUtil.isOnUiThread()) return null;
    var manager = getReactApplicationContext().getFabricUIManager();
    if (manager == null) return null;
    View view;
    try {
      view = manager.resolveView(origin);
    } catch (IllegalViewOperationException removed) {
      return null;
    }
    if (view == null || !view.isAttachedToWindow()
        || !(RootViewUtil.getRootView(view) instanceof ViewGroup root)) return null;
    var path = TouchTargetHelper.findTargetPathAndCoordinatesForTouch(
        motion.getX(), motion.getY(), root, new float[2]);
    int[] tags = new int[path.size()];
    for (int i = 0; i < tags.length; i++) tags[i] = path.get(i).getViewId();
    return tags;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized boolean beginMenuMouseDrag(double surface, double target, double pointer, double time) {
    return beginDrag(surface, target, pointer, time, false);
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized boolean beginPrimaryMouseDrag(double surface, double target, double pointer, double time) {
    return beginDrag(surface, target, pointer, time, true);
  }

  private boolean beginDrag(double surface, double target, double pointer, double time, boolean trackMoves) {
    for (var entry : responderDowns.entrySet()) {
      var down = entry.getValue();
      if (entry.getKey().surface() == surface && down.target == target
          && down.pointer == pointer && down.timestamp == time) {
        down.trackRelease = true;
        down.trackMoves |= trackMoves;
        return true;
      }
    }
    return false;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized WritableArray getMenuMouseReleasePath(double surface, double target, double pointer, double time) {
    var tags = Arguments.createArray();
    for (Release release : releases) {
      if (release.surface == surface && release.target == target && release.pointer == pointer && release.time == time) {
        if (release.dragHitPath != null) for (int tag : release.dragHitPath) tags.pushInt(tag);
        break;
      }
    }
    return tags;
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized WritableArray getPrimaryMouseDragPath(double surface, double target, double pointer, double time, boolean release) {
    var tags = Arguments.createArray();
    for (var hit : dragHits) {
      if (hit.surface() == surface && hit.target() == target && hit.pointer() == pointer
          && hit.time() == time && hit.release() == release) {
        if (hit.path() != null) for (int tag : hit.path()) tags.pushInt(tag);
        break;
      }
    }
    return tags;
  }

  private static boolean withinClickSlop(MouseDown down, MotionEvent motion) {
    float slop = PixelUtil.toPixelFromDIP(8);
    for (int i = 0; i < motion.getHistorySize(); i++) {
      if (Math.hypot(motion.getHistoricalX(i) - down.x, motion.getHistoricalY(i) - down.y) > slop) {
        return false;
      }
    }
    return Math.hypot(motion.getX() - down.x, motion.getY() - down.y) <= slop;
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
