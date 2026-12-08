package com.rnbaseui.keyboard;

import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;

/**
 * Leaves release focus to JavaScript for an editor whose press can be vetoed there. Android otherwise
 * focuses the editor on ACTION_UP, before the veto can reach it. TextInput still focuses itself from
 * its press handler.
 */
final class RnbaseReleaseFocusGuard implements View.OnTouchListener {
  private final View editor;

  RnbaseReleaseFocusGuard(View editor) {
    this.editor = editor;
    editor.setOnTouchListener(this);
  }

  void release() {
    editor.setOnTouchListener(null);
  }

  @Override
  public boolean onTouch(View view, MotionEvent event) {
    ViewParent parent = view.getParent();
    if (event.getActionMasked() == MotionEvent.ACTION_UP && !view.isFocused()
        && parent instanceof ViewGroup group) {
      int focusability = group.getDescendantFocusability();
      if (focusability != ViewGroup.FOCUS_BLOCK_DESCENDANTS) {
        group.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
        // Queued during this release, so it runs before any focus command JavaScript sends for it.
        group.post(() -> group.setDescendantFocusability(focusability));
      }
    }
    return false;
  }
}
