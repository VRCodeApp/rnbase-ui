package com.rnbaseui.keyboard;

import android.view.View;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.annotation.RequiresApi;

/** Reports the Field error on the editor node while leaving text, focus and error rendering alone. */
@RequiresApi(29)
final class RnbaseEditorValidity extends RnbaseAccessibilityDelegate {
  private final View editor;
  private final View.AccessibilityDelegate previous;
  private boolean active = true;

  RnbaseEditorValidity(View editor) {
    this(editor, editor.getAccessibilityDelegate());
  }

  private RnbaseEditorValidity(View editor, View.AccessibilityDelegate previous) {
    super(previous == null ? new View.AccessibilityDelegate() : previous);
    this.editor = editor;
    this.previous = previous;
    editor.setAccessibilityDelegate(this);
    editor.sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED);
  }

  @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
    super.onInitializeAccessibilityNodeInfo(host, info);
    if (active) info.setContentInvalid(true);
  }

  boolean isInstalled() {
    return editor.getAccessibilityDelegate() == this;
  }

  void release() {
    active = false;
    if (isInstalled()) editor.setAccessibilityDelegate(previous);
    editor.sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED);
  }
}
