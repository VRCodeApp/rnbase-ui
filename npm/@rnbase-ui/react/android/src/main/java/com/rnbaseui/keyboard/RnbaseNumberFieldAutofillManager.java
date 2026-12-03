package com.rnbaseui.keyboard;

import android.content.ClipData;
import android.os.Build;
import android.view.ContentInfo;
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
import java.util.Map;

/** Captures platform autofill on a stock TextInput before Android replaces its text. */
public final class RnbaseNumberFieldAutofillManager extends ReactViewManager {
  private static final String AUTOFILL_EVENT = "topNumberFieldAutofill";

  @Override
  public String getName() {
    return "RnbaseNumberFieldAutofill";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return Build.VERSION.SDK_INT >= 31 ? new Registration(context) : new ReactViewGroup(context);
  }

  @ReactProp(name = "inputTag")
  public void setInputTag(ReactViewGroup view, int tag) {
    if (Build.VERSION.SDK_INT >= 31 && view instanceof Registration) {
      ((Registration) view).setInputTag(tag);
    }
  }

  @Override
  public void onDropViewInstance(ReactViewGroup view) {
    setInputTag(view, 0);
    super.onDropViewInstance(view);
  }

  @Override
  public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
    return MapBuilder.of(AUTOFILL_EVENT, MapBuilder.of("registrationName", "onNumberFieldAutofill"));
  }

  @android.annotation.TargetApi(31)
  private static final class Registration extends ReactViewGroup
      implements View.OnAttachStateChangeListener, ViewTreeObserver.OnGlobalLayoutListener {
    private final ThemedReactContext context;
    private final String[] mimeTypes = { "text/plain" };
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
      stopLooking();
      if (candidate.getClass() != ReactEditText.class
          || candidate.getReceiveContentMimeTypes() != null) {
        return;
      }

      candidate.setOnReceiveContentListener(mimeTypes, this::receive);
      // Use the per-registration MIME array as the ownership token for cleanup.
      if (candidate.getReceiveContentMimeTypes() != mimeTypes) {
        candidate.setOnReceiveContentListener(null, null);
        return;
      }
      input = (ReactEditText) candidate;
      input.addOnAttachStateChangeListener(this);
    }

    private void releaseInput() {
      if (input == null) return;
      if (input.getReceiveContentMimeTypes() == mimeTypes) {
        input.setOnReceiveContentListener(null, null);
      }
      input.removeOnAttachStateChangeListener(this);
      input = null;
    }

    private ContentInfo receive(View target, ContentInfo content) {
      if (content.getSource() != ContentInfo.SOURCE_AUTOFILL || input != target
          || target.getId() != inputTag || !target.isEnabled()
          || input.getKeyListener() == null || !context.hasActiveReactInstance()) {
        return content;
      }
      ClipData clip = content.getClip();
      CharSequence text = clip.getItemCount() == 1 ? clip.getItemAt(0).getText() : null;
      if (text == null) return content;
      int tag = getId();
      EventDispatcher dispatcher = UIManagerHelper.getEventDispatcherForReactTag(context, tag);
      if (dispatcher == null) return content;
      WritableMap payload = Arguments.createMap();
      payload.putInt("inputTag", inputTag);
      payload.putString("text", text.toString());
      dispatcher.dispatchEvent(new AutofillEvent(UIManagerHelper.getSurfaceId(this), tag, payload));
      return null;
    }
  }

  private static final class AutofillEvent extends Event<AutofillEvent> {
    private final WritableMap data;

    AutofillEvent(int surfaceId, int viewTag, WritableMap data) {
      super(surfaceId, viewTag);
      this.data = data;
    }

    @Override public String getEventName() { return AUTOFILL_EVENT; }
    @Override public boolean canCoalesce() { return false; }
    @Override public int getEventCategory() { return EventCategoryDef.DISCRETE; }
    @Override protected WritableMap getEventData() { return data; }
  }
}
