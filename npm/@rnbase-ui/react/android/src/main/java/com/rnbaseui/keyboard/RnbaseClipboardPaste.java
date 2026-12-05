package com.rnbaseui.keyboard;

import android.annotation.TargetApi;
import android.content.ClipDescription;
import android.os.Build;
import android.view.ContentInfo;
import android.view.View;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;
import com.facebook.react.uimanager.events.RCTEventEmitter;
import com.facebook.react.views.textinput.ReactEditText;

/** Gives a registered editor access to the provenance of system clipboard edits. */
@TargetApi(Build.VERSION_CODES.S)
final class RnbaseClipboardPaste {
  static final String OTP_EVENT = "topOtpPaste";
  static final String NUMBER_FIELD_EVENT = "topNumberFieldPaste";

  private final ReactEditText editor;
  private final RnbaseHardwareKeyScope scope;
  private final boolean numberField;
  private final String[] mimeTypes = { ClipDescription.MIMETYPE_TEXT_PLAIN };

  private RnbaseClipboardPaste(ReactEditText editor, RnbaseHardwareKeyScope scope, boolean numberField) {
    this.editor = editor;
    this.scope = scope;
    this.numberField = numberField;
  }

  static RnbaseClipboardPaste attach(ReactEditText editor, RnbaseHardwareKeyScope scope, boolean numberField) {
    if (editor.getReceiveContentMimeTypes() != null) return null;
    var paste = new RnbaseClipboardPaste(editor, scope, numberField);
    editor.setOnReceiveContentListener(paste.mimeTypes, paste::receive);
    if (editor.getReceiveContentMimeTypes() == paste.mimeTypes) return paste;
    // Opt out if this implementation cannot identify our listener during cleanup.
    editor.setOnReceiveContentListener(null, null);
    return null;
  }

  private ContentInfo receive(View view, ContentInfo content) {
    if (content.getSource() != ContentInfo.SOURCE_CLIPBOARD || !editor.isFocused()
        || !editor.isEnabled() || editor.getKeyListener() == null
        || !scope.ownsClipboardInput(editor)) {
      return content;
    }
    if (numberField) return receiveNumberFieldContent(content);
    if (RnbaseOtpComposition.hasMark(editor.getText())) return content;

    var clip = content.getClip();
    if (clip.getItemCount() != 1
        || !clip.getDescription().hasMimeType(ClipDescription.MIMETYPE_TEXT_PLAIN)) {
      return content;
    }
    CharSequence text = clip.getItemAt(0).getText();
    if (text == null) return content;

    // OTP owns slot replacement and cancellation once the scope can deliver the paste.
    return scope.emitOtpPaste(editor, text.toString()) ? null : content;
  }

  boolean isNumberField() {
    return numberField;
  }

  private ContentInfo receiveNumberFieldContent(ContentInfo content) {
    int tag = editor.getId();
    var dispatcher = UIManagerHelper.getEventDispatcherForReactTag((ReactContext) scope.getContext(), tag);
    if (dispatcher == null) return content;

    // Let TextView apply the platform selection, filters, and clipboard content as usual.
    // Same-editor boundaries preserve ordering when Fabric coalesces text changes.
    var operation = new NumberFieldPasteOperation(dispatcher, UIManagerHelper.getSurfaceId(editor), tag);
    dispatcher.addListener(operation);
    try {
      return editor.onReceiveContent(content);
    } finally {
      dispatcher.removeListener(operation);
      operation.finish();
    }
  }

  @SuppressWarnings("deprecation")
  private static final class NumberFieldPasteOperation
      implements EventDispatcherListener, RCTEventEmitter {
    private final EventDispatcher dispatcher;
    private final int surface;
    private final int tag;
    private Integer lastCount;

    NumberFieldPasteOperation(EventDispatcher dispatcher, int surface, int tag) {
      this.dispatcher = dispatcher;
      this.surface = surface;
      this.tag = tag;
    }

    @Override public void onEventDispatch(Event<?> event) {
      if (event.getViewTag() == tag && event.getSurfaceId() == surface
          && "topChange".equals(event.getEventName())) {
        // Inspect the stock event with a local emitter before Fabric queues it.
        event.dispatch(this);
      }
    }

    @Override public void receiveEvent(int targetTag, String name, WritableMap data) {
      if (data == null || !data.hasKey("eventCount")) return;
      boolean first = lastCount == null;
      lastCount = data.getInt("eventCount");
      if (first) dispatchBoundary(false);
    }

    void finish() {
      if (lastCount != null) dispatchBoundary(true);
    }

    private void dispatchBoundary(boolean complete) {
      WritableMap data = Arguments.createMap();
      data.putInt("target", tag);
      data.putInt("eventCount", lastCount);
      data.putBoolean("complete", complete);
      dispatcher.dispatchEvent(new PasteBoundary(surface, tag, data));
    }
  }

  private static final class PasteBoundary extends Event<PasteBoundary> {
    private final WritableMap data;

    PasteBoundary(int surface, int tag, WritableMap data) {
      super(surface, tag);
      this.data = data;
    }

    @Override public String getEventName() { return NUMBER_FIELD_EVENT; }
    @Override public boolean canCoalesce() { return false; }
    @Override protected WritableMap getEventData() { return data; }
  }

  void release() {
    // View returns the registered MIME array. Leave a later application listener in place.
    if (editor.getReceiveContentMimeTypes() == mimeTypes) {
      editor.setOnReceiveContentListener(null, null);
    }
  }
}
