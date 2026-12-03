package com.rnbaseui.keyboard;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewTreeObserver;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.common.MapBuilder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventCategoryDef;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.lang.ref.WeakReference;
import java.util.Collections;
import java.util.Map;
import java.util.Set;
import java.util.WeakHashMap;

/** Delivers mouse wheel events from a registered, focused stock React TextInput. */
public final class RnbaseNumberFieldWheelManager extends ReactViewManager {
  private static final String WHEEL_EVENT = "topNumberFieldWheel";

  @Override
  public String getName() {
    return "RnbaseNumberFieldWheel";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new Registration(context);
  }

  @ReactProp(name = "inputTag")
  public void setInputTag(ReactViewGroup view, int tag) {
    ((Registration) view).setInputTag(tag);
  }

  @Override
  public void onDropViewInstance(ReactViewGroup view) {
    ((Registration) view).setInputTag(0);
    super.onDropViewInstance(view);
  }

  @Override
  public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
    return MapBuilder.of(WHEEL_EVENT, MapBuilder.of("registrationName", "onNumberFieldWheel"));
  }

  private static final class Registration extends ReactViewGroup
      implements View.OnAttachStateChangeListener, ViewTreeObserver.OnGlobalLayoutListener {
    private static final Map<View, WeakReference<Registration>> owners = new WeakHashMap<>();
    private static final Set<View> installed = Collections.newSetFromMap(new WeakHashMap<>());
    private final ThemedReactContext context;
    private int inputTag;
    private ReactEditText input;
    private ViewTreeObserver layoutObserver;

    Registration(ThemedReactContext context) {
      super(context);
      this.context = context;
    }

    void setInputTag(int tag) {
      if (inputTag == tag) return;
      stopLooking();
      releaseInput();
      inputTag = tag;
      lookForInput();
    }

    @Override
    protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      lookForInput();
    }

    @Override
    protected void onDetachedFromWindow() {
      stopLooking();
      releaseInput();
      super.onDetachedFromWindow();
    }

    @Override public void onViewAttachedToWindow(View view) {}

    @Override
    public void onViewDetachedFromWindow(View view) {
      releaseInput();
      lookForInputAfterLayout();
    }

    private void lookForInput() {
      lookForInputAfterLayout();
      onGlobalLayout();
    }

    private void lookForInputAfterLayout() {
      if (layoutObserver == null && inputTag > 0 && isAttachedToWindow()) {
        layoutObserver = getViewTreeObserver();
        layoutObserver.addOnGlobalLayoutListener(this);
      }
    }

    private void stopLooking() {
      if (layoutObserver != null && layoutObserver.isAlive()) {
        layoutObserver.removeOnGlobalLayoutListener(this);
      }
      layoutObserver = null;
    }

    @Override
    public void onGlobalLayout() {
      if (input != null || inputTag <= 0 || !isAttachedToWindow()) return;
      View candidate = getRootView().findViewById(inputTag);
      if (candidate == null || !candidate.isAttachedToWindow()) return;
      if (candidate.getClass() != ReactEditText.class) {
        stopLooking();
        return;
      }
      Registration existing = owner(candidate);
      if (existing != null && existing != this) return;

      stopLooking();
      input = (ReactEditText) candidate;
      owners.put(input, new WeakReference<>(this));
      input.addOnAttachStateChangeListener(this);
      if (installed.add(input)) {
        // Android provides one listener slot. The stock ReactEditText leaves it free.
        input.setOnGenericMotionListener(Registration::handleMotion);
      }
    }

    private void releaseInput() {
      if (input == null) return;
      input.removeOnAttachStateChangeListener(this);
      if (owner(input) == this) {
        // Leave the listener inert. Android has no public getter to check if it was replaced.
        owners.remove(input);
      }
      input = null;
    }

    private static Registration owner(View view) {
      WeakReference<Registration> entry = owners.get(view);
      return entry == null ? null : entry.get();
    }

    private static boolean handleMotion(View view, MotionEvent event) {
      Registration registration = owner(view);
      int modifiers = KeyEvent.normalizeMetaState(event.getMetaState());
      if (registration == null || view.getId() != registration.inputTag
          || !view.isFocused() || !view.hasWindowFocus() || !view.isEnabled()
          || ((ReactEditText) view).getKeyListener() == null
          || event.getActionMasked() != MotionEvent.ACTION_SCROLL
          || !event.isFromSource(InputDevice.SOURCE_MOUSE)
          || (modifiers & KeyEvent.META_CTRL_ON) != 0) {
        return false;
      }

      // Android axes run opposite to DOM wheel deltas.
      float deltaX = -event.getAxisValue(MotionEvent.AXIS_HSCROLL);
      float deltaY = -event.getAxisValue(MotionEvent.AXIS_VSCROLL);
      boolean horizontal = Math.abs(deltaX) > Math.abs(deltaY);
      boolean shift = (modifiers & KeyEvent.META_SHIFT_ON) != 0;
      float delta = shift && horizontal ? deltaX : deltaY;
      if (!Float.isFinite(deltaX) || !Float.isFinite(deltaY)
          || delta == 0 || (!shift && horizontal)) {
        return false;
      }
      return registration.emitWheel(modifiers, deltaX, deltaY, delta > 0 ? -1 : 1);
    }

    private boolean emitWheel(int modifiers, float deltaX, float deltaY, int direction) {
      // Bridgeless RN returns a no-op dispatcher while the React instance is inactive.
      if (!context.hasActiveReactInstance()) return false;
      int tag = getId();
      EventDispatcher dispatcher = UIManagerHelper.getEventDispatcherForReactTag(context, tag);
      if (dispatcher == null) return false;
      WritableMap payload = Arguments.createMap();
      payload.putInt("inputTag", inputTag);
      payload.putInt("direction", direction);
      payload.putDouble("deltaX", deltaX);
      payload.putDouble("deltaY", deltaY);
      payload.putBoolean("shiftKey", (modifiers & KeyEvent.META_SHIFT_ON) != 0);
      payload.putBoolean("altKey", (modifiers & KeyEvent.META_ALT_ON) != 0);
      payload.putBoolean("ctrlKey", false);
      payload.putBoolean("metaKey", (modifiers & KeyEvent.META_META_ON) != 0);
      payload.putBoolean("defaultPrevented", true);
      dispatcher.dispatchEvent(new WheelEvent(UIManagerHelper.getSurfaceId(this), tag, payload));
      return true;
    }
  }

  private static final class WheelEvent extends Event<WheelEvent> {
    private final WritableMap data;

    WheelEvent(int surfaceId, int viewTag, WritableMap data) {
      super(surfaceId, viewTag);
      this.data = data;
    }

    @Override public String getEventName() { return WHEEL_EVENT; }
    @Override public boolean canCoalesce() { return false; }
    @Override public int getEventCategory() { return EventCategoryDef.DISCRETE; }
    @Override protected WritableMap getEventData() { return data; }
  }
}
