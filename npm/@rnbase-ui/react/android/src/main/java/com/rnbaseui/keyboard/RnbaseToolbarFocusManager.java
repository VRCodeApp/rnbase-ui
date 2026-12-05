package com.rnbaseui.keyboard;

import android.util.LongSparseArray;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import android.view.inputmethod.BaseInputConnection;
import com.facebook.react.R;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.internal.featureflags.ReactNativeFeatureFlags;
import com.facebook.react.uimanager.ReactAccessibilityDelegate.AccessibilityRole;
import com.facebook.react.uimanager.ReactAccessibilityDelegate.Role;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventCategoryDef;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

public final class RnbaseToolbarFocusManager extends ReactViewManager {
  private static final int FOCUS_TOOLBAR_ITEM = 3;
  private static final int FOCUS_TOOLBAR_ITEM_FROM_KEYBOARD = 4;

  @Override public String getName() { return "RnbaseToolbarFocus"; }

  @Override public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new ToolbarView(context);
  }

  @ReactProp(name = "toolbarFocus")
  public void setToolbarFocus(ReactViewGroup view, ReadableMap value) {
    ((ToolbarView) view).setFocusPolicy(value);
  }

  @Override public Map<String, Integer> getCommandsMap() {
    var commands = new HashMap<>(super.getCommandsMap());
    commands.put("focusToolbarItem", FOCUS_TOOLBAR_ITEM);
    commands.put("focusToolbarItemFromKeyboard", FOCUS_TOOLBAR_ITEM_FROM_KEYBOARD);
    return commands;
  }

  @Override public void receiveCommand(ReactViewGroup view, String command, ReadableArray args) {
    if ("focusToolbarItem".equals(command) && args != null && args.size() == 1) {
      ((ToolbarView) view).focusItemFromPointer(args.getInt(0));
    } else if ("focusToolbarItemFromKeyboard".equals(command) && args != null && args.size() == 2) {
      ((ToolbarView) view).focusItemFromKeyboard(args.getInt(0), args.getInt(1));
    } else {
      super.receiveCommand(view, command, args);
    }
  }

  static View toolbarAncestor(View view) {
    if (view instanceof ToolbarView) return view;
    for (ViewParent parent = view == null ? null : view.getParent(); parent != null;
        parent = parent.getParent()) {
      if (parent instanceof ToolbarView toolbar) return toolbar;
    }
    return null;
  }

  private static final class ToolbarView extends ReactViewGroup {
    private final Set<Integer> items = new HashSet<>();
    private final Set<Integer> disabled = new HashSet<>();
    private final Map<ReactEditText, RnbaseReadOnlyInput> readOnlyEditors = new HashMap<>();
    private final LongSparseArray<Long> presses = new LongSparseArray<>();
    private final ViewTreeObserver.OnPreDrawListener reconcile = () -> {
      reconcileEditors();
      return true;
    };
    private int active;
    private boolean vertical;
    private boolean rtl;

    ToolbarView(ThemedReactContext context) { super(context); }

    void setFocusPolicy(ReadableMap value) {
      items.clear();
      disabled.clear();
      if (value != null) {
        readTags(items, value.getArray("tags"));
        readTags(disabled, value.getArray("disabled"));
      }
      active = value == null ? 0 : value.getInt("active");
      vertical = value != null && value.getBoolean("vertical");
      rtl = value != null && value.getBoolean("rtl");
      // Fabric may still be applying the children's prop updates in this batch.
      if (isAttachedToWindow()) post(this::reconcileEditors);
    }

    void focusItemFromPointer(int tag) {
      if (!items.contains(tag) || disabled.contains(tag)) return;
      View target = findViewById(tag);
      if (target instanceof ReactViewGroup && target != this && target.isEnabled()
          && target.isShown() && target.hasWindowFocus()) {
        RnbaseHardwareKeyScope.requestMouseFocus(target);
      }
    }

    void focusItemFromKeyboard(int sourceTag, int targetTag) {
      View source = findFocus();
      if (!isItem(source) || source.getId() != sourceTag || toolbarAncestor(source) != this
          || !items.contains(targetTag)) return;
      View target = findViewById(targetTag);
      if (target != null && target != this && toolbarAncestor(target) == this
          && target.isEnabled() && target.isShown()) {
        RnbaseDialogKeyboard.requestFocus(target, true);
      }
    }

    private static void readTags(Set<Integer> target, ReadableArray tags) {
      if (tags == null) return;
      for (int index = 0; index < tags.size(); index++) target.add(tags.getInt(index));
    }

    @Override protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      getViewTreeObserver().addOnPreDrawListener(reconcile);
    }

    @Override protected void onDetachedFromWindow() {
      getViewTreeObserver().removeOnPreDrawListener(reconcile);
      readOnlyEditors.values().forEach(editor -> editor.release(null));
      readOnlyEditors.clear();
      presses.clear();
      super.onDetachedFromWindow();
    }

    private void reconcileEditors() {
      if (!isAttachedToWindow()) return;
      for (Iterator<Map.Entry<ReactEditText, RnbaseReadOnlyInput>> iterator =
          readOnlyEditors.entrySet().iterator(); iterator.hasNext();) {
        Map.Entry<ReactEditText, RnbaseReadOnlyInput> entry = iterator.next();
        ReactEditText editor = entry.getKey();
        int tag = editor.getId();
        if (!disabled.contains(tag) || !items.contains(tag) || findViewById(tag) != editor) {
          // Releasing Toolbar ownership must also respect the editor's committed native state.
          boolean staysDisabled = disabled.contains(tag)
              || Boolean.TRUE.equals(editor.getTag(R.id.accessibility_state_disabled));
          entry.getValue().release(staysDisabled ? null : "editable");
          iterator.remove();
        }
      }
      for (int tag : disabled) {
        if (items.contains(tag) && findViewById(tag) instanceof ReactEditText editor
            && editor.getClass() == ReactEditText.class && editor.isAttachedToWindow()
            && !readOnlyEditors.containsKey(editor)) {
          readOnlyEditors.put(editor, new RnbaseReadOnlyInput(editor, true));
        }
      }
    }

    @Override public void addFocusables(ArrayList<View> views, int direction, int mode) {
      if ((direction != FOCUS_FORWARD && direction != FOCUS_BACKWARD) || items.isEmpty()) {
        super.addFocusables(views, direction, mode);
        return;
      }
      reconcileEditors();
      // Use the mounted focus during a native blur/focus before JS commits its highlight.
      View focused = findFocus();
      int stop = focused != null && items.contains(focused.getId()) ? focused.getId() : active;
      View candidate = findViewById(stop);
      if (candidate != null && candidate.isShown() && candidate.isEnabled()) {
        candidate.addFocusables(views, direction, mode);
      }
    }

    @Override public boolean dispatchKeyEventPreIme(KeyEvent event) {
      return super.dispatchKeyEventPreIme(event) || routeKey(event);
    }

    private boolean routeKey(KeyEvent event) {
      if (!event.isFromSource(InputDevice.SOURCE_KEYBOARD)
          || (event.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) != 0) return false;
      int code = event.getKeyCode();
      String key = switch (code) {
        case KeyEvent.KEYCODE_DPAD_UP -> vertical ? "ArrowUp" : null;
        case KeyEvent.KEYCODE_DPAD_DOWN -> vertical ? "ArrowDown" : null;
        case KeyEvent.KEYCODE_DPAD_LEFT -> vertical ? null : "ArrowLeft";
        case KeyEvent.KEYCODE_DPAD_RIGHT -> vertical ? null : "ArrowRight";
        case KeyEvent.KEYCODE_SPACE -> " ";
        case KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER -> "Enter";
        default -> null;
      };
      if (key == null) return false;
      long press = ((long) event.getDeviceId() << 32) | code;
      boolean held = Long.valueOf(event.getDownTime()).equals(presses.get(press));
      View focused = findFocus();
      if (event.getAction() == KeyEvent.ACTION_UP && held) {
        presses.remove(press);
        if (!event.isCanceled() && isItem(focused)) emit(focused, event, key, "topKeyUp");
        return true;
      }
      if (event.getAction() != KeyEvent.ACTION_DOWN || !isItem(focused)
          || event.isCanceled() || !event.hasNoModifiers()
          || (event.getRepeatCount() != 0 && !held)) {
        return false;
      }
      if (key.equals(" ") || key.equals("Enter")) {
        Object role = focused.getTag(R.id.role);
        if (focused.getClass() != ReactViewGroup.class || !focused.isClickable()
            || disabled.contains(focused.getId()) || (role != Role.BUTTON && role != Role.SWITCH
                && role != Role.COMBOBOX)) {
          return false;
        }
      } else if (focused instanceof ReactEditText editor && !disabled.contains(focused.getId())
          && (AccessibilityRole.fromViewTag(editor) == AccessibilityRole.ADJUSTABLE
              || !atBoundary(editor, code))) {
        return false;
      }
      // RN's capture emits asynchronously before Android runs default search or click.
      // Handle owned keys first so the packed component can choose a target or veto activation.
      if (!emit(focused, event, key, "topKeyDown")) return false;
      presses.put(press, event.getDownTime());
      return true;
    }

    private boolean isItem(View view) {
      return view != null && view.isFocused() && view.hasWindowFocus() && view.isShown()
          && items.contains(view.getId());
    }

    private boolean atBoundary(ReactEditText editor, int code) {
      var text = editor.getText();
      int start = editor.getSelectionStart();
      if (text == null || start < 0 || start != editor.getSelectionEnd()
          || BaseInputConnection.getComposingSpanStart(text) >= 0) return false;
      boolean backward = vertical ? code == KeyEvent.KEYCODE_DPAD_UP
          : code == (rtl ? KeyEvent.KEYCODE_DPAD_RIGHT : KeyEvent.KEYCODE_DPAD_LEFT);
      return backward ? start == 0 : start == text.length();
    }

    private boolean emit(View view, KeyEvent event, String key, String name) {
      int tag = view.getId();
      var dispatcher = UIManagerHelper.getEventDispatcherForReactTag((ThemedReactContext) getContext(), tag);
      if (dispatcher == null) return false;
      WritableMap payload = Arguments.createMap();
      payload.putInt("target", tag);
      payload.putString("key", key);
      payload.putString("code", key.equals(" ") ? "Space" : key);
      payload.putDouble("timestamp", event.getEventTime());
      payload.putBoolean("repeat", event.getRepeatCount() > 0);
      payload.putBoolean("rnbaseToolbarKey", true);
      payload.putBoolean("rnbaseToolbarFocusFallback", !ReactNativeFeatureFlags.enableImperativeFocus());
      dispatcher.dispatchEvent(new ToolbarKeyEvent(UIManagerHelper.getSurfaceId(view), tag, name, payload));
      return true;
    }
  }

  private static final class ToolbarKeyEvent extends Event<ToolbarKeyEvent> {
    private final String name;
    private final WritableMap data;

    ToolbarKeyEvent(int surface, int target, String name, WritableMap data) {
      super(surface, target);
      this.name = name;
      this.data = data;
    }

    @Override public String getEventName() { return name; }
    @Override public boolean canCoalesce() { return false; }
    @Override public int getEventCategory() { return EventCategoryDef.DISCRETE; }
    @Override protected WritableMap getEventData() { return data; }
  }
}
