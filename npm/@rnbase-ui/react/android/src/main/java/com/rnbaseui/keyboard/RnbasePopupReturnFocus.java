package com.rnbaseui.keyboard;

import android.util.SparseIntArray;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;

/** Honors a private modal's returnFocus=false during Android's default focus search on removal. */
final class RnbasePopupReturnFocus implements ViewTreeObserver.OnGlobalFocusChangeListener {
  private final ViewGroup host;
  private final SparseIntArray references = new SparseIntArray();
  private final Runnable reconcile = this::sync;
  private boolean listening;
  private View popup;
  private View reference;

  RnbasePopupReturnFocus(ViewGroup host) {
    this.host = host;
  }

  void update(ReadableArray entries) {
    references.clear();
    if (entries != null) {
      for (int i = 0; i < entries.size(); i++) {
        ReadableMap entry = entries.getMap(i);
        if (entry != null) references.put(entry.getInt("popupTag"), entry.getInt("referenceTag"));
      }
    }
    host.removeCallbacks(reconcile);
    // The cleared prop and the removed popup can arrive in either order in one mount.
    if (popup != null && references.indexOfKey(popup.getId()) < 0) host.post(reconcile);
    else sync();
  }

  void attach() {
    sync();
  }

  private void sync() {
    if (references.size() == 0) {
      detach();
      return;
    }
    if (!host.isAttachedToWindow()) return;
    if (!listening) {
      host.getViewTreeObserver().addOnGlobalFocusChangeListener(this);
      listening = true;
    }
    remember(host.findFocus());
  }

  private void remember(View focused) {
    popup = reference = null;
    for (View view = focused; view != null && view != host;) {
      int ref = references.get(view.getId(), View.NO_ID);
      if (ref != View.NO_ID) {
        popup = view;
        reference = host.findViewById(ref);
        return;
      }
      ViewParent parent = view.getParent();
      view = parent instanceof View ? (View) parent : null;
    }
  }

  @Override
  public void onGlobalFocusChanged(View oldFocus, View newFocus) {
    remember(newFocus);
  }

  View excludedDefaultTarget() {
    // removeView detaches the focused child before the Window searches for a default.
    return popup != null && !popup.isAttachedToWindow() ? reference : null;
  }

  void detach() {
    host.removeCallbacks(reconcile);
    if (listening && host.getViewTreeObserver().isAlive()) {
      host.getViewTreeObserver().removeOnGlobalFocusChangeListener(this);
    }
    listening = false;
    popup = reference = null;
  }
}
