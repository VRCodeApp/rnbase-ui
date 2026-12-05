package com.rnbaseui.keyboard;

import android.view.View;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;

/** Identifies the stock React Native key released by a batch containing an OTP marked edit. */
final class RnbaseOtpBatchBackspace implements EventDispatcherListener {
  static final String EVENT = "topOtpBatchBackspace";
  private static final String REACT_INPUT_CONNECTION =
      "com.facebook.react.views.textinput.ReactEditTextInputConnectionWrapper";

  private final View input;
  private final View scope;
  private final EventDispatcher dispatcher;
  private boolean pendingErase;
  private boolean lastKeyWasMarked;

  RnbaseOtpBatchBackspace(View input, View scope, EventDispatcher dispatcher) {
    this.input = input;
    this.scope = scope;
    this.dispatcher = dispatcher;
    dispatcher.addListener(this);
  }

  void onReplacement(boolean erasesMarkedText, int inputLength) {
    if (!erasesMarkedText && !pendingErase) return;
    // The wrapper queues a key even when the Editable replacement is a no-op.
    // Its next key-producing replacement owns the batch's single queued key.
    switch (operation()) {
      case "setComposingText" -> pendingErase = erasesMarkedText;
      case "commitText" -> {
        if (inputLength <= 2) pendingErase = erasesMarkedText;
      }
    }
  }

  @Override public void onEventDispatch(Event<?> event) {
    if (event.getViewTag() != input.getId() || !"topKeyPress".equals(event.getEventName())) return;
    boolean marked = false;
    if (pendingErase) {
      switch (operation()) {
        case "endBatchEdit" -> {
          pendingErase = false;
          marked = true;
        }
        case "setComposingText", "commitText" -> pendingErase = false;
      }
    }
    if (marked || lastKeyWasMarked) {
      // Send before the stock key, with its same timestamp and event category.
      // Reset before the next key even if a consumer vetoed the previous handler.
      dispatcher.dispatchEvent(new BatchBackspaceEvent(event, scope.getId(), marked));
    }
    lastKeyWasMarked = marked;
  }

  void release() {
    dispatcher.removeListener(this);
  }

  private static String operation() {
    // React Native's key payload has no producer or batch ID. Only attribute keys
    // to known stock wrapper operations. Consumer rules preserve these frames.
    for (StackTraceElement frame : Thread.currentThread().getStackTrace()) {
      if (REACT_INPUT_CONNECTION.equals(frame.getClassName())) {
        switch (frame.getMethodName()) {
          case "setComposingText", "commitText", "endBatchEdit" -> {
            return frame.getMethodName();
          }
        }
      }
    }
    return "";
  }

  private static final class BatchBackspaceEvent extends Event<BatchBackspaceEvent> {
    private final int focusedTag;
    private final boolean marked;

    BatchBackspaceEvent(Event<?> key, int scopeTag, boolean marked) {
      init(key.getSurfaceId(), scopeTag, key.getTimestampMs());
      focusedTag = key.getViewTag();
      this.marked = marked;
    }

    @Override public String getEventName() { return EVENT; }
    @Override public boolean canCoalesce() { return false; }
    @Override protected WritableMap getEventData() {
      WritableMap data = Arguments.createMap();
      data.putInt("focusedTag", focusedTag);
      data.putBoolean("marked", marked);
      return data;
    }
  }
}
