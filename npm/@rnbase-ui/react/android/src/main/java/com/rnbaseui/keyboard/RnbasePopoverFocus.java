package com.rnbaseui.keyboard;

import android.os.Build;
import android.view.View;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import com.facebook.react.views.textinput.ReactEditText;

/** Preserves a Popover's input focus when Fabric hides its focused descendant. */
final class RnbasePopoverFocus implements ViewTreeObserver.OnGlobalFocusChangeListener {
  private final RnbaseHardwareKeyScope scope;
  private final Runnable recover = this::recover;
  private ViewTreeObserver observer;
  private int popupTag;
  private View previousFocus;
  private View hidden;
  private Runnable pendingInitial;
  private View automaticFocus;
  private View fallback;
  private int fallbackFocusable;
  private boolean fallbackTouchFocusable;

  RnbasePopoverFocus(RnbaseHardwareKeyScope scope) {
    this.scope = scope;
  }

  boolean isActive() {
    return popupTag != 0;
  }

  void setPopupTag(int tag) {
    if (tag == popupTag) return;
    detach();
    popupTag = tag;
    attach();
  }

  void attach() {
    if (popupTag == 0 || observer != null || !scope.isAttachedToWindow()) return;
    observer = scope.getViewTreeObserver();
    previousFocus = scope.getRootView().findFocus();
    observer.addOnGlobalFocusChangeListener(this);
  }

  void detach() {
    if (observer != null && observer.isAlive()) observer.removeOnGlobalFocusChangeListener(this);
    observer = null;
    previousFocus = null;
    cancelRecovery();
    releaseFallback();
  }

  void focusInitial(int popupId, int targetId) {
    cancelInitial();
    focusInitial(popupId, targetId, 3, false);
  }

  private void focusInitial(int popupId, int targetId, int remainingFrames, boolean retry) {
    pendingInitial = null;
    if (scope.isAttachedToWindow() && scope.hasWindowFocus()
        && requestInitial(popupId, targetId, retry)) return;
    if (remainingFrames > 0) {
      // Fabric can run a view command ahead of the mount items that attach these views, and
      // Android can give its default focus to another view meanwhile.
      pendingInitial = () -> focusInitial(popupId, targetId, remainingFrames - 1, true);
      scope.postOnAnimation(pendingInitial);
    }
  }

  /** Returns false while the popup or its target has not finished mounting. */
  private boolean requestInitial(int popupId, int targetId, boolean retry) {
    View popup = scope.findViewById(popupId);
    if (popup == null || popup == scope || !popup.isShown() || !popup.isEnabled()) return false;
    if (retry && popup.hasFocus()) return true;
    View target = popup.findViewById(targetId);
    if (target == popup) {
      focusPopup(popup);
      return true;
    }
    if (target == null || !owns(popup, target) || !target.isShown() || !target.isEnabled()) {
      return false;
    }
    return target instanceof ReactEditText || RnbaseDialogKeyboard.requestFocus(target, false);
  }

  void cancelInitial() {
    if (pendingInitial != null) scope.removeCallbacks(pendingInitial);
    pendingInitial = null;
  }

  void recoverHiddenPress(int popupId, int targetId) {
    recoverHiddenPress(popupId, targetId, 2);
  }

  private void recoverHiddenPress(int popupId, int targetId, int remainingFrames) {
    if (popupTag != popupId || !scope.isAttachedToWindow() || !scope.hasWindowFocus()
        || scope.getRootView().findFocus() != null) return;
    View popup = scope.findViewById(popupTag);
    if (popup == null || !popup.isShown() || !popup.isEnabled()) return;
    View target = popup.findViewById(targetId);
    if (target == null || !target.isAttachedToWindow() || !owns(popup, target)) return;
    if (!target.isShown()) {
      focusPopup(popup);
    } else if (remainingFrames > 0) {
      // Fabric can run a view command ahead of the commit that hides the pressed view.
      scope.postOnAnimation(
          () -> recoverHiddenPress(popupId, targetId, remainingFrames - 1));
    }
  }

  @Override
  public void onGlobalFocusChanged(View oldFocus, View newFocus) {
    // The window can clear a hidden view before the fallback reports its old focus.
    if (oldFocus == null) oldFocus = previousFocus;
    previousFocus = newFocus;
    if (fallback != null && oldFocus == fallback && newFocus != fallback) releaseFallback();
    if (hidden != null && newFocus != automaticFocus) cancelRecovery();
    View popup = scope.findViewById(popupTag);
    if (popup == null || !popup.isShown() || oldFocus == null || oldFocus == popup
        || !oldFocus.isAttachedToWindow() || oldFocus.isShown() || !owns(popup, oldFocus)) return;
    hidden = oldFocus;
    automaticFocus = newFocus;
    scope.removeCallbacks(recover);
    scope.postOnAnimation(recover);
  }

  private void recover() {
    View lost = hidden;
    View expectedFocus = automaticFocus;
    hidden = null;
    automaticFocus = null;
    View popup = scope.findViewById(popupTag);
    if (lost == null || popup == null || !popup.isShown() || !popup.isEnabled()
        || !scope.hasWindowFocus() || !lost.isAttachedToWindow() || lost.isShown()
        || !owns(popup, lost) || scope.getRootView().findFocus() != expectedFocus) return;
    focusPopup(popup);
  }

  private void cancelRecovery() {
    scope.removeCallbacks(recover);
    hidden = null;
    automaticFocus = null;
  }

  private void focusPopup(View popup) {
    if (fallback != popup) {
      releaseFallback();
      fallback = popup;
      fallbackFocusable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
          ? popup.getFocusable()
          : popup.isFocusable() ? View.FOCUSABLE : View.NOT_FOCUSABLE;
      fallbackTouchFocusable = popup.isFocusableInTouchMode();
      popup.setFocusableInTouchMode(true);
    }
    if (!RnbaseDialogKeyboard.requestFocus(popup, true)) releaseFallback();
  }

  private void releaseFallback() {
    View popup = fallback;
    if (popup == null) return;
    fallback = null;
    popup.setFocusableInTouchMode(fallbackTouchFocusable);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      popup.setFocusable(fallbackFocusable);
    } else {
      popup.setFocusable(fallbackFocusable == View.FOCUSABLE);
    }
  }

  private boolean owns(View popup, View descendant) {
    for (ViewParent parent = descendant.getParent(); parent instanceof View; parent = parent.getParent()) {
      if (parent == popup) return true;
      if (parent == scope) return false;
      if (parent instanceof RnbaseHardwareKeyScope) {
        RnbaseHardwareKeyScope boundary = (RnbaseHardwareKeyScope) parent;
        if (boundary.popoverFocus.isActive() || boundary.dialogKeyboard.isBoundary()) return false;
      }
    }
    return false;
  }
}
