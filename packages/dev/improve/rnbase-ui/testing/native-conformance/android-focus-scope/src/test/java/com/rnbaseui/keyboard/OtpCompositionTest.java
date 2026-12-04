package com.rnbaseui.keyboard;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.text.Editable;
import android.text.InputFilter;
import android.text.SpannableStringBuilder;
import android.text.TextWatcher;
import android.view.View;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.widget.Button;
import android.widget.LinearLayout;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.textinput.ReactEditText;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.LooperMode;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
@LooperMode(LooperMode.Mode.PAUSED)
public class OtpCompositionTest {
  private ActivityController<Activity> controller;
  private LinearLayout root;
  private ReactEditText input;
  private Button outside;
  private InputConnection connection;
  private RnbaseOtpComposition observer;
  private final List<String> events = new ArrayList<>();
  private final InputFilter previousFilter = new InputFilter.LengthFilter(16);

  @Before
  public void mountEditor() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    Activity activity = controller.get();
    DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(activity);
    BridgeReactContext reactContext = new BridgeReactContext(activity) {
      // The native editor has no JS bridge in this JVM test. No legacy UIManager is needed.
      @Override public <T extends NativeModule> T getNativeModule(Class<T> module) {
        return null;
      }
    };
    ThemedReactContext context = new ThemedReactContext(reactContext, activity, "OTP fixture", 1);
    root = new LinearLayout(activity);
    root.setOrientation(LinearLayout.VERTICAL);
    input = new ReactEditText(context);
    input.setSingleLine(true);
    input.setFilters(new InputFilter[] {previousFilter});
    outside = new Button(activity);
    root.addView(input);
    root.addView(outside);
    activity.setContentView(root);
    root.measure(View.MeasureSpec.makeMeasureSpec(360, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(640, View.MeasureSpec.EXACTLY));
    root.layout(0, 0, 360, 640);
    controller.windowFocusChanged(true);
    input.requestFocusFromJS();
    assertSame(input, root.findFocus());
    connection = input.onCreateInputConnection(new EditorInfo());
    assertNotNull(connection);

    // AppCompat can call TextWatcher more than once for one text mutation.
    input.addTextChangedListener(new TextWatcher() {
      private String lastText = input.getText().toString();
      @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) {}
      @Override public void onTextChanged(CharSequence text, int start, int before, int count) {
        if (!lastText.contentEquals(text)) {
          lastText = text.toString();
          events.add("change:" + lastText);
        }
      }
      @Override public void afterTextChanged(Editable text) {}
    });
    observer = new RnbaseOtpComposition(input, (phase, text) -> events.add(phase + ":" + text));
  }

  @After
  public void unmountEditor() {
    if (observer != null) observer.release();
    if (controller != null) controller.close();
  }

  @Test
  public void observesThreeMarkedEditsAndOneUnchangedFinish() {
    for (String text : List.of("d", "dd", "ddd")) {
      assertTrue(connection.setComposingText(text, 1));
      assertEquals(text, input.getText().toString());
      assertEquals(0, BaseInputConnection.getComposingSpanStart(input.getText()));
      assertEquals(text.length(), BaseInputConnection.getComposingSpanEnd(input.getText()));
      assertTrue(observer.hasActiveMark());
      shadowOf(Looper.getMainLooper()).idle();
      assertSame(input, root.findFocus());
    }
    assertEquals(List.of("start:", "change:d", "change:dd", "change:ddd"), events);
    assertTrue(connection.finishComposingText());
    assertEquals(-1, BaseInputConnection.getComposingSpanStart(input.getText()));
    assertFalse(observer.hasActiveMark());
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(List.of("start:", "change:d", "change:dd", "change:ddd", "finish:ddd"), events);
    assertTrue(connection.finishComposingText());
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(5, events.size());
  }

  @Test
  public void observesCommittedReplacementAfterItsTextNotification() {
    assertTrue(connection.setComposingText("d", 1));
    assertTrue(connection.commitText("E", 1));
    assertEquals(List.of("start:", "change:d", "change:E", "finish:E"), events);
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(4, events.size());
  }

  @Test
  public void keepsOneCompositionAcrossAPlatformBatchEdit() {
    assertTrue(connection.beginBatchEdit());
    for (String text : List.of("d", "dd", "ddd")) {
      assertTrue(connection.setComposingText(text, 1));
      assertEquals(text, input.getText().toString());
    }
    assertTrue(connection.finishComposingText());
    connection.endBatchEdit();
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(List.of("start:", "change:d", "change:dd", "change:ddd", "finish:ddd"), events);
    assertTrue(connection.commitText("e", 1));
    assertEquals("change:ddde", events.get(5));
    assertEquals(6, events.size());
  }

  @Test
  public void ordinaryTypingAndDeletionProduceOnlyImmediateTextChanges() {
    assertTrue(connection.commitText("1", 1));
    assertTrue(connection.commitText("23", 1));
    assertTrue(connection.deleteSurroundingText(1, 0));
    assertEquals(List.of("change:1", "change:123", "change:12"), events);
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(3, events.size());
    assertSame(input, root.findFocus());
  }

  private void enableStockKeyPress() {
    input.setId(73);
    input.setOnKeyPress(true);
    input.setEventDispatcher((EventDispatcher) Proxy.newProxyInstance(
        EventDispatcher.class.getClassLoader(), new Class<?>[] {EventDispatcher.class},
        (proxy, method, args) -> {
          if (method.getName().equals("dispatchEvent")) {
            var event = (Event<?>) args[0];
            assertEquals("topKeyPress", event.getEventName());
            assertEquals(input.getId(), event.getViewTag());
            events.add("key:" + event.internal_getEventData$ReactAndroid().getString("key"));
          }
          return null;
        }));
    connection = input.onCreateInputConnection(new EditorInfo());
    assertNotNull(connection);
  }

  @Test
  @Config(shadows = {AndroidMenuTabBridgeTest.MapFactory.class})
  public void markedDeletionAndNextOrdinaryBackspace() throws Exception {
    enableStockKeyPress();
    assertTrue(connection.setComposingText("a", 1));
    assertTrue(observer.hasActiveMark());
    assertEquals("a", input.getText().toString());
    assertEquals(List.of("start:", "change:a", "key:a"), events);
    boolean splitBatch = "split".equals(System.getenv("RNBASE_OTP_EMPTY_BATCH"));
    if (splitBatch) {
      assertTrue(connection.beginBatchEdit());
    } else {
      // The next independent key can already be queued when the IME clears its marked text.
      input.post(() -> connection.deleteSurroundingText(1, 0));
    }
    assertTrue(connection.setComposingText("", 1));
    assertTrue(connection.finishComposingText());
    shadowOf(Looper.getMainLooper()).idle();
    assertSame(input, root.findFocus());
    assertFalse(observer.hasActiveMark());
    assertEquals("", input.getText().toString());
    if (splitBatch) {
      connection.endBatchEdit();
      assertTrue(connection.deleteSurroundingText(1, 0));
    }
    var capture = System.getenv("RNBASE_OTP_EMPTY_CAPTURE");
    var actual = new JSONArray(events);
    if (capture != null) Files.writeString(Path.of(capture), actual.toString(2) + "\n");
    else assertEquals(new JSONArray(Files.readString(Path.of("otp-empty-composition.json"))).toString(),
        actual.toString());
  }

  @Test
  @Config(shadows = {AndroidMenuTabBridgeTest.MapFactory.class})
  public void explicitReplacementLeavesTheNextBackspaceIndependent() throws Exception {
    enableStockKeyPress();
    // IMEs can pass plain or styled text to the API 34+ replacement operation.
    for (CharSequence empty : List.of("", new SpannableStringBuilder(""))) {
      events.clear();
      assertTrue(connection.setComposingText("a", 1));
      assertTrue(observer.hasActiveMark());
      assertTrue(connection.beginBatchEdit());
      assertTrue(connection.replaceText(0, 1, empty, 1, null));
      assertTrue(connection.finishComposingText());
      shadowOf(Looper.getMainLooper()).idle();
      connection.endBatchEdit();
      assertFalse(observer.hasActiveMark());
      assertEquals("", input.getText().toString());
      assertEquals(List.of("start:", "change:a", "key:a", "change:", "finish:"), events);

      assertTrue(connection.deleteSurroundingText(1, 0));
      assertSame(input, root.findFocus());
      var actual = new JSONArray(events);
      assertEquals(new JSONArray(Files.readString(Path.of("otp-replace-composition.json"))).toString(),
          actual.toString());
      var capture = System.getenv("RNBASE_OTP_REPLACE_CAPTURE");
      if (capture != null) Files.writeString(Path.of(capture), actual.toString(2) + "\n");
    }
  }

  @Test
  @Config(shadows = {AndroidMenuTabBridgeTest.MapFactory.class})
  public void emptyCommitRetainsItsKeyboardOrder() {
    enableStockKeyPress();
    assertTrue(connection.setComposingText("a", 1));
    assertTrue(connection.commitText("", 1));
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(List.of("start:", "change:a", "key:a", "key:Backspace", "change:", "finish:"), events);
  }

  @Test
  @Config(shadows = {AndroidMenuTabBridgeTest.MapFactory.class})
  public void emptyEditWithinOneImeBatchKeepsItsInferredKey() {
    enableStockKeyPress();
    assertTrue(connection.setComposingText("a", 1));
    assertTrue(connection.beginBatchEdit());
    assertTrue(connection.setComposingText("", 1));
    connection.endBatchEdit();
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(List.of("start:", "change:a", "key:a", "change:", "key:Backspace", "finish:"), events);
  }

  @Test
  public void newMarkedInputAfterEmptyEditGetsItsOwnComposition() {
    assertTrue(connection.setComposingText("a", 1));
    assertTrue(connection.setComposingText("", 1));
    assertTrue(connection.setComposingText("b", 1));
    assertTrue(connection.finishComposingText());
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(List.of("start:", "change:a", "change:", "finish:", "start:", "change:b", "finish:b"), events);
  }

  @Test
  public void stockChangesAloneDoNotIdentifyTheUnchangedFinish() {
    observer.release();
    observer = null;
    for (String text : List.of("d", "dd", "ddd")) {
      assertTrue(connection.setComposingText(text, 1));
    }
    assertTrue(connection.finishComposingText());
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(List.of("change:d", "change:dd", "change:ddd"), events);
    assertSame(input, root.findFocus());
  }

  @Test
  public void dropsPendingFinishWhenEditorLosesFocusAndRestoresFiltersOnRelease() {
    assertTrue(connection.setComposingText("d", 1));
    assertTrue(connection.finishComposingText());
    assertTrue(outside.requestFocus());
    shadowOf(Looper.getMainLooper()).idle();
    assertEquals(List.of("start:", "change:d", "cancel:"), events);
    observer.release();
    observer = null;
    assertArrayEquals(new InputFilter[] {previousFilter}, input.getFilters());
    assertSame(outside, root.findFocus());
  }
}
