package com.rnbaseui.keyboard;

import android.os.Build;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.TextUtils;
import android.text.method.KeyListener;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.core.view.AccessibilityDelegateCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.views.textinput.ReactEditText;
import com.facebook.react.views.textinput.ReactTextInputManager;
import java.util.ArrayList;
import java.util.Arrays;

/** Owns the editing guards of one stock React Native input for its read-only lifetime. */
final class RnbaseReadOnlyInput {
  private final ReactEditText input;
  private final boolean keepDisabled;
  private final AccessibilityDelegateCompat originalAccessibility;
  private final boolean wasFocusable;
  private final boolean wasFocusableInTouchMode;
  private final boolean wasClickable;
  private final boolean wasLongClickable;
  private final int wasImportantForAutofill;
  private final ViewTreeObserver observer;
  private KeyListener originalKeyListener;
  private boolean applyingValue;

  private final InputFilter blockEdits = (source, start, end, destination, from, to) ->
      applyingValue ? null : destination.subSequence(from, to);

  private final ViewTreeObserver.OnPreDrawListener reconcile = () -> {
    protect();
    return true;
  };

  private final AccessibilityDelegateCompat accessibility = new AccessibilityDelegateCompat() {
    @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfoCompat info) {
      if (originalAccessibility != null) {
        originalAccessibility.onInitializeAccessibilityNodeInfo(host, info);
      } else {
        super.onInitializeAccessibilityNodeInfo(host, info);
      }
      // React Native's delegate also reads its original disabled accessibility prop.
      info.setEnabled(!keepDisabled && host.isEnabled());
      info.setEditable(false);
      info.removeAction(AccessibilityNodeInfoCompat.AccessibilityActionCompat.ACTION_SET_TEXT);
      info.removeAction(AccessibilityNodeInfoCompat.AccessibilityActionCompat.ACTION_PASTE);
      info.removeAction(AccessibilityNodeInfoCompat.AccessibilityActionCompat.ACTION_CUT);
    }

    @Override public boolean performAccessibilityAction(View host, int action, Bundle arguments) {
      if (action == AccessibilityNodeInfo.ACTION_SET_TEXT
          || action == AccessibilityNodeInfo.ACTION_PASTE
          || action == AccessibilityNodeInfo.ACTION_CUT) {
        return false;
      }
      return originalAccessibility != null
          ? originalAccessibility.performAccessibilityAction(host, action, arguments)
          : super.performAccessibilityAction(host, action, arguments);
    }
  };

  RnbaseReadOnlyInput(ReactEditText input) {
    this(input, false);
  }

  RnbaseReadOnlyInput(ReactEditText input, boolean keepDisabled) {
    this.input = input;
    this.keepDisabled = keepDisabled;
    wasFocusable = input.isFocusable();
    wasFocusableInTouchMode = input.isFocusableInTouchMode();
    wasClickable = input.isClickable();
    wasLongClickable = input.isLongClickable();
    wasImportantForAutofill = Build.VERSION.SDK_INT >= 26 ? input.getImportantForAutofill() : 0;
    originalAccessibility = ViewCompat.getAccessibilityDelegate(input);
    ViewCompat.setAccessibilityDelegate(input, accessibility);
    if (Build.VERSION.SDK_INT >= 26) {
      input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
    }
    protect();
    observer = input.getViewTreeObserver();
    observer.addOnPreDrawListener(reconcile);
  }

  private void protect() {
    InputFilter[] filters = input.getFilters();
    // A disabled Toolbar editor receives ordinary React Native controlled text updates.
    // Removing its KeyListener and edit accessibility actions leaves those updates intact.
    if (!keepDisabled && !Arrays.asList(filters).contains(blockEdits)) {
      InputFilter[] protectedFilters = Arrays.copyOf(filters, filters.length + 1);
      protectedFilters[filters.length] = blockEdits;
      input.setFilters(protectedFilters);
    }
    KeyListener keyListener = input.getKeyListener();
    if (keyListener != null) {
      // React Native can reapply the editor when its text-input options change. The filter
      // guards the Editable before that occurs and remains installed until release.
      originalKeyListener = keyListener;
      input.setKeyListener(null);
    }
    input.setFocusableInTouchMode(!keepDisabled);
    input.setFocusable(true);
    if (keepDisabled) {
      input.setClickable(false);
      input.setLongClickable(false);
    }
    input.setEnabled(true);
  }

  void setValue(String value) {
    if (TextUtils.equals(input.getText(), value)) {
      return;
    }
    // Use React Native's controlled update path so native change events reflect user edits
    // only. The manager checks the counter but does not advance it for a JS text update.
    WritableArray update = Arguments.createArray();
    update.pushInt(Integer.MAX_VALUE);
    update.pushString(value);
    update.pushInt(Math.min(Math.max(0, input.getSelectionStart()), value.length()));
    update.pushInt(Math.min(Math.max(0, input.getSelectionEnd()), value.length()));
    applyingValue = true;
    try {
      new ReactTextInputManager().receiveCommand(input, "setTextAndSelection", update);
    } finally {
      applyingValue = false;
    }
  }

  void focus() {
    input.requestFocusFromJS();
  }

  void release(String nextMode) {
    if (observer.isAlive()) {
      observer.removeOnPreDrawListener(reconcile);
    }
    // Disable the input before removing guards unless its owner explicitly made it editable.
    boolean editable = "editable".equals(nextMode);
    input.setEnabled(editable);
    if (!editable && input.hasFocus()) {
      input.clearFocus();
    }
    if (input.getKeyListener() == null && originalKeyListener != null) {
      input.setKeyListener(originalKeyListener);
    }
    ArrayList<InputFilter> filters = new ArrayList<>(Arrays.asList(input.getFilters()));
    if (filters.remove(blockEdits)) {
      input.setFilters(filters.toArray(new InputFilter[0]));
    }
    if (ViewCompat.getAccessibilityDelegate(input) == accessibility) {
      ViewCompat.setAccessibilityDelegate(input, originalAccessibility);
    }
    if (Build.VERSION.SDK_INT >= 26) {
      input.setImportantForAutofill(wasImportantForAutofill);
    }
    input.setFocusableInTouchMode(wasFocusableInTouchMode);
    input.setFocusable(wasFocusable);
    input.setClickable(wasClickable);
    input.setLongClickable(wasLongClickable);
  }
}
