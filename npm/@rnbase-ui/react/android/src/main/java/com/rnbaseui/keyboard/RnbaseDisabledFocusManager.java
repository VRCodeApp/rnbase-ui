package com.rnbaseui.keyboard;

import android.view.View;
import android.view.ViewParent;
import com.facebook.react.R;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.UIManager;
import com.facebook.react.bridge.UIManagerListener;
import com.facebook.react.uimanager.IllegalViewOperationException;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.UIManagerHelper;
import com.facebook.react.uimanager.annotations.ReactProp;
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
      implements View.OnAttachStateChangeListener {
    private final Runnable settle = this::settleMount;
    private int targetTag;
    private ReactViewGroup target;
    private UIManager uiManager;
    private boolean enabledForFocus;
    private boolean suppressedClick;
    private boolean pendingFocus;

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
      uiManager = UIManagerHelper.getUIManagerForReactTag((ThemedReactContext) getContext(), getId());
      if (uiManager != null) {
        MountObserver.add(uiManager, this);
      }
      syncTarget();
    }

    @Override
    protected void onDetachedFromWindow() {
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
      restoreTarget();
    }

    private void settleMount() {
      ReactViewGroup view = syncTarget();
      boolean focus = pendingFocus;
      pendingFocus = false;
      if (focus && view != null && view.isShown()) {
        view.requestFocusFromTouch();
      }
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
          // Fabric retains clipped children whose Android parent is temporarily absent.
          target.addOnAttachStateChangeListener(this);
        }
      }
      if (target == null || !target.isAttachedToWindow() || target.getParent() != parent
          || !target.isFocusable() || !isAccessibilityDisabled(target)) {
        restoreTarget();
        return null;
      }

      // RN's delegate keeps the node disabled. Enable the Android View for
      // focus and suppress the View's stock click action.
      if (!target.isEnabled()) {
        target.setEnabled(true);
        enabledForFocus = true;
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
      restoreTarget();
      if (target != null) {
        target.removeOnAttachStateChangeListener(this);
        target = null;
      }
    }

    private void restoreTarget() {
      // A detached stock RCTView can be recycled with a different React tag.
      if (target != null && target.getId() == targetTag) {
        if (enabledForFocus && isAccessibilityDisabled(target)) {
          target.setEnabled(false);
        }
        if (suppressedClick && target.hasOnClickListeners()) {
          target.setClickable(true);
        }
      }
      enabledForFocus = false;
      suppressedClick = false;
    }

    private static boolean isAccessibilityDisabled(View view) {
      return Boolean.TRUE.equals(view.getTag(R.id.accessibility_state_disabled));
    }
  }
}
