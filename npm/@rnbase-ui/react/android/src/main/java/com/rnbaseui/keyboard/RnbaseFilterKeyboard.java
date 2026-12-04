package com.rnbaseui.keyboard;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import com.facebook.react.views.textinput.ReactEditText;

final class RnbaseFilterKeyboard {
  private RnbaseFilterKeyboard() {}

  static String key(KeyEvent event) {
    if (event.isCanceled() || !event.isFromSource(InputDevice.SOURCE_KEYBOARD)
        || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return null;
    if (event.hasNoModifiers()) {
      if (event.getKeyCode() == KeyEvent.KEYCODE_DPAD_DOWN) return "ArrowDown";
      if (event.getKeyCode() == KeyEvent.KEYCODE_DPAD_UP) return "ArrowUp";
    }
    int value = event.getUnicodeChar();
    // Match the filter's single-character typing keys, excluding dead keys and shortcuts.
    if (value <= ' ' || value > Character.MAX_VALUE || Character.isISOControl(value)
        || Character.isSurrogate((char) value)) return null;
    return String.valueOf((char) value);
  }

  static void commit(View trigger, int editorTag, String key) {
    if (key == null || key.length() != 1 || key.charAt(0) <= ' '
        || Character.isISOControl(key.charAt(0)) || Character.isSurrogate(key.charAt(0))
        || !trigger.isAttachedToWindow() || !trigger.isEnabled() || !trigger.hasWindowFocus()) return;
    View root = trigger.getRootView();
    View target = root.findViewById(editorTag);
    if (!(target instanceof ReactEditText) || !target.isShown() || !target.isEnabled()
        || (root.findFocus() != trigger && root.findFocus() != target)) return;
    ReactEditText editor = (ReactEditText) target;
    if (editor.getKeyListener() == null || BaseInputConnection.getComposingSpanStart(editor.getText()) >= 0) return;
    if (!editor.isFocused()) editor.requestFocusFromJS();
    if (!editor.isFocused()) return;
    // The editor applies its current selection and length filters and emits the normal RN change.
    InputConnection connection = editor.onCreateInputConnection(new EditorInfo());
    if (connection != null) connection.commitText(key, 1);
  }
}
