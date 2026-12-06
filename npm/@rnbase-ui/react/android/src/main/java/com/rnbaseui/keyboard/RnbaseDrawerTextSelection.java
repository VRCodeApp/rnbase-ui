package com.rnbaseui.keyboard;

import android.view.MotionEvent;
import android.view.View;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.uimanager.events.BlackHoleEventDispatcher;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;
import com.facebook.react.uimanager.events.EventDispatcherProvider;
import com.facebook.react.uimanager.events.TouchEvent;
import com.facebook.react.views.text.ReactTextView;
import java.util.ArrayDeque;
import java.util.HashSet;

public final class RnbaseDrawerTextSelection extends ReactContextBaseJavaModule implements EventDispatcherListener {
  private final HashSet<Integer> popups = new HashSet<>();
  private final ArrayDeque<Contact> contacts = new ArrayDeque<>();
  private EventDispatcher dispatcher;

  // RN sends a series of touch events to the original target. JS may process
  // those samples after Android has ended (or changed) the selection.
  private record Contact(int popup, int surface, int target, int pointer, long down, long first, long last) {}

  public RnbaseDrawerTextSelection(ReactApplicationContext context) { super(context); }
  @Override public String getName() { return "RnbaseDrawerTextSelection"; }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized boolean watchPopup(double popupTag, boolean watch) {
    int tag = (int) popupTag;
    if (watch) {
      if (dispatcher == null) {
        if (!(getReactApplicationContext() instanceof EventDispatcherProvider provider)) return false;
        var next = provider.getEventDispatcher();
        if (next == null || next == BlackHoleEventDispatcher.INSTANCE) return false;
        next.addListener(this);
        dispatcher = next;
      }
      popups.add(tag);
    } else {
      popups.remove(tag);
      contacts.removeIf(contact -> contact.popup == tag);
      if (popups.isEmpty()) detach();
    }
    return true;
  }

  private void detach() {
    if (dispatcher != null) dispatcher.removeListener(this);
    dispatcher = null;
  }

  @Override public synchronized void invalidate() {
    detach();
    popups.clear();
    contacts.clear();
    super.invalidate();
  }

  @Override public synchronized void onEventDispatch(Event<?> event) {
    if (!(event instanceof TouchEvent touch) || !UiThreadUtil.isOnUiThread() || popups.isEmpty()) return;
    MotionEvent motion = touch.getMotionEvent();
    if (motion.getPointerCount() != 1 || motion.getToolType(0) != MotionEvent.TOOL_TYPE_FINGER) return;
    var manager = getReactApplicationContext().getFabricUIManager();
    if (manager == null) return;
    for (int tag : popups) {
      View popup;
      try {
        popup = manager.resolveView(tag);
      } catch (IllegalViewOperationException removed) {
        continue;
      }
      if (popup == null || !popup.isAttachedToWindow()
          || !(popup.findFocus() instanceof ReactTextView text)
          || !text.isTextSelectable() || !text.hasSelection()) continue;

      int surface = touch.getSurfaceId(), target = touch.getViewTag(), pointer = motion.getPointerId(0);
      long down = motion.getDownTime(), last = touch.getTimestampMs(), first = last;
      for (var it = contacts.iterator(); it.hasNext();) {
        Contact previous = it.next();
        if (previous.popup == tag && previous.surface == surface && previous.target == target
            && previous.pointer == pointer && previous.down == down) {
          first = previous.first;
          it.remove();
          break;
        }
      }
      if (contacts.size() == 32) contacts.removeLast();
      contacts.addFirst(new Contact(tag, surface, target, pointer, down, first, last));
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  public synchronized boolean ownsTouch(double popup, double surface, double target, double pointer, double time) {
    for (Contact contact : contacts) {
      if (contact.popup == popup && contact.surface == surface && contact.target == target
          && contact.pointer == pointer && contact.first <= time && time <= contact.last) return true;
    }
    return false;
  }
}
