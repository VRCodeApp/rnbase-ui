#import <React/RCTBridgeModule.h>

#if __has_include(<cxxreact/ReactNativeVersion.h>)
#include <cxxreact/ReactNativeVersion.h>
#endif

#if !TARGET_OS_TV && !defined(RCT_REMOVE_LEGACY_MODULE_INTEROP) && defined(REACT_NATIVE_VERSION_MAJOR) && \
    REACT_NATIVE_VERSION_MAJOR == 0 && REACT_NATIVE_VERSION_MINOR == 88 && REACT_NATIVE_VERSION_PATCH == 1
#import <React/RCTViewComponentView.h>
#import <ReactCommon/RCTInteropTurboModule.h>
#import <ReactCommon/RCTTurboModule.h>

using namespace facebook::react;

// React Native 0.88.1 sends no View key events on iOS. A View focused through enableImperativeFocus
// is UIKit's first responder, so hardware presses reach it. This turns them into the keyDown and
// keyUp events an Android View sends. Text editors are first responders of their own and keep their
// stock handling.

namespace {
BOOL enabled;

// Main thread only. Presses whose keyDown reached a View and still owe a keyUp.
NSMutableSet<NSNumber *> *pressedKeys()
{
  static NSMutableSet<NSNumber *> *keys;
  if (!keys) keys = [NSMutableSet new];
  return keys;
}

NSString *namedKey(UIKeyboardHIDUsage usage)
{
  switch (usage) {
    case UIKeyboardHIDUsageKeyboardUpArrow: return @"ArrowUp";
    case UIKeyboardHIDUsageKeyboardDownArrow: return @"ArrowDown";
    case UIKeyboardHIDUsageKeyboardLeftArrow: return @"ArrowLeft";
    case UIKeyboardHIDUsageKeyboardRightArrow: return @"ArrowRight";
    case UIKeyboardHIDUsageKeyboardHome: return @"Home";
    case UIKeyboardHIDUsageKeyboardEnd: return @"End";
    case UIKeyboardHIDUsageKeyboardPageUp: return @"PageUp";
    case UIKeyboardHIDUsageKeyboardPageDown: return @"PageDown";
    case UIKeyboardHIDUsageKeyboardReturnOrEnter:
    case UIKeyboardHIDUsageKeypadEnter: return @"Enter";
    case UIKeyboardHIDUsageKeyboardEscape: return @"Escape";
    case UIKeyboardHIDUsageKeyboardTab: return @"Tab";
    case UIKeyboardHIDUsageKeyboardDeleteOrBackspace: return @"Backspace";
    case UIKeyboardHIDUsageKeyboardDeleteForward: return @"Delete";
    default: return nil;
  }
}

NSString *physicalCode(UIKeyboardHIDUsage usage, NSString *named)
{
  if (usage >= UIKeyboardHIDUsageKeyboardA && usage <= UIKeyboardHIDUsageKeyboardZ) {
    return [NSString stringWithFormat:@"Key%c", (char)('A' + (usage - UIKeyboardHIDUsageKeyboardA))];
  }
  if (usage >= UIKeyboardHIDUsageKeyboard1 && usage <= UIKeyboardHIDUsageKeyboard0) {
    return [NSString stringWithFormat:@"Digit%ld", (long)((usage - UIKeyboardHIDUsageKeyboard1 + 1) % 10)];
  }
  if (usage == UIKeyboardHIDUsageKeyboardSpacebar) return @"Space";
  if (usage == UIKeyboardHIDUsageKeypadEnter) return @"NumpadEnter";
  return named ?: @"";
}

// Returns NO for a press with no key of its own, such as a lone modifier.
BOOL send(RCTViewComponentView *view, UIKey *key, const char *type)
{
  NSString *named = namedKey(key.keyCode);
  NSString *value = named ?: key.characters;
  if (value.length == 0 || (!named && [value hasPrefix:@"UIKeyInput"])) return NO;
  const auto emitter = [view touchEventEmitterAtPoint:CGPointZero];
  if (!emitter) return NO;
  const UIKeyModifierFlags flags = key.modifierFlags;
  emitter->dispatchEvent(type, folly::dynamic::object
      ("target", (int)view.tag)("key", value.UTF8String)
      ("code", physicalCode(key.keyCode, named).UTF8String)
      ("altKey", (flags & UIKeyModifierAlternate) != 0)("ctrlKey", (flags & UIKeyModifierControl) != 0)
      ("metaKey", (flags & UIKeyModifierCommand) != 0)("shiftKey", (flags & UIKeyModifierShift) != 0)
      ("repeat", false)("isComposing", false), RawEvent::Category::Discrete);
  return YES;
}

RCTViewComponentView *focusedView(UIView *root)
{
  if (root.isFirstResponder) {
    return [root isKindOfClass:RCTViewComponentView.class] ? (RCTViewComponentView *)root : nil;
  }
  for (UIView *child in root.subviews) {
    if (RCTViewComponentView *found = focusedView(child)) return found;
  }
  return nil;
}
} // namespace

// RCTViewComponentView leaves these UIResponder methods to UIKit. Every path still calls super, so
// system key behavior and responders above React Native see each press as before.
@implementation RCTViewComponentView (RnbaseViewKeys)

- (void)pressesBegan:(NSSet<UIPress *> *)presses withEvent:(UIPressesEvent *)event
{
  // Only the focused View sends. Its ancestors see the same press on the way up.
  if (enabled && self.isFirstResponder) {
    for (UIPress *press in presses) {
      if (press.key && send(self, press.key, "keyDown")) [pressedKeys() addObject:@(press.key.keyCode)];
    }
  }
  [super pressesBegan:presses withEvent:event];
}

- (void)pressesEnded:(NSSet<UIPress *> *)presses withEvent:(UIPressesEvent *)event
{
  for (UIPress *press in presses) {
    if (!press.key || ![pressedKeys() containsObject:@(press.key.keyCode)]) continue;
    [pressedKeys() removeObject:@(press.key.keyCode)];
    // A keyDown handler can move focus. As in a browser, keyUp follows it.
    RCTViewComponentView *target = self.isFirstResponder ? self : (self.window ? focusedView(self.window) : nil);
    if (target) send(target, press.key, "keyUp");
  }
  [super pressesEnded:presses withEvent:event];
}

- (void)pressesCancelled:(NSSet<UIPress *> *)presses withEvent:(UIPressesEvent *)event
{
  for (UIPress *press in presses) {
    if (press.key) [pressedKeys() removeObject:@(press.key.keyCode)];
  }
  [super pressesCancelled:presses withEvent:event];
}

@end

@interface RnbaseViewKeys : NSObject <RCTBridgeModule, RCTTurboModule>
@end

@implementation RnbaseViewKeys

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return NO; }

- (std::shared_ptr<TurboModule>)getTurboModule:(const ObjCTurboModule::InitParams &)params
{
  return std::make_shared<ObjCInteropTurboModule>(params);
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(enable)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    enabled = YES;
  });
  return @YES;
}

@end
#endif
