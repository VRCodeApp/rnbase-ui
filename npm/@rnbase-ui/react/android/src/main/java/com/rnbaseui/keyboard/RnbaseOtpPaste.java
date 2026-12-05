package com.rnbaseui.keyboard;

import android.annotation.TargetApi;
import android.content.ClipDescription;
import android.os.Build;
import android.view.ContentInfo;
import android.view.View;
import com.facebook.react.views.textinput.ReactEditText;

/** Receives the system clipboard operation before TextView changes the focused slot. */
@TargetApi(Build.VERSION_CODES.S)
final class RnbaseOtpPaste {
  static final String EVENT = "topOtpPaste";

  private final ReactEditText editor;
  private final RnbaseHardwareKeyScope scope;
  private final String[] mimeTypes = { ClipDescription.MIMETYPE_TEXT_PLAIN };

  private RnbaseOtpPaste(ReactEditText editor, RnbaseHardwareKeyScope scope) {
    this.editor = editor;
    this.scope = scope;
  }

  static RnbaseOtpPaste attach(ReactEditText editor, RnbaseHardwareKeyScope scope) {
    if (editor.getReceiveContentMimeTypes() != null) return null;
    var paste = new RnbaseOtpPaste(editor, scope);
    editor.setOnReceiveContentListener(paste.mimeTypes, paste::receive);
    if (editor.getReceiveContentMimeTypes() == paste.mimeTypes) return paste;
    // Opt out if this implementation cannot identify our listener during cleanup.
    editor.setOnReceiveContentListener(null, null);
    return null;
  }

  private ContentInfo receive(View view, ContentInfo content) {
    if (content.getSource() != ContentInfo.SOURCE_CLIPBOARD || !editor.isFocused()
        || !editor.isEnabled() || editor.getKeyListener() == null
        || RnbaseOtpComposition.hasMark(editor.getText())) {
      return content;
    }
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

  void release() {
    // View returns the registered MIME array. Leave a later application listener in place.
    if (editor.getReceiveContentMimeTypes() == mimeTypes) {
      editor.setOnReceiveContentListener(null, null);
    }
  }
}
