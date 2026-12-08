package com.rnbaseui.keyboard;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
public class ReleaseFocusGuardTest {
  @Test public void releaseDoesNotFocusAGuardedEditorButARequestStillDoes() {
    Activity activity = Robolectric.buildActivity(Activity.class).setup().get();
    LinearLayout root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.VERTICAL);
    Button first = new Button(activity);
    first.setFocusableInTouchMode(true);
    EditText editor = new EditText(activity);
    root.addView(first, 300, 80);
    root.addView(editor, 300, 80);
    activity.setContentView(root);
    shadowOf(Looper.getMainLooper()).idle();
    assertTrue(first.requestFocus());

    RnbaseReleaseFocusGuard guard = new RnbaseReleaseFocusGuard(editor);
    tap(editor);
    assertFalse(editor.isFocused());
    assertTrue(first.isFocused());
    // The block ends with the release, so a later request from JavaScript succeeds.
    assertTrue(editor.requestFocus());

    assertTrue(first.requestFocus());
    guard.release();
    tap(editor);
    assertTrue(editor.isFocused());
  }

  private static void tap(View view) {
    long time = SystemClock.uptimeMillis();
    for (int action : new int[] {MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
      MotionEvent event = MotionEvent.obtain(time, time, action, 10, 10, 0);
      view.dispatchTouchEvent(event);
      event.recycle();
    }
    shadowOf(Looper.getMainLooper()).idle();
  }
}
