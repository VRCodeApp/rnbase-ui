#import <UIKit/UIKit.h>

static UIView *firstResponder(UIView *view) {
  if (view.isFirstResponder) return view;
  for (UIView *child in view.subviews) {
    UIView *responder = firstResponder(child);
    if (responder) return responder;
  }
  return nil;
}

static id identifier(UIView *view) {
  for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
    if (ancestor.accessibilityIdentifier.length) return ancestor.accessibilityIdentifier;
  }
  return NSNull.null;
}

static void collect(UIView *view, NSArray<NSString *> *ids, NSMutableDictionary *views) {
  if (view.accessibilityIdentifier && [ids containsObject:view.accessibilityIdentifier]) {
    views[view.accessibilityIdentifier] = view;
  }
  if ([view isKindOfClass:UITextField.class]) {
    id name = identifier(view);
    if ([name isKindOfClass:NSString.class] && [ids containsObject:name]) {
      views[name] = view;
    }
  }
  for (UIView *child in view.subviews) collect(child, ids, views);
}

static NSDictionary *observe(UIView *view, UIWindow *window) {
  CGRect r = [view convertRect:view.bounds toView:window];
  BOOL hidden = NO;
  for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
    if (ancestor.hidden || ancestor.alpha == 0) {
      hidden = YES;
      break;
    }
  }
  id enabled = [view isKindOfClass:UIControl.class] ? @(((UIControl *)view).enabled) : NSNull.null;
  id text = [view isKindOfClass:UITextField.class] ? ((UITextField *)view).text : nil;
  return @{
    @"frame": @[@(r.origin.x), @(r.origin.y), @(r.size.width), @(r.size.height)],
    @"hidden": @(hidden),
    @"class": NSStringFromClass(view.class),
    @"tag": @(view.tag),
    @"userInteractionEnabled": @(view.userInteractionEnabled),
    @"controlEnabled": enabled,
    @"accessibilityElement": @(view.isAccessibilityElement),
    @"accessibilityNotEnabled": @((view.accessibilityTraits & UIAccessibilityTraitNotEnabled) != 0),
    @"accessibilityButton": @((view.accessibilityTraits & UIAccessibilityTraitButton) != 0),
    @"accessibilityValue": view.accessibilityValue ?: NSNull.null,
    @"canBecomeFocused": @(view.canBecomeFocused),
    @"canBecomeFirstResponder": @(view.canBecomeFirstResponder),
    @"text": text ?: NSNull.null,
  };
}

static void sample(NSString *path) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindowScene *windowScene = (UIWindowScene *)scene;
    UIWindow *window = windowScene.keyWindow;
    if (!window) continue;
    NSArray *ids = @[@"editor", @"outside-editor", @"outside-press", @"chip-apple", @"chip-banana", @"chip-cherry", @"chip-popup", @"chip-list", @"option-a"];
    NSMutableDictionary *views = [NSMutableDictionary dictionary];
    collect(window, ids, views);
    if (!views[@"editor"] || !views[@"chip-apple"]) return;
    NSMutableDictionary *items = [NSMutableDictionary dictionary];
    for (NSString *key in views) items[key] = observe(views[key], window);

    UIView *chip = views[@"chip-apple"];
    UIView *hit = nil;
    if (chip) {
      CGPoint center = CGPointMake(CGRectGetMidX(chip.bounds), CGRectGetMidY(chip.bounds));
      hit = [window hitTest:[chip convertPoint:center toView:window] withEvent:nil];
    }
    UIView *responder = firstResponder(window);
    UIFocusSystem *focusSystem = windowScene.focusSystem;
    id<UIFocusItem> focus = focusSystem.focusedItem;
    id axFocus = UIAccessibilityFocusedElement(UIAccessibilityNotificationVoiceOverIdentifier);
    NSDictionary *state = @{
      @"focusSystem": @(focusSystem != nil),
      @"firstResponder": identifier(responder),
      @"firstResponderTag": responder ? @(responder.tag) : NSNull.null,
      @"voiceOverRunning": @(UIAccessibilityIsVoiceOverRunning()),
      @"voiceOverFocusedElement": [axFocus isKindOfClass:UIView.class] ? identifier(axFocus) : NSNull.null,
      @"voiceOverFocusClass": axFocus ? NSStringFromClass([axFocus class]) : NSNull.null,
      @"firstResponderClass": responder ? NSStringFromClass(responder.class) : NSNull.null,
      @"focusedItem": [focus isKindOfClass:UIView.class] ? identifier((UIView *)focus) : NSNull.null,
      @"focusedItemClass": focus ? NSStringFromClass([focus class]) : NSNull.null,
      @"hitAtAppleCenter": identifier(hit),
      @"hitTag": hit ? @(hit.tag) : NSNull.null,
      @"items": items,
    };
    NSData *json = [NSJSONSerialization dataWithJSONObject:state options:NSJSONWritingSortedKeys error:nil];
    [json writeToFile:path atomically:YES];
    return;
  }
}

__attribute__((constructor)) static void startProbe(void) {
  const char *output = getenv("RNBASE_CHIP_IOS_PROBE");
  if (!output) return;
  NSString *path = @(output);
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSTimer scheduledTimerWithTimeInterval:0.2 repeats:YES block:^(__unused NSTimer *timer) {
      sample(path);
    }];
  });
}
