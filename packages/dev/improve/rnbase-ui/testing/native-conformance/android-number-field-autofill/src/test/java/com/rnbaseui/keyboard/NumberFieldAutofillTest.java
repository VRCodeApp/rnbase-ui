package com.rnbaseui.keyboard;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.view.View;
import android.view.autofill.AutofillValue;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.widget.LinearLayout;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BridgeReactContext;
import com.facebook.react.bridge.JavaOnlyArray;
import com.facebook.react.bridge.JavaOnlyMap;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlagsLocalAccessor;
import com.facebook.react.uimanager.DisplayMetricsHolder;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.textinput.ReactTextInputManager;
import com.facebook.react.views.view.ReactViewGroup;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.Implementation;
import org.robolectric.annotation.Implements;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE, shadows = {
    NumberFieldAutofillTest.EventBridge.class, NumberFieldAutofillTest.MapFactory.class,
})
public class NumberFieldAutofillTest {
  private static final int INPUT_TAG = 21;
  private static final int REGISTRATION_TAG = 23;

  @Implements(value = UIManagerHelper.class, isInAndroidSdk = false)
  public static class EventBridge {
    private static final List<Event<?>> events = new ArrayList<>();
    private static boolean active;
    private static boolean connected;
    private static int pasteOperations;

    @Implementation
    protected static EventDispatcher getEventDispatcher(ReactContext context) {
      return (EventDispatcher) Proxy.newProxyInstance(EventDispatcher.class.getClassLoader(),
          new Class<?>[] { EventDispatcher.class }, (proxy, method, args) -> {
            if (method.getName().equals("dispatchEvent")) events.add((Event<?>) args[0]);
            if (method.getName().equals("addListener")) pasteOperations++;
            return null;
          });
    }

    @Implementation
    protected static EventDispatcher getEventDispatcherForReactTag(ReactContext context, int tag) {
      return connected ? getEventDispatcher(context) : null;
    }
  }

  @Implements(value = Arguments.class, isInAndroidSdk = false)
  public static class MapFactory {
    @Implementation
    protected static WritableMap createMap() {
      return new JavaOnlyMap();
    }
  }

  private static class TextInputManager extends ReactTextInputManager {
    ReactEditText stockInput(ThemedReactContext context, int tag) {
      ReactEditText input = createViewInstance(context);
      input.setId(tag);
      addEventEmitters(context, input);
      setTextContentType(input, "postal-code");
      setImportantForAutofill(input, "yes");
      return input;
    }
  }

  private ActivityController<Activity> controller;
  private Activity activity;
  private LinearLayout layout;
  private ReactEditText input;
  private ReactEditText other;
  private ReactViewGroup registration;
  private RnbaseNumberFieldAutofillManager manager;

  @Before
  public void mount() {
    ReactNativeFeatureFlags.INSTANCE.setAccessorProvider$ReactAndroid(
        ReactNativeFeatureFlagsLocalAccessor::new);
    EventBridge.events.clear();
    EventBridge.active = true;
    EventBridge.connected = true;
    controller = Robolectric.buildActivity(Activity.class).setup().visible();
    activity = controller.get();
    DisplayMetricsHolder.initDisplayMetrics(activity);
    BridgeReactContext application = new BridgeReactContext(activity) {
      @Override public boolean isBridgeless() { return true; }
      @Override public boolean hasActiveReactInstance() { return EventBridge.active; }
    };
    ThemedReactContext context = new ThemedReactContext(application, activity, "AutofillTest", 2);
    manager = (RnbaseNumberFieldAutofillManager) new RnbaseHardwareKeyboardPackage()
        .createViewManagers(null).stream()
        .filter(candidate -> "RnbaseNumberFieldAutofill".equals(candidate.getName()))
        .findFirst().orElseThrow();
    assertTrue(manager.getNativeProps().containsKey("inputTag"));
    registration = manager.createViewInstance(context);
    registration.setId(REGISTRATION_TAG);
    TextInputManager inputs = new TextInputManager();
    input = inputs.stockInput(context, INPUT_TAG);
    other = inputs.stockInput(context, 25);
    assertSame(ReactEditText.class, input.getClass());
    layout = new LinearLayout(activity);
    layout.setOrientation(LinearLayout.VERTICAL);
    layout.addView(input, 320, 56);
    layout.addView(other, 320, 56);
    layout.addView(registration, 0, 0);
    activity.setContentView(layout);
    controller.windowFocusChanged(true);
    input.requestFocusFromJS();
    EventBridge.events.clear();
    assertTrue(input.isAttachedToWindow());
    assertSame(input, layout.findFocus());
    assertEquals(View.AUTOFILL_TYPE_TEXT, input.getAutofillType());
    assertEquals(View.AUTOFILL_HINT_POSTAL_CODE, input.getAutofillHints()[0]);
    assertNull(input.getReceiveContentMimeTypes());
  }

  @Test
  public void autofillCanTargetAnUnfocusedEditorWithoutTakingFocus() throws Exception {
    manager.setInputTag(registration, INPUT_TAG);
    other.requestFocusFromJS();
    EventBridge.events.clear();

    input.autofill(AutofillValue.forText("7"));

    assertSame(other, layout.findFocus());
    assertEquals("", input.getText().toString());
    assertEquals("7", data(only("topNumberFieldAutofill")).getString("text"));
    assertTrue(events("topChange").isEmpty());
  }

  @After
  public void unmount() {
    if (controller != null) controller.pause().stop().destroy();
  }

  @Test
  public void autofillProvidesAnAttemptWithoutInsertingIntoTheStockEditor() throws Exception {
    manager.setInputTag(registration, INPUT_TAG);
    assertEquals("text/plain", input.getReceiveContentMimeTypes()[0]);
    View nativeEditor = input;
    nativeEditor.autofill(AutofillValue.forText("7"));

    assertEquals("", input.getText().toString());
    assertSame(input, layout.findFocus());
    assertEquals(0, input.getSelectionStart());
    assertTrue(events("topChange").isEmpty());
    Event<?> attempt = only("topNumberFieldAutofill");
    assertEquals(REGISTRATION_TAG, attempt.getViewTag());
    assertFalse(attempt.canCoalesce());
    WritableMap data = data(attempt);
    assertEquals("7", data.getString("text"));
    assertEquals(INPUT_TAG, data.getInt("inputTag"));
    assertEquals("onNumberFieldAutofill",
        ((java.util.Map<?, ?>) manager.getExportedCustomDirectEventTypeConstants()
            .get("topNumberFieldAutofill")).get("registrationName"));

    String receipt = System.getProperty("rnbase.autofill.receipt");
    if (receipt != null) {
      Files.writeString(Path.of(receipt), new JSONObject(data.toHashMap()).toString(2) + "\n");
    }
  }

  @Test
  public void capturesRepeatedAutofillWithoutChangingTheEditorsOrTheirFocus() throws Exception {
    manager.setInputTag(registration, INPUT_TAG);
    other.requestFocusFromJS();
    JSONObject receipt = new JSONObject();
    View editor = input;
    assertEquals(View.AUTOFILL_TYPE_NONE, registration.getAutofillType());
    assertFalse(registration.isFocusable());

    for (String text : List.of("b", "B", "CA", "Canada", "canada", "US", "2", "Bob", "beta", "apple",
        "orange")) {
      EventBridge.events.clear();
      editor.autofill(AutofillValue.forText(text));

      Event<?> attempt = only("topNumberFieldAutofill");
      assertEquals(REGISTRATION_TAG, attempt.getViewTag());
      assertEquals(INPUT_TAG, data(attempt).getInt("inputTag"));
      assertEquals(text, data(attempt).getString("text"));
      assertTrue(events("topChange").isEmpty());
      assertEquals("", input.getText().toString());
      assertEquals("", other.getText().toString());
      assertSame(other, layout.findFocus());
      receipt.put(text, new JSONObject(data(attempt).toHashMap()));
    }

    String path = System.getProperty("rnbase.autofill.comboboxReceipt");
    if (path != null) {
      Files.writeString(Path.of(path), receipt.toString(2) + "\n");
    }
  }

  @Test
  public void programmaticTextAndSelectionDoNotDispatchAutofill() {
    manager.setInputTag(registration, INPUT_TAG);
    new ReactTextInputManager().receiveCommand(
        input, "setTextAndSelection", JavaOnlyArray.of(0, "b", 1, 1));

    assertEquals("b", input.getText().toString());
    assertEquals(1, input.getSelectionStart());
    assertEquals(1, input.getSelectionEnd());
    assertSame(input, layout.findFocus());
    assertTrue(events("topChange").isEmpty());
    assertTrue(events("topNumberFieldAutofill").isEmpty());
  }

  @Test
  public void stockEditorReportsMarkedReplacementsBeforeCompositionFinishes() throws Exception {
    InputConnection connection = input.onCreateInputConnection(new EditorInfo());
    assertNotNull(connection);
    JSONArray changes = new JSONArray();
    for (String marked : List.of("a", "ab")) {
      EventBridge.events.clear();
      assertTrue(connection.setComposingText(marked, 1));
      assertEquals(0, BaseInputConnection.getComposingSpanStart(input.getText()));
      assertEquals(marked.length(), BaseInputConnection.getComposingSpanEnd(input.getText()));
      assertStockChange(input, marked);
      JSONArray batch = new JSONArray();
      for (Event<?> change : events("topChange")) {
        batch.put(new JSONObject(data(change).toHashMap()));
      }
      changes.put(batch);
    }

    EventBridge.events.clear();
    assertTrue(connection.finishComposingText());
    assertEquals(-1, BaseInputConnection.getComposingSpanStart(input.getText()));
    assertEquals("ab", input.getText().toString());
    assertTrue(events("topChange").isEmpty());
    String path = System.getProperty("rnbase.combobox.composingReceipt");
    if (path != null) {
      Files.writeString(Path.of(path), changes.toString(2) + "\n");
    }
  }

  @Test
  public void clipboardAndImeInputContinueThroughTheStockChangeListener() throws Exception {
    manager.setInputTag(registration, INPUT_TAG);
    ClipboardManager clipboard = activity.getSystemService(ClipboardManager.class);
    clipboard.setPrimaryClip(ClipData.newPlainText("fixture", "7"));
    assertTrue(input.onTextContextMenuItem(android.R.id.paste));
    List<String> registeredPaste = assertStockChange(input, "7");
    assertEquals(1, input.getSelectionStart());

    EventBridge.events.clear();
    assertTrue(input.onCreateInputConnection(new EditorInfo()).commitText("7", 1));
    List<String> registeredTyping = assertStockChange(input, "77");
    assertEquals(2, input.getSelectionStart());

    other.requestFocusFromJS();
    assertSame(other, layout.findFocus());
    EventBridge.events.clear();
    assertTrue(other.onTextContextMenuItem(android.R.id.paste));
    assertEquals(registeredPaste, assertStockChange(other, "7"));
    assertEquals(1, other.getSelectionStart());

    EventBridge.events.clear();
    assertTrue(other.onCreateInputConnection(new EditorInfo()).commitText("7", 1));
    assertEquals(registeredTyping, assertStockChange(other, "77"));
    assertEquals(2, other.getSelectionStart());
  }

  @Test
  public void absentOrDetachedRegistrationAndInactiveTransportKeepStockAutofill() throws Exception {
    input.autofill(AutofillValue.forText("7"));
    assertStockChange(input, "7");

    manager.setInputTag(registration, INPUT_TAG);
    other.autofill(AutofillValue.forText("7"));
    assertEquals("7", other.getText().toString());
    assertTrue(events("topNumberFieldAutofill").isEmpty());

    EventBridge.events.clear();
    EventBridge.active = false;
    input.autofill(AutofillValue.forText("8"));
    assertStockChange(input, "8");

    EventBridge.events.clear();
    EventBridge.active = true;
    EventBridge.connected = false;
    input.autofill(AutofillValue.forText("6"));
    assertStockChange(input, "6");

    EventBridge.events.clear();
    EventBridge.connected = true;
    layout.removeView(registration);
    assertNull(input.getReceiveContentMimeTypes());
    input.autofill(AutofillValue.forText("9"));
    assertStockChange(input, "9");
  }

  @Test
  public void clipboardFirstStillDeliversAutofill() throws Exception {
    checkSharedContentReceiver(true);
  }

  @Test
  public void autofillFirstStillObservesClipboard() throws Exception {
    checkSharedContentReceiver(false);
  }

  private void checkSharedContentReceiver(boolean clipboardFirst) throws Exception {
    if (!clipboardFirst) manager.setInputTag(registration, INPUT_TAG);
    RnbaseHardwareKeyScope scope = new RnbaseHardwareKeyScope((ThemedReactContext) input.getContext());
    scope.setInputTag(INPUT_TAG);
    scope.setTextInputMode("editable");
    scope.setNumberFieldPaste(true);
    layout.addView(scope, 0, 0);
    scope.attachInput();
    if (clipboardFirst) manager.setInputTag(registration, INPUT_TAG);

    input.autofill(AutofillValue.forText("7"));
    assertEquals("7", data(only("topNumberFieldAutofill")).getString("text"));
    assertEquals("", input.getText().toString());

    ClipboardManager clipboard = activity.getSystemService(ClipboardManager.class);
    clipboard.setPrimaryClip(ClipData.newPlainText("fixture", "4"));
    int previous = EventBridge.pasteOperations;
    assertTrue(input.onTextContextMenuItem(android.R.id.paste));
    assertEquals(previous + 1, EventBridge.pasteOperations);
    assertEquals("4", input.getText().toString());

    if (clipboardFirst) {
      manager.setInputTag(registration, 0);
      assertTrue(input.onTextContextMenuItem(android.R.id.paste));
      assertEquals(previous + 2, EventBridge.pasteOperations);
      layout.removeView(scope);
    } else {
      layout.removeView(scope);
      EventBridge.events.clear();
      input.autofill(AutofillValue.forText("8"));
      assertEquals("8", data(only("topNumberFieldAutofill")).getString("text"));
      manager.setInputTag(registration, 0);
    }
    assertNull(input.getReceiveContentMimeTypes());
  }

  @Test
  public void existingAndLaterReceiveContentRegistrationsKeepTheirOwnership() throws Exception {
    String[] mimeTypes = { "text/plain" };
    List<Integer> origins = new ArrayList<>();
    input.setOnReceiveContentListener(mimeTypes, (view, content) -> {
      origins.add(content.getSource());
      return content;
    });
    manager.setInputTag(registration, INPUT_TAG);
    input.autofill(AutofillValue.forText("7"));
    assertStockChange(input, "7");
    assertEquals(List.of(android.view.ContentInfo.SOURCE_AUTOFILL), origins);
    assertSame(mimeTypes, input.getReceiveContentMimeTypes());

    manager.setInputTag(registration, 0);
    input.setOnReceiveContentListener(null, null);
    manager.setInputTag(registration, INPUT_TAG);
    assertNotNull(input.getReceiveContentMimeTypes());
    input.setOnReceiveContentListener(mimeTypes, (view, content) -> content);
    manager.setInputTag(registration, 0);
    assertSame(mimeTypes, input.getReceiveContentMimeTypes());
  }

  private List<String> assertStockChange(ReactEditText editor, String text) throws Exception {
    assertEquals(text, editor.getText().toString());
    List<Event<?>> changes = events("topChange");
    List<String> states = new ArrayList<>();
    for (Event<?> change : changes) {
      WritableMap payload = data(change);
      assertEquals(editor.getId(), payload.getInt("target"));
      assertFalse(payload.hasKey("source"));
      states.add(payload.getString("text"));
    }
    assertFalse(states.isEmpty());
    assertEquals(text, states.get(states.size() - 1));
    assertTrue(events("topNumberFieldAutofill").isEmpty());
    return states;
  }

  private static List<Event<?>> events(String name) {
    return EventBridge.events.stream().filter(event -> event.getEventName().equals(name)).toList();
  }

  private static Event<?> only(String name) {
    List<Event<?>> matching = events(name);
    assertEquals(name, 1, matching.size());
    return matching.get(0);
  }

  private static WritableMap data(Event<?> event) throws Exception {
    Method method = event.getClass().getDeclaredMethod("getEventData");
    method.setAccessible(true);
    return (WritableMap) method.invoke(event);
  }
}
