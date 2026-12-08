// Debug host only: turns on React Native's View focus and key event flags.
#import <Foundation/Foundation.h>
#import <objc/runtime.h>
#include <memory>
#include <react/featureflags/ReactNativeFeatureFlags.h>
#include <react/featureflags/ReactNativeFeatureFlagsOverridesOSSStable.h>

namespace {
class FocusFlags : public facebook::react::ReactNativeFeatureFlagsOverridesOSSStable {
  bool enableImperativeFocus() override { return true; }
  bool enableKeyEvents() override { return true; }
};
}

@interface RnbaseHostFocusFlags : NSObject
@end

@implementation RnbaseHostFocusFlags
+ (void)load {
  Class factory = NSClassFromString(@"RCTReactNativeFactory");
  SEL selector = NSSelectorFromString(@"initWithDelegate:releaseLevel:");
  Method method = class_getInstanceMethod(factory, selector);
  IMP original = method_getImplementation(method);
  method_setImplementation(method, imp_implementationWithBlock(^id(id self, id delegate, NSInteger level) {
    id result = ((id (*)(id, SEL, id, NSInteger))original)(self, selector, delegate, level);
    facebook::react::ReactNativeFeatureFlags::dangerouslyForceOverride(std::make_unique<FocusFlags>());
    NSLog(@"RnbaseHostFocusFlags enabled");
    return result;
  }));
}
@end
