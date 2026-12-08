package org.rnbaseui.audit.otpime;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.inputmethodservice.InputMethodService;
import android.util.Log;
import android.view.KeyEvent;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;

/**
 * An installed input method that composes on command. Each command uses the InputConnection Android
 * gave it for the focused editor, as a composing keyboard does.
 */
public class FixtureIme extends InputMethodService {
  private static final String COMMAND = "org.rnbaseui.audit.otpime.COMMAND";

  private boolean composing;

  private final BroadcastReceiver commands = new BroadcastReceiver() {
    @Override
    public void onReceive(Context context, Intent intent) {
      String op = intent.getStringExtra("op");
      String text = intent.getStringExtra("text");
      if (text == null) text = "";
      InputConnection connection = getCurrentInputConnection();
      boolean sent = false;
      if (connection != null) {
        if ("compose".equals(op)) {
          sent = connection.setComposingText(text, 1);
          composing = !text.isEmpty();
        } else if ("finish".equals(op)) {
          sent = connection.finishComposingText();
          composing = false;
        } else if ("erase".equals(op)) {
          // A composing keyboard's Backspace removes its own marked text and ends the mark.
          connection.beginBatchEdit();
          sent = connection.setComposingText("", 1) && connection.finishComposingText();
          connection.endBatchEdit();
          composing = false;
        }
      }
      EditorInfo editor = getCurrentInputEditorInfo();
      Log.i("RnFixtureIme", "op=" + op + " text=" + text + " sent=" + sent
          + " editor=" + (editor == null ? null : editor.packageName));
    }
  };

  @Override
  public void onCreate() {
    super.onCreate();
    registerReceiver(commands, new IntentFilter(COMMAND), Context.RECEIVER_EXPORTED);
  }

  @Override
  public void onDestroy() {
    unregisterReceiver(commands);
    super.onDestroy();
  }

  /** A composing keyboard handles Backspace itself while it holds a mark. */
  @Override
  public boolean onKeyDown(int keyCode, KeyEvent event) {
    if (composing && keyCode == KeyEvent.KEYCODE_DEL) {
      Log.i("RnFixtureIme", "handled Backspace while composing");
      return true;
    }
    return super.onKeyDown(keyCode, event);
  }

  @Override
  public void onStartInput(EditorInfo attribute, boolean restarting) {
    super.onStartInput(attribute, restarting);
    if (!restarting) composing = false;
  }

  @Override
  public boolean onEvaluateInputViewShown() {
    super.onEvaluateInputViewShown();
    return false;
  }
}
