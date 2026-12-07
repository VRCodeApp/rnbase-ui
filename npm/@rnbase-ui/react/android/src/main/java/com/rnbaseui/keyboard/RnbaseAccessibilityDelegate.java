package com.rnbaseui.keyboard;

import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeProvider;

/** Preserves the host delegate when a linked component supplies additional node semantics. */
class RnbaseAccessibilityDelegate extends View.AccessibilityDelegate {
  final View.AccessibilityDelegate original;

  RnbaseAccessibilityDelegate(View.AccessibilityDelegate original) {
    this.original = original;
  }

  @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
    original.onInitializeAccessibilityNodeInfo(host, info);
  }

  @Override public boolean performAccessibilityAction(View host, int action, Bundle args) {
    return original.performAccessibilityAction(host, action, args);
  }

  @Override public AccessibilityNodeProvider getAccessibilityNodeProvider(View host) {
    return original.getAccessibilityNodeProvider(host);
  }

  @Override public void addExtraDataToAccessibilityNodeInfo(
      View host, AccessibilityNodeInfo info, String key, Bundle args) {
    original.addExtraDataToAccessibilityNodeInfo(host, info, key, args);
  }

  @Override public void sendAccessibilityEvent(View host, int type) {
    original.sendAccessibilityEvent(host, type);
  }

  @Override public void sendAccessibilityEventUnchecked(View host, AccessibilityEvent event) {
    original.sendAccessibilityEventUnchecked(host, event);
  }

  @Override public boolean dispatchPopulateAccessibilityEvent(View host, AccessibilityEvent event) {
    return original.dispatchPopulateAccessibilityEvent(host, event);
  }

  @Override public void onPopulateAccessibilityEvent(View host, AccessibilityEvent event) {
    original.onPopulateAccessibilityEvent(host, event);
  }

  @Override public void onInitializeAccessibilityEvent(View host, AccessibilityEvent event) {
    original.onInitializeAccessibilityEvent(host, event);
  }

  @Override public boolean onRequestSendAccessibilityEvent(
      ViewGroup host, View child, AccessibilityEvent event) {
    return original.onRequestSendAccessibilityEvent(host, child, event);
  }
}
