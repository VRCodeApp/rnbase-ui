#import <UIKit/UIKit.h>

static id identifier(UIView *view) {
  for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
    if (ancestor.accessibilityIdentifier.length) return ancestor.accessibilityIdentifier;
  }
  return NSNull.null;
}

static UIView *firstResponder(UIView *view) {
  if (view.isFirstResponder) return view;
  for (UIView *child in view.subviews) {
    UIView *responder = firstResponder(child);
    if (responder) return responder;
  }
  return nil;
}

static void collect(UIView *view, NSArray<NSString *> *ids, NSMutableDictionary *views) {
  if ([ids containsObject:view.accessibilityIdentifier ?: @""]) {
    views[view.accessibilityIdentifier] = view;
  }
  if ([view isKindOfClass:UITextField.class] && [identifier(view) isEqual:@"input"]) {
    views[@"text-field"] = view;
  }
  for (UIView *child in view.subviews) collect(child, ids, views);
}

static NSDictionary *hit(UIView *view, UIWindow *window, CGFloat fraction) {
  CGRect r = view.bounds;
  CGPoint point = [view convertPoint:CGPointMake(r.origin.x + fraction * r.size.width,
                                                  r.origin.y + r.size.height / 2) toView:window];
  UIView *target = [window hitTest:point withEvent:nil];
  return @{@"point": @[@(point.x), @(point.y)], @"owner": identifier(target),
           @"tag": target ? @(target.tag) : NSNull.null};
}

static NSDictionary *sampleView(UIView *view, UIWindow *window) {
  CGRect r = [view convertRect:view.bounds toView:window];
  BOOL hidden = NO;
  BOOL a11yHidden = NO;
  for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
    hidden |= ancestor.hidden || ancestor.alpha == 0;
    a11yHidden |= ancestor.accessibilityElementsHidden;
  }
  id text = [view isKindOfClass:UITextField.class] ? ((UITextField *)view).text : nil;
  return @{
    @"class": NSStringFromClass(view.class),
    @"address": [NSString stringWithFormat:@"%p", view],
    @"tag": @(view.tag),
    @"frame": @[@(r.origin.x), @(r.origin.y), @(r.size.width), @(r.size.height)],
    @"hidden": @(hidden),
    @"accessibilityHiddenInAncestry": @(a11yHidden),
    @"accessibilityElement": @(view.isAccessibilityElement),
    @"accessibilityValue": view.accessibilityValue ?: NSNull.null,
    @"userInteractionEnabled": @(view.userInteractionEnabled),
    @"text": text ?: NSNull.null,
    @"hits": @{@"center": hit(view, window, 0.5), @"right": hit(view, window, 0.92)},
  };
}

static void sample(NSString *path) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindowScene *windowScene = (UIWindowScene *)scene;
    UIWindow *window = windowScene.keyWindow;
    if (!window) continue;
    NSArray *ids = @[@"input", @"trigger", @"outside", @"list", @"apple", @"banana"];
    NSMutableDictionary *views = [NSMutableDictionary dictionary];
    collect(window, ids, views);
    if (!views[@"input"]) return;
    NSMutableDictionary *measured = [NSMutableDictionary dictionary];
    for (NSString *name in views) measured[name] = sampleView(views[name], window);
    UIView *responder = firstResponder(window);
    id<UIFocusItem> focus = windowScene.focusSystem.focusedItem;
    NSDictionary *state = @{
      @"firstResponder": identifier(responder),
      @"firstResponderClass": responder ? NSStringFromClass(responder.class) : NSNull.null,
      @"focusedItem": [focus isKindOfClass:UIView.class] ? identifier((UIView *)focus) : NSNull.null,
      @"focusSystem": @(windowScene.focusSystem != nil),
      @"views": measured,
    };
    NSData *json = [NSJSONSerialization dataWithJSONObject:state options:NSJSONWritingSortedKeys error:nil];
    [json writeToFile:path atomically:YES];
    return;
  }
}

__attribute__((constructor)) static void startProbe(void) {
  const char *output = getenv("RNBASE_COMBOBOX_EXTERNAL_PROBE");
  if (!output) return;
  NSString *path = @(output);
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSTimer scheduledTimerWithTimeInterval:0.18 repeats:YES block:^(__unused NSTimer *timer) {
      sample(path);
    }];
  });
}
