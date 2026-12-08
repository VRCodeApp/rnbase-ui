package com.rnbaseui.keyboard;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;
import java.util.Arrays;
import java.util.List;

public final class RnbaseHardwareKeyboardPackage implements ReactPackage {
  @Override
  public List<NativeModule> createNativeModules(ReactApplicationContext context) {
    return Arrays.asList(
        new RnbaseMouseModifiers(context), new RnbaseDrawerTextSelection(context),
        new RnbaseScrollHold(context));
  }

  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext context) {
    return Arrays.asList(
        new RnbaseHardwareKeyScopeManager(), new RnbaseDisabledFocusManager(),
        new RnbaseNumberFieldWheelManager(), new RnbaseNumberFieldAutofillManager(),
        new RnbaseRadioGroupManager(), new RnbaseSliderControlManager(),
        new RnbaseScrollAreaWheelManager(), new RnbaseSelectAutofillManager(),
        new RnbaseToolbarFocusManager());
  }
}
