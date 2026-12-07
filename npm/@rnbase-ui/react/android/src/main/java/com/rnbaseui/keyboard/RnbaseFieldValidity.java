package com.rnbaseui.keyboard;

import android.view.View;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import androidx.annotation.RequiresApi;

/** Adds Field invalidity to the original control’s accessibility node. */
@RequiresApi(29)
final class RnbaseFieldValidity extends RnbaseAccessibilityDelegate {
  private final View target;
  private final View.AccessibilityDelegate previous;
  private boolean active = true;

  RnbaseFieldValidity(View target) {
    this(target, target.getAccessibilityDelegate());
  }

  private RnbaseFieldValidity(View target, View.AccessibilityDelegate previous) {
    super(previous == null ? new View.AccessibilityDelegate() : previous);
    this.target = target;
    this.previous = previous;
    target.setAccessibilityDelegate(this);
    target.sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED);
  }

  @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
    super.onInitializeAccessibilityNodeInfo(host, info);
    if (active) info.setContentInvalid(true);
  }

  boolean isInstalled() {
    return target.getAccessibilityDelegate() == this;
  }

  void release() {
    active = false;
    if (isInstalled()) target.setAccessibilityDelegate(previous);
    target.sendAccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED);
  }
}
