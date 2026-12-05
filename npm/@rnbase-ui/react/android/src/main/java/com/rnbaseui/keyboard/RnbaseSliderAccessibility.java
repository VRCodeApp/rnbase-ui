package com.rnbaseui.keyboard;

import android.os.Bundle;
import android.text.TextUtils;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.RangeInfo;
import android.view.accessibility.AccessibilityNodeProvider;
import androidx.core.view.ViewCompat;
import com.facebook.react.R;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.uimanager.ReactAccessibilityDelegate;
import com.facebook.react.views.view.ReactViewGroup;

/** Adds fractional range metadata to a registered stock React Native Slider thumb on API 29+. */
final class RnbaseSliderAccessibility implements View.OnAttachStateChangeListener {
  private final View registration;
  private final ViewTreeObserver.OnGlobalLayoutListener connect = this::connect;
  private int tag;
  private View target;
  private Delegate delegate;
  private ViewTreeObserver observer;

  RnbaseSliderAccessibility(View registration) {
    this.registration = registration;
  }

  void update(int tag) {
    if (this.tag != tag) {
      disconnect();
      this.tag = tag;
    }
    if (target == null && tag > 0 && registration.isAttachedToWindow()) {
      if (observer == null) {
        observer = registration.getViewTreeObserver();
        observer.addOnGlobalLayoutListener(connect);
      }
      connect();
    }
  }

  private void connect() {
    View view = registration.getRootView().findViewById(tag);
    if (view == null || !view.isAttachedToWindow()) return;
    stopObserving();
    // The stock delegate owns the labels, role and actions. Keep app-provided
    // native delegates and non-stock thumb hosts in charge of their own nodes.
    if (view.getClass() != ReactViewGroup.class) return;
    var compatDelegate = ViewCompat.getAccessibilityDelegate(view);
    if (compatDelegate == null || compatDelegate.getClass() != ReactAccessibilityDelegate.class) {
      return;
    }
    target = view;
    delegate = new Delegate(view.getAccessibilityDelegate());
    view.setAccessibilityDelegate(delegate);
    view.addOnAttachStateChangeListener(this);
  }

  private void stopObserving() {
    if (observer != null && observer.isAlive()) observer.removeOnGlobalLayoutListener(connect);
    observer = null;
  }

  private void disconnect() {
    stopObserving();
    if (target != null) {
      if (target.getAccessibilityDelegate() == delegate) {
        target.setAccessibilityDelegate(delegate.original);
      }
      target.removeOnAttachStateChangeListener(this);
      target = null;
      delegate = null;
    }
  }

  @Override public void onViewAttachedToWindow(View view) {}

  @Override public void onViewDetachedFromWindow(View view) {
    disconnect();
    registration.post(() -> update(tag));
  }

  private static double read(ReadableMap value, String key) {
    return value.hasKey(key) && value.getType(key) == ReadableType.Number
        ? value.getDouble(key) : Double.NaN;
  }

  private static void setFractionalRange(View host, AccessibilityNodeInfo info) {
    if (!TextUtils.equals("android.widget.SeekBar", info.getClassName())) return;
    var stockRange = info.getRangeInfo();
    if (stockRange != null && stockRange.getType() != RangeInfo.RANGE_TYPE_INT) return;
    if (!(host.getTag(R.id.accessibility_value) instanceof ReadableMap value)) return;
    double min = read(value, "min");
    double max = read(value, "max");
    double now = read(value, "now");
    if (!(min < max && min <= now && now <= max)
        || !Float.isFinite((float) min) || !Float.isFinite((float) max)
        || (float) min >= (float) max) return;
    if (min == Math.rint(min) && max == Math.rint(max) && now == Math.rint(now)) return;
    // RN currently builds its range with asInt(). Read the same committed
    // values as doubles and let Android store them at RangeInfo's float precision.
    info.setRangeInfo(RangeInfo.obtain(RangeInfo.RANGE_TYPE_FLOAT,
        (float) min, (float) max, (float) now));
  }

  private static final class Delegate extends View.AccessibilityDelegate {
    private final View.AccessibilityDelegate original;

    Delegate(View.AccessibilityDelegate original) {
      this.original = original;
    }

    @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfo info) {
      original.onInitializeAccessibilityNodeInfo(host, info);
      setFractionalRange(host, info);
    }

    @Override public AccessibilityNodeProvider getAccessibilityNodeProvider(View host) {
      return original.getAccessibilityNodeProvider(host);
    }

    @Override public boolean performAccessibilityAction(View host, int action, Bundle args) {
      return original.performAccessibilityAction(host, action, args);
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
}
