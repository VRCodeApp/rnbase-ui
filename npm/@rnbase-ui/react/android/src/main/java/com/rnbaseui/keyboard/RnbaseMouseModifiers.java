package com.rnbaseui.keyboard;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.uimanager.events.BlackHoleEventDispatcher;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
import com.facebook.react.uimanager.events.TouchEvent;
import com.facebook.react.uimanager.events.TouchEventType;
import java.util.ArrayDeque;
import java.util.Iterator;

public final class RnbaseMouseModifiers extends ReactContextBaseJavaModule
    implements EventDispatcherListener {
  private static final int MAX_PENDING_RELEASES = 32;
  private final ArrayDeque<Release> releases = new ArrayDeque<>();
  private EventDispatcher dispatcher;

  private static final class Release {
    final int surface, target, pointer, modifiers;
    final long time;

    Release(TouchEvent event, MotionEvent motion) {
      surface = event.getSurfaceId();
      target = event.getViewTag();
      pointer = motion.getPointerId(motion.getActionIndex());
      time = event.getTimestampMs();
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
    releases.clear();
    super.invalidate();
  }

  @Override public void onEventDispatch(Event<?> event) {
    if (!(event instanceof TouchEvent)) return;
    TouchEvent touch = (TouchEvent) event;
    if (touch.getTouchEventType() != TouchEventType.END) return;
    MotionEvent motion = touch.getMotionEvent();
    if (motion.getActionMasked() != MotionEvent.ACTION_UP
        || !motion.isFromSource(InputDevice.SOURCE_MOUSE)) return;
    synchronized (this) {
      if (dispatcher == null) return;
      // The JS responder can run several releases behind the Android dispatcher.
      if (releases.size() == MAX_PENDING_RELEASES) releases.removeLast();
      releases.addFirst(new Release(touch, motion));
    }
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
