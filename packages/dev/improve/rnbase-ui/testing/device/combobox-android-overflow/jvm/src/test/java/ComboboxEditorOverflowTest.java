import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.textinput.ReactTextInputManager;
import java.lang.reflect.Method;
import java.time.Duration;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, qualifiers = "420dpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class ComboboxEditorOverflowTest {
  private static final String TEXT = "this is a very long combobox value";

  private static ReactEditText editor(ThemedReactContext context, LinearLayout root, int width) {
    ReactTextInputManager manager = new ReactTextInputManager();
    ReactEditText editor = manager.createViewInstance(context);
    editor.setSingleLine(true);
    editor.setGravity(Gravity.LEFT | Gravity.CENTER_VERTICAL);
    editor.setPadding(0, 0, 0, 0);
    editor.setShowSoftInputOnFocus(false);
    manager.setFontSize(editor, 20);
    root.addView(editor, width, 100);
    return editor;
  }

  private static int nominalMaximum(ReactEditText editor) throws Exception {
    Method range = View.class.getDeclaredMethod("computeHorizontalScrollRange");
    range.setAccessible(true);
    int viewport = editor.getWidth() - editor.getCompoundPaddingLeft() - editor.getCompoundPaddingRight();
    return Math.max(0, (Integer) range.invoke(editor) - viewport);
  }

  private static void settle(LinearLayout root, ReactEditText editor) {
    root.getViewTreeObserver().dispatchOnPreDraw();
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(400));
    editor.computeScroll();
  }

  private static void key(LinearLayout root, int code) {
    assertTrue(root.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code)));
    root.dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
  }

  private static void checkpoint(String name, ReactEditText editor, int selection, int expectedScroll)
      throws Exception {
    int scroll = editor.getScrollX();
    int maximum = nominalMaximum(editor);
    boolean left = editor.canScrollHorizontally(-1);
    boolean right = editor.canScrollHorizontally(1);
    System.out.printf("%s selection=%d,%d scrollX=%d nominalMax=%d canScrollLeft=%b canScrollRight=%b width=%d fontSize=%.1f%n",
        name, editor.getSelectionStart(), editor.getSelectionEnd(), scroll, maximum, left, right,
        editor.getWidth(), editor.getTextSize());
    assertEquals(selection, editor.getSelectionStart());
    assertEquals(selection, editor.getSelectionEnd());
    if (expectedScroll == 0) {
      assertEquals(0, scroll);
      assertFalse(left);
      assertEquals(maximum > 0, right);
    } else {
      assertEquals(expectedScroll, scroll, 2);
      assertTrue(left);
      assertFalse(right);
    }
  }

  @Test
  public void focusedStockEditorRevealsBothEndpoints() throws Exception {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(ReactNativeFeatureFlagsLocalAccessor::new);
    try (var controller = Robolectric.buildActivity(Activity.class).setup().visible()) {
      Activity activity = controller.get();
      DisplayMetricsHolder.initDisplayMetrics(activity);
      var application = new BridgeReactContext(activity) {
        @Override public boolean isBridgeless() { return true; }
      };
      var context = new ThemedReactContext(application, activity, "ComboboxEditor", 1);
      var root = new LinearLayout(activity);
      root.setOrientation(LinearLayout.VERTICAL);
      ReactEditText narrow = editor(context, root, 168);
      ReactEditText shortEditor = editor(context, root, 378);
      narrow.setText(TEXT);
      shortEditor.setText("banana");
      activity.setContentView(root);
      root.measure(View.MeasureSpec.makeMeasureSpec(1080, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(480, View.MeasureSpec.EXACTLY));
      root.layout(0, 0, 1080, 480);
      controller.windowFocusChanged(true);

      narrow.requestFocusFromJS();
      assertTrue(narrow.isAttachedToWindow());
      assertSame(narrow, root.findFocus());
      int max = nominalMaximum(narrow);
      assertTrue(max > 0);
      narrow.setSelection(TEXT.length());
      settle(root, narrow);
      checkpoint("typed-at-end", narrow, TEXT.length(), max);
      key(root, KeyEvent.KEYCODE_MOVE_HOME);
      settle(root, narrow);
      checkpoint("home", narrow, 0, 0);
      key(root, KeyEvent.KEYCODE_MOVE_END);
      settle(root, narrow);
      checkpoint("end", narrow, TEXT.length(), max);
      assertEquals(TEXT, narrow.getText().toString());

      shortEditor.requestFocusFromJS();
      assertSame(shortEditor, root.findFocus());
      shortEditor.setSelection(6);
      assertEquals(0, nominalMaximum(shortEditor));
      key(root, KeyEvent.KEYCODE_MOVE_HOME);
      settle(root, shortEditor);
      checkpoint("short-home", shortEditor, 0, 0);
      checkpoint("unfocused-narrow", narrow, TEXT.length(), max);
    }
  }
}
