#import <UIKit/UIKit.h>
#import <QuartzCore/QuartzCore.h>

static UIView *findView(UIView *view, NSString *identifier) {
  if ([view.accessibilityIdentifier isEqualToString:identifier]) return view;
  for (UIView *child in view.subviews) {
    UIView *match = findView(child, identifier);
    if (match) return match;
  }
  return nil;
}

static UIView *firstResponder(UIView *view) {
  if (view.isFirstResponder) return view;
  for (UIView *child in view.subviews) {
    UIView *responder = firstResponder(child);
    if (responder) return responder;
  }
  return nil;
}

static id identifier(UIView *view) {
  for (UIView *parent = view; parent; parent = parent.superview) {
    if (parent.accessibilityIdentifier.length) return parent.accessibilityIdentifier;
  }
  return NSNull.null;
}

static NSDictionary *describe(UIView *view, UIWindow *window) {
  CGRect frame = [view convertRect:view.bounds toView:window];
  return @{
    @"id": identifier(view),
    @"class": NSStringFromClass(view.class),
    @"tag": @(view.tag),
    @"frame": @[@(frame.origin.x), @(frame.origin.y), @(frame.size.width), @(frame.size.height)],
    @"value": view.accessibilityValue ?: NSNull.null,
    @"adjustable": @((view.accessibilityTraits & UIAccessibilityTraitAdjustable) != 0),
    @"disabled": @((view.accessibilityTraits & UIAccessibilityTraitNotEnabled) != 0),
    @"accessible": @(view.isAccessibilityElement),
    @"firstResponder": @(view.isFirstResponder),
    @"canBecomeFirstResponder": @(view.canBecomeFirstResponder),
    @"focused": @(view.isFocused),
    @"canBecomeFocused": @(view.canBecomeFocused),
  };
}

static NSDictionary *observe(void) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindowScene *windowScene = (UIWindowScene *)scene;
    UIWindow *window = windowScene.keyWindow;
    UIView *thumb = findView(window, @"thumb");
    UIView *control = findView(window, @"control");
    UIView *stage = findView(window, @"case-id");
    if (!thumb || !control || !stage) continue;
    UIView *responder = firstResponder(window);
    UIFocusSystem *system = windowScene.focusSystem;
    id<UIFocusItem> focused = system.focusedItem;
    id accessibilityFocus = UIAccessibilityFocusedElement(nil);
    return @{
      @"scene": stage.accessibilityLabel ?: NSNull.null,
      @"firstResponder": identifier(responder),
      @"firstResponderClass": responder ? NSStringFromClass(responder.class) : NSNull.null,
      @"focusSystem": @(system != nil),
      @"focusedItem": [focused isKindOfClass:UIView.class] ? identifier((UIView *)focused) : NSNull.null,
      @"accessibilityFocus": [accessibilityFocus isKindOfClass:UIView.class]
          ? identifier(accessibilityFocus) : NSNull.null,
      @"accessibilityFocusClass": accessibilityFocus
          ? NSStringFromClass([accessibilityFocus class]) : NSNull.null,
      @"voiceOver": @(UIAccessibilityIsVoiceOverRunning()),
      @"control": describe(control, window),
      @"thumb": describe(thumb, window),
    };
  }
  return nil;
}

__attribute__((constructor)) static void startProbe(void) {
  const char *output = getenv("RNBASE_SLIDER_PROBE");
  if (!output) return;
  NSString *path = @(output);
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSFileManager.defaultManager createFileAtPath:path contents:nil attributes:nil];
    NSFileHandle *file = [NSFileHandle fileHandleForWritingAtPath:path];
    __block NSDictionary *last;
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.08 repeats:YES block:^(__unused NSTimer *timer) {
      NSDictionary *state = observe();
      if (!state || [state isEqual:last]) return;
      last = state;
      NSMutableDictionary *record = [state mutableCopy];
      record[@"time"] = @(NSDate.date.timeIntervalSince1970 * 1000);
      record[@"uptime"] = @(CACurrentMediaTime() * 1000);
      [file writeData:[NSJSONSerialization dataWithJSONObject:record options:0 error:nil]];
      [file writeData:[@"\n" dataUsingEncoding:NSUTF8StringEncoding]];
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
