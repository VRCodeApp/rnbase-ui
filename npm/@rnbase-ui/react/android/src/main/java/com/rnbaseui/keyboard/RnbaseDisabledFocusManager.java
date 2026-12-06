package com.rnbaseui.keyboard;

import android.view.View;
import android.view.ViewParent;
import android.view.ViewTreeObserver;
import com.facebook.react.R;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.bridge.UIManagerListener;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.uimanager.events.Event;
import com.facebook.react.uimanager.events.EventDispatcher;
import com.facebook.react.uimanager.events.EventDispatcherListener;
import com.facebook.react.uimanager.events.TouchEvent;
import com.facebook.react.uimanager.events.TouchEventType;
import com.facebook.react.views.view.ReactViewGroup;
import com.facebook.react.views.view.ReactViewManager;
import java.util.IdentityHashMap;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

public final class RnbaseDisabledFocusManager extends ReactViewManager {
  @Override
  public String getName() {
    return "RnbaseDisabledFocusRegistration";
  }

  @Override
  public ReactViewGroup createViewInstance(ThemedReactContext context) {
    return new Registration(context);
  }

  @ReactProp(name = "targetTag")
  public void setTargetTag(ReactViewGroup view, int tag) {
    ((Registration) view).setTargetTag(tag);
  }

  @ReactProp(name = "targetDisabled")
  public void setTargetDisabled(ReactViewGroup view, Boolean disabled) {
    ((Registration) view).setTargetDisabled(disabled);
  }

  @ReactProp(name = "targetHoverable")
  public void setTargetHoverable(ReactViewGroup view, boolean hoverable) {
    ((Registration) view).setTargetHoverable(hoverable);
  }

  @ReactProp(name = "mouseFocusTimestamp", defaultDouble = -1)
  public void setMouseFocusTimestamp(ReactViewGroup view, double timestamp) {
    ((Registration) view).recoverMouseFocus(timestamp);
  }

  @Override
  public void receiveCommand(ReactViewGroup view, String command, ReadableArray args) {
    if ("focusTarget".equals(command)) {
      ((Registration) view).queueFocus();
    } else {
      super.receiveCommand(view, command, args);
    }
  }

  // Fabric invokes didDispatchMountItems even on an empty frame. Keep a single
  // observer per UIManager so an idle frame does not visit each registration.
  private static final class MountObserver implements UIManagerListener {
    private static final Map<UIManager, MountObserver> observers = new IdentityHashMap<>();
    private final CopyOnWriteArrayList<Registration> registrations = new CopyOnWriteArrayList<>();

    static void add(UIManager manager, Registration registration) {
      MountObserver observer = observers.get(manager);
      if (observer == null) {
        observer = new MountObserver();
        observers.put(manager, observer);
        manager.addUIManagerEventListener(observer);
      }
      observer.registrations.add(registration);
    }

    static void remove(UIManager manager, Registration registration) {
      MountObserver observer = observers.get(manager);
      if (observer != null) {
        observer.registrations.remove(registration);
        if (observer.registrations.isEmpty()) {
          observers.remove(manager);
          manager.removeUIManagerEventListener(observer);
        }
      }
    }

    @Override
    public void didMountItems(UIManager manager) {
      for (Registration registration : registrations) {
        registration.settleMount();
      }
    }

    @Override public void willDispatchViewUpdates(UIManager manager) {}
    @Override public void willMountItems(UIManager manager) {}
    @Override public void didDispatchMountItems(UIManager manager) {}
    @Override public void didScheduleMountItems(UIManager manager) {}
  }

  private static final class Registration extends ReactViewGroup
      implements View.OnAttachStateChangeListener, ViewTreeObserver.OnGlobalFocusChangeListener,
          EventDispatcherListener {
    private final Runnable settle = this::settleMount;
    private int targetTag;
    private ReactViewGroup target;
    private UIManager uiManager;
    private boolean enabledForInteraction;
    private boolean suppressedClick;
    private boolean suppressedFocus;
    private boolean targetHoverable;
    private boolean pendingFocus;
    private boolean retainFocusOnDisable;
    private boolean focusableWhenDisabled;
    private boolean targetHadFocus;
    private final Runnable stopListening = this::stopObservingInput;
    private EventDispatcher inputDispatcher;
    private long focusLossInputTime = -1;
    private boolean restoringDisabledFocus;
    private View fallbackFocus;

    void setTargetHoverable(boolean hoverable) {
      if (targetHoverable != hoverable) {
        targetHoverable = hoverable;
        if (!hoverable) restoreFocusability();
        syncTarget();
      }
    }

    void setTargetDisabled(Boolean disabled) {
      focusableWhenDisabled = Boolean.TRUE.equals(disabled);
      boolean retain = disabled != null;
      if (retain && isAttachedToWindow() && uiManager == null) {
        removeCallbacks(settle);
        post(settle);
      }
      if (retainFocusOnDisable == retain) return;
      retainFocusOnDisable = retain;
      targetHadFocus = retain && target != null && target.isFocused();
      clearInput();
      if (isAttachedToWindow()) {
        if (retain) getViewTreeObserver().addOnGlobalFocusChangeListener(this);
        else getViewTreeObserver().removeOnGlobalFocusChangeListener(this);
      }
      restoringDisabledFocus = false;
      fallbackFocus = null;
    }

    @Override
    public void onGlobalFocusChanged(View previous, View next) {
      // ReactViewManager disables the stock View before setting its accessibility tag.
      // Android can clear the old focus before reporting the automatic move to a neighbor.
      boolean lostTarget = target != null && (previous == target || (previous == null && targetHadFocus));
      targetHadFocus = target != null && next == target;
      clearInput();
      if (lostTarget && next == null && target.isInTouchMode()) {
        // The window switches input mode before RN dispatches this contact. Listen for this
        // dispatch only, so an unrelated later click cannot reclaim the old keyboard focus.
        inputDispatcher = UIManagerHelper.getEventDispatcherForReactTag(
            (ThemedReactContext) getContext(), targetTag);
        if (inputDispatcher != null) {
          inputDispatcher.addListener(this);
          post(stopListening);
        }
      }
      if (lostTarget && enabledForInteraction && retainsOnlyCurrentFocus()) {
        restoreTarget();
      } else if (lostTarget && !enabledForInteraction && !target.isEnabled()) {
        restoringDisabledFocus = true;
        fallbackFocus = next;
        if (uiManager == null) post(settle);
      } else if (restoringDisabledFocus) {
        restoringDisabledFocus = false;
        fallbackFocus = null;
      }
    }

    @Override public void onEventDispatch(Event<?> event) {
      if (!(event instanceof TouchEvent touch) || touch.getTouchEventType() != TouchEventType.START) return;
      focusLossInputTime = touch.getTimestampMs();
      stopObservingInput();
    }

    private void stopObservingInput() {
      if (inputDispatcher == null) return;
      inputDispatcher.removeListener(this);
      inputDispatcher = null;
      removeCallbacks(stopListening);
    }

    private void clearInput() {
      stopObservingInput();
      focusLossInputTime = -1;
    }

    void recoverMouseFocus(double timestamp) {
      if (focusLossInputTime < 0 || focusLossInputTime != timestamp) return;
      clearInput();
      if (retainFocusOnDisable && isAttachedToWindow() && hasWindowFocus()
          && target != null && target.isAttachedToWindow() && target.isShown()
          && getRootView().findFocus() == null) {
        RnbaseHardwareKeyScope.requestMouseFocus(target);
      }
    }

    Registration(ThemedReactContext context) {
      super(context);
    }

    void setTargetTag(int tag) {
      if (tag != targetTag) {
        pendingFocus = false;
        releaseTarget();
        targetTag = tag;
        syncTarget();
      }
    }

    @Override
    protected void onAttachedToWindow() {
      super.onAttachedToWindow();
      if (retainFocusOnDisable) getViewTreeObserver().addOnGlobalFocusChangeListener(this);
      uiManager = UIManagerHelper.getUIManagerForReactTag((ThemedReactContext) getContext(), getId());
      if (uiManager != null) {
        MountObserver.add(uiManager, this);
      }
      syncTarget();
    }

    @Override
    protected void onDetachedFromWindow() {
      if (retainFocusOnDisable) getViewTreeObserver().removeOnGlobalFocusChangeListener(this);
      if (uiManager != null) {
        MountObserver.remove(uiManager, this);
        uiManager = null;
      }
      removeCallbacks(settle);
      pendingFocus = false;
      releaseTarget();
      super.onDetachedFromWindow();
    }

    void queueFocus() {
      if (!isAttachedToWindow() || targetTag <= 0) {
        return;
      }
      // Fabric executes commands before prop mutations in a mount batch. Check
      // eligibility after that batch rather than focusing a previous commit's host.
      pendingFocus = true;
      if (uiManager == null) {
        removeCallbacks(settle);
        post(settle);
      }
    }

    @Override
    public void onViewAttachedToWindow(View view) {
      syncTarget();
    }

    @Override
    public void onViewDetachedFromWindow(View view) {
      targetHadFocus = false;
      clearInput();
      restoringDisabledFocus = false;
      fallbackFocus = null;
      restoreTarget();
    }

    private void settleMount() {
      ReactViewGroup view = syncTarget();
      boolean focus = pendingFocus || (restoringDisabledFocus && hasWindowFocus()
          && getRootView().findFocus() == fallbackFocus);
      restoringDisabledFocus = false;
      fallbackFocus = null;
      pendingFocus = false;
      if (focus && view != null && view.isShown()) {
        view.requestFocusFromTouch();
      }
    }

    private boolean retainsOnlyCurrentFocus() {
      return retainFocusOnDisable && !focusableWhenDisabled && !targetHoverable;
    }

    private ReactViewGroup syncTarget() {
      if (!isAttachedToWindow() || targetTag <= 0 || !(getParent() instanceof View)) {
        return null;
      }
      ViewParent parent = getParent();
      if (target != null && (target.getId() != targetTag
          || (target.isAttachedToWindow() && target.getParent() != parent))) {
        releaseTarget();
      }
      if (target == null) {
        View view = findTarget((View) parent);
        if (view instanceof ReactViewGroup && view.getId() == targetTag
            && (!view.isAttachedToWindow() || view.getParent() == parent)) {
          target = (ReactViewGroup) view;
          targetHadFocus = target.isFocused();
          // Fabric retains clipped children whose Android parent is temporarily absent.
          target.addOnAttachStateChangeListener(this);
        }
      }
      if (target == null || !target.isAttachedToWindow() || target.getParent() != parent
          || (retainsOnlyCurrentFocus() && !target.isFocused() && !restoringDisabledFocus)
          || !(target.isFocusable() || targetHoverable) || !isAccessibilityDisabled(target)) {
        restoreTarget();
        return null;
      }

      // React Native may make an accessible View focusable even with focusable=false.
      if (targetHoverable && target.isFocusable()) {
        target.setFocusable(false);
        suppressedFocus = true;
      }
      // RN's delegate keeps the node disabled. Enable native hit testing or
      // focus and suppress the stock click action on the registered View.
      if (!target.isEnabled()) {
        target.setEnabled(true);
        enabledForInteraction = true;
      }
      if (target.isClickable()) {
        target.setClickable(false);
        suppressedClick = true;
      }
      return target;
    }

    private View findTarget(View parent) {
      View view = parent.findViewById(targetTag);
      if (view == null && uiManager != null) {
        try {
          return uiManager.resolveView(targetTag);
        } catch (IllegalViewOperationException ignored) {
          // A removed tag may still be referred to during a mounting transaction.
        }
      }
      return view;
    }

    private void releaseTarget() {
      targetHadFocus = false;
      clearInput();
      restoringDisabledFocus = false;
      fallbackFocus = null;
      restoreTarget();
      if (target != null) {
        target.removeOnAttachStateChangeListener(this);
        target = null;
      }
    }

    private void restoreTarget() {
      // A detached stock RCTView can be recycled with a different React tag.
      if (target != null && target.getId() == targetTag) {
        if (enabledForInteraction && isAccessibilityDisabled(target)) {
          target.setEnabled(false);
        }
        if (suppressedClick && target.hasOnClickListeners()) {
          target.setClickable(true);
        }
      }
      restoreFocusability();
      enabledForInteraction = false;
      suppressedClick = false;
    }

    private void restoreFocusability() {
      if (suppressedFocus && target != null && target.getId() == targetTag && !target.isFocusable()) {
        target.setFocusable(true);
      }
      suppressedFocus = false;
    }

    private static boolean isAccessibilityDisabled(View view) {
      return Boolean.TRUE.equals(view.getTag(R.id.accessibility_state_disabled));
    }
  }
}
