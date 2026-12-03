package com.rnbaseui.keyboard;

import android.os.Build;
import android.view.View;
import android.view.ViewStructure;
import android.view.ViewTreeObserver;
import android.view.autofill.AutofillManager;
import android.view.autofill.AutofillValue;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.common.MapBuilder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventCategoryDef;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.Map;

/** A list autofill target inside the stock Select trigger. The trigger owns interaction. */
public final class RnbaseSelectAutofillManager extends ReactViewManager {
  private static final String EVENT = "topSelectAutofill";

  @Override public String getName() { return "RnbaseSelectAutofill"; }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return Build.VERSION.SDK_INT >= 26 ? new Target(context) : new ReactViewGroup(context);
  }

  @ReactProp(name = "autofillConfiguration")
  public void setAutofillConfiguration(ReactViewGroup view, ReadableMap configuration) {
    if (Build.VERSION.SDK_INT >= 26 && view instanceof Target) {
      ((Target) view).configure(configuration);
    }
  }

  @Override
  public ReactViewGroup prepareToRecycleView(ThemedReactContext context, ReactViewGroup view) {
    // A removed catalog must retire its AutofillId, even when React recycles ordinary Views.
    return null;
  }

  @Override
  public void onDropViewInstance(ReactViewGroup view) {
    setAutofillConfiguration(view, null);
    super.onDropViewInstance(view);
  }

  @Override
  public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
    return MapBuilder.of(EVENT, MapBuilder.of("registrationName", "onSelectAutofill"));
  }

  @android.annotation.TargetApi(26)
  private static final class Target extends ReactViewGroup
      implements ViewTreeObserver.OnGlobalFocusChangeListener {
    private final ThemedReactContext context;
    private String[] ids = new String[0];
    private String[] labels = new String[0];
    private int selected = -1;
    private boolean locked = true;
    private boolean entered;

    Target(ThemedReactContext context) {
      super(context);
      this.context = context;
      setImportantForAutofill(IMPORTANT_FOR_AUTOFILL_NO);
    }

    void configure(ReadableMap configuration) {
      int previous = selected;
      ids = configuration == null ? new String[0] : strings(configuration.getArray("ids"));
      labels = configuration == null ? new String[0] : strings(configuration.getArray("labels"));
      selected = configuration == null ? -1 : configuration.getInt("selected");
      locked = configuration == null || configuration.getBoolean("locked");
      String hint = configuration == null ? null : configuration.getString("hint");
      setAutofillHints(hint == null ? null : new String[] { hint });
      setImportantForAutofill(locked || ids.length == 0 || labels.length != ids.length
          ? IMPORTANT_FOR_AUTOFILL_NO : IMPORTANT_FOR_AUTOFILL_YES);
      updateFocus();
      if (selected != previous && getAutofillType() == AUTOFILL_TYPE_LIST) {
        AutofillManager manager = context.getSystemService(AutofillManager.class);
        if (manager != null) manager.notifyValueChanged(this);
      }
    }

    private static String[] strings(ReadableArray array) {
      if (array == null) return new String[0];
      String[] result = new String[array.size()];
      for (int i = 0; i < result.length; i++) result[i] = array.getString(i);
      return result;
    }

    private View trigger() {
      return getParent() instanceof ReactViewGroup ? (View) getParent() : null;
    }

    @Override public int getAutofillType() {
      View trigger = trigger();
      return isAttachedToWindow() && isShown() && isEnabled() && trigger != null
          && trigger.isEnabled() && getImportantForAutofill() == IMPORTANT_FOR_AUTOFILL_YES
          ? AUTOFILL_TYPE_LIST : AUTOFILL_TYPE_NONE;
    }

    @Override public AutofillValue getAutofillValue() {
      return getAutofillType() == AUTOFILL_TYPE_LIST && selected >= 0 && selected < ids.length
          ? AutofillValue.forList(selected) : null;
    }

    @Override public void onProvideAutofillStructure(ViewStructure structure, int flags) {
      super.onProvideAutofillStructure(structure, flags);
      if (getAutofillType() == AUTOFILL_TYPE_LIST) {
        structure.setAutofillOptions(labels.clone());
        structure.setFocused(trigger().isFocused());
      }
    }

    @Override public void autofill(AutofillValue value) {
      if (getAutofillType() != AUTOFILL_TYPE_LIST || value == null || !value.isList()
          || !context.hasActiveReactInstance()) return;
      int index = value.getListValue();
      if (index < 0 || index >= ids.length) return;
      EventDispatcher dispatcher = UIManagerHelper.getEventDispatcherForReactTag(context, getId());
      if (dispatcher == null) return;
      WritableMap payload = Arguments.createMap();
      payload.putInt("triggerTag", trigger().getId());
      payload.putString("optionId", ids[index]);
      // React owns the committed value. A canceled or controlled attempt never updates it here.
      dispatcher.dispatchEvent(new Attempt(UIManagerHelper.getSurfaceId(this), getId(), payload));
    }

    @Override protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      getViewTreeObserver().addOnGlobalFocusChangeListener(this);
      updateFocus();
    }

    @Override protected void onDetachedFromWindow() {
      getViewTreeObserver().removeOnGlobalFocusChangeListener(this);
      setEntered(false);
      super.onDetachedFromWindow();
    }

    @Override public void onGlobalFocusChanged(View oldFocus, View newFocus) { updateFocus(); }

    @Override public void onVisibilityAggregated(boolean visible) {
      super.onVisibilityAggregated(visible);
      updateFocus();
    }

    @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) {
      super.onSizeChanged(w, h, oldw, oldh);
      updateFocus();
    }

    private void updateFocus() {
      setEntered(getAutofillType() == AUTOFILL_TYPE_LIST && getWidth() > 0 && getHeight() > 0
          && trigger().isFocused());
    }

    private void setEntered(boolean next) {
      if (entered == next) return;
      entered = next;
      AutofillManager manager = context.getSystemService(AutofillManager.class);
      if (manager == null) return;
      if (next) manager.notifyViewEntered(this);
      else manager.notifyViewExited(this);
    }
  }

  private static final class Attempt extends Event<Attempt> {
    private final WritableMap data;

    Attempt(int surfaceId, int tag, WritableMap data) {
      super(surfaceId, tag);
      this.data = data;
    }

    @Override public String getEventName() { return EVENT; }
    @Override public boolean canCoalesce() { return false; }
    @Override public int getEventCategory() { return EventCategoryDef.DISCRETE; }
    @Override protected WritableMap getEventData() { return data; }
  }
}
