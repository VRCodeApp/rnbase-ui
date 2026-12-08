package com.rnbaseui.keyboard;

import android.os.Build;
import android.view.FocusFinder;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.views.textinput.ReactEditText;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.BiPredicate;
import java.util.function.Predicate;

/** Bounded Tab traversal for a Dialog trap-focus portal in the current Android window. */
final class RnbaseDialogKeyboard {
  private final ViewGroup scope;
  private final Predicate<View> isDialogBoundary;
  private final BiPredicate<View, View> isTriggerPopup;
  private final Predicate<View> isChildPopup;
  private final Map<Integer, Long> pressed = new HashMap<>();
  private final Set<Integer> modalRoots = new HashSet<>();
  private String mode;
  private int toolbarTriggerTag;
  private boolean toolbarOwnsFallback;
  private View popupFallback;
  private boolean privateFallback;
  private int fallbackFocusMode;
  private boolean fallbackFocusableInTouchMode;
  private Runnable pendingFocus;
  private final View.OnAttachStateChangeListener popupAttachment =
      new View.OnAttachStateChangeListener() {
        @Override public void onViewAttachedToWindow(View view) {}
        @Override public void onViewDetachedFromWindow(View view) { restorePopup(); }
      };

  RnbaseDialogKeyboard(ViewGroup scope, Predicate<View> isDialogBoundary,
      BiPredicate<View, View> isTriggerPopup, Predicate<View> isChildPopup) {
    this.scope = scope;
    this.isDialogBoundary = isDialogBoundary;
    this.isTriggerPopup = isTriggerPopup;
    this.isChildPopup = isChildPopup;
  }

  boolean containsView(View view) {
    return isInScope(view);
  }

  boolean isBoundary() {
    return mode != null;
  }

  void setMode(String mode) {
    if (Objects.equals(this.mode, mode)) return;
    this.mode = mode;
    reset();
  }

  void reset() {
    pressed.clear();
    cancelPendingFocus();
    restorePopup();
  }

  private void cancelPendingFocus() {
    if (pendingFocus != null) {
      scope.removeCallbacks(pendingFocus);
      pendingFocus = null;
    }
  }

  void setToolbarTrigger(int tag) {
    if (toolbarTriggerTag == tag) return;
    toolbarTriggerTag = tag;
    if (toolbarOwnsFallback) {
      cancelPendingFocus();
      restorePopup();
    }
  }

  int toolbarTrigger() {
    return toolbarTriggerTag;
  }

  void focusToolbarPopup(int tag) {
    View trigger = scope.getRootView().findViewById(toolbarTriggerTag);
    if (RnbaseToolbarFocusManager.toolbarAncestor(trigger) == null) return;
    View focused = scope.getRootView().findFocus();
    if (focused != null && focused != trigger && focused.getId() != tag) return;
    cancelPendingFocus();
    toolbarOwnsFallback = true;
    focusInitial(tag, true, focused, 3, true);
  }

  void focusInitial(int tag, boolean fallback) {
    if (!acceptsInitialFocus(fallback)) return;
    cancelPendingFocus();
    if (!scope.isAttachedToWindow()) {
      pendingFocus = () -> focusInitial(tag, fallback);
      scope.postOnAnimation(pendingFocus);
      return;
    }
    focusInitial(tag, fallback, scope.getRootView().findFocus(), 3, false);
  }

  private void focusInitial(int tag, boolean fallback, View previous, int frames, boolean fromToolbar) {
    pendingFocus = null;
    if ((!fromToolbar && !acceptsInitialFocus(fallback)) || !scope.isAttachedToWindow()
        || scope.getRootView().findFocus() != previous) return;
    View target = scope.findViewById(tag);
    if (target != null && isInScope(target) && target.isShown()
        && target.isEnabled() && !(target instanceof ReactEditText)) {
      if (fallback && popupFallback != target) {
        makePopupFocusable(target);
        toolbarOwnsFallback = fromToolbar;
      }
      if (requestFocus(target, fallback)) return;
    }
    if (frames > 0) {
      pendingFocus = () -> focusInitial(tag, fallback, previous, frames - 1, fromToolbar);
      scope.postOnAnimation(pendingFocus);
    }
  }

  void focusEmptyPrivateModal(View target) {
    if (!modalRoots.contains(target.getId()) || !(target instanceof ViewGroup group)
        || group.getChildCount() != 0) return;
    makePopupFocusable(target);
    privateFallback = true;
    if (!requestFocus(target, true)) restorePopup();
  }

  private void makePopupFocusable(View target) {
    restorePopup();
    popupFallback = target;
    fallbackFocusMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
        ? target.getFocusable() : (target.isFocusable() ? View.FOCUSABLE : View.NOT_FOCUSABLE);
    fallbackFocusableInTouchMode = target.isFocusableInTouchMode();
    target.setFocusableInTouchMode(true);
    target.addOnAttachStateChangeListener(popupAttachment);
  }

  private boolean acceptsInitialFocus(boolean fallback) {
    return "trap".equals(mode) || ("modal".equals(mode) && fallback);
  }

  private void restorePopup() {
    toolbarOwnsFallback = false;
    View target = popupFallback;
    if (target == null) return;
    // ReactViewManager installs a click listener when the caller makes a View tabbable.
    // Preserve that new setting if it arrived during the temporary modal focus visit.
    int focusMode = privateFallback && target.hasOnClickListeners() ? View.FOCUSABLE : fallbackFocusMode;
    privateFallback = false;
    popupFallback = null;
    target.removeOnAttachStateChangeListener(popupAttachment);
    target.setFocusableInTouchMode(fallbackFocusableInTouchMode);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) target.setFocusable(focusMode);
    else target.setFocusable(focusMode == View.FOCUSABLE);
  }

  boolean consumeContinuation(KeyEvent event) {
    int device = event.getDeviceId();
    if (event.getKeyCode() != KeyEvent.KEYCODE_TAB
        || !Long.valueOf(event.getDownTime()).equals(pressed.get(device))) return false;
    if (event.getAction() == KeyEvent.ACTION_UP) pressed.remove(device);
    return event.getAction() == KeyEvent.ACTION_UP || event.getAction() == KeyEvent.ACTION_DOWN;
  }

  void setModalRoots(ReadableArray tags) {
    modalRoots.clear();
    if (tags != null) {
      for (int i = 0; i < tags.size(); i++) modalRoots.add(tags.getInt(i));
    }
    if (privateFallback && !modalRoots.contains(popupFallback.getId())) restorePopup();
  }

  // A private manager can own an inline popup in an otherwise ordinary Window.
  // Use the mounted popup as the FocusFinder root so inline layout needs no extra View.
  private ViewGroup tabRoot(View focused) {
    if (!modalRoots.isEmpty()) {
      for (View view = focused; view != null && view != scope;) {
        if (modalRoots.contains(view.getId()) && view instanceof ViewGroup) return (ViewGroup) view;
        if (isDialogBoundary.test(view)) return null;
        ViewParent parent = view.getParent();
        view = parent instanceof View ? (View) parent : null;
      }
    }
    return mode == null ? null : scope;
  }

  boolean handleTab(KeyEvent event) {
    if ((mode == null && modalRoots.isEmpty()) || event.getKeyCode() != KeyEvent.KEYCODE_TAB
        || event.getAction() != KeyEvent.ACTION_DOWN || event.isCanceled()
        || !(event.hasNoModifiers() || event.hasModifiers(KeyEvent.META_SHIFT_ON))) return false;
    View focused = scope.findFocus();
    if (focused == null || !focused.hasWindowFocus()) return false;
    ViewGroup root = tabRoot(focused);
    if (root == null || focused == scope || (focused != root && !isInScope(focused, root))) return false;

    int direction = event.isShiftPressed() ? View.FOCUS_BACKWARD : View.FOCUS_FORWARD;
    // A modal Dialog can share its Android window with an underlay or enclosing Menu
    // (under PortalHost, keepMounted, or a nested modal). Delegate only when stock
    // traversal stays inside this Dialog or enters a sibling popup whose trigger is
    // inside this Dialog (except Shift+Tab wrapping from a trigger into its own popup).
    if (root == scope && !"trap".equals(mode) && focused != popupFallback) {
      View candidate = focused.focusSearch(direction);
      if (candidate != null && candidate != popupFallback
          && (isInScope(candidate)
              || (isChildPopup.test(candidate)
                  && !(direction == View.FOCUS_BACKWARD && isTriggerPopup.test(focused, candidate))))) {
        return false;
      }
    }

    pressed.put(event.getDeviceId(), event.getDownTime());
    Set<View> visited = new HashSet<>();
    visited.add(focused);
    FocusFinder finder = FocusFinder.getInstance();
    for (View next = finder.findNextFocus(root, focused, direction);
        next != null && visited.add(next);
        next = finder.findNextFocus(root, next, direction)) {
      if (next == root || !isInScope(next, root)) {
        if (root == scope) break;
        continue;
      }
      if (next != popupFallback && next.isShown() && next.isEnabled()
          && !RnbaseHardwareKeyScope.skipsKeyboardTab(next) && requestFocus(next, false)) {
        break;
      }
    }
    // FocusFinder wraps inside the scope. With no other eligible stop, keep the current owner.
    return true;
  }

  private boolean isInScope(View view) {
    return isInScope(view, scope);
  }

  private boolean isInScope(View view, ViewGroup root) {
    if (view == null || view == root) return false;
    for (ViewParent parent = view.getParent(); parent instanceof View; parent = parent.getParent()) {
      if (parent == root) return true;
      if (isDialogBoundary.test((View) parent) || modalRoots.contains(((View) parent).getId())) return false;
    }
    return false;
  }

  static boolean requestFocus(View target, boolean fallback) {
    if (!target.isFocusable()) return false;
    if (target instanceof ReactEditText) {
      ((ReactEditText) target).requestFocusFromJS();
    } else if (target instanceof ViewGroup) {
      ViewGroup group = (ViewGroup) target;
      int descendants = group.getDescendantFocusability();
      group.setDescendantFocusability(ViewGroup.FOCUS_BEFORE_DESCENDANTS);
      if (fallback) group.requestFocus();
      else group.requestFocusFromTouch();
      group.setDescendantFocusability(descendants);
    } else if (fallback) {
      target.requestFocus();
    } else {
      target.requestFocusFromTouch();
    }
    return target.isFocused();
  }
}
