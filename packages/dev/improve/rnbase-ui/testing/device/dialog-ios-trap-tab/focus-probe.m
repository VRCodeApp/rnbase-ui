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

static void sampleViews(UIView *view, NSMutableDictionary *items) {
  if (view.accessibilityIdentifier.length &&
      ([view.accessibilityIdentifier hasSuffix:@"-button"] ||
       [view.accessibilityIdentifier hasPrefix:@"outside-"])) {
    items[view.accessibilityIdentifier] = @{
      @"focusable": @(view.canBecomeFocused),
      @"firstResponderCapable": @(view.canBecomeFirstResponder),
    };
  }
  if ([view isKindOfClass:UITextField.class] || [view isKindOfClass:UITextView.class]) {
    id name = identifier(view);
    if (name != NSNull.null) {
      items[name] = @{
        @"class": NSStringFromClass(view.class),
        @"text": [(UITextField *)view text] ?: @"",
      };
    }
  }
  if ([view.accessibilityIdentifier isEqualToString:@"status"] && [view isKindOfClass:UILabel.class]) {
    items[@"status"] = [(UILabel *)view text] ?: @"";
  }
  for (UIView *child in view.subviews) sampleViews(child, items);
}

static void sample(NSString *path) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindow *window = ((UIWindowScene *)scene).keyWindow;
    if (!window) continue;
    UIView *responder = firstResponder(window);
    UIFocusSystem *system = ((UIWindowScene *)scene).focusSystem;
    id<UIFocusItem> focus = system.focusedItem;
    NSMutableDictionary *items = [NSMutableDictionary dictionary];
    sampleViews(window, items);
    if (items.count == 0) return;
    NSDictionary *state = @{
      @"firstResponder": identifier(responder),
      @"firstResponderClass": responder ? NSStringFromClass(responder.class) : NSNull.null,
      @"focusedItem": [focus isKindOfClass:UIView.class] ? identifier((UIView *)focus) : NSNull.null,
      @"focusedItemClass": focus ? NSStringFromClass([focus class]) : NSNull.null,
      @"items": items,
    };
    NSData *json = [NSJSONSerialization dataWithJSONObject:state options:NSJSONWritingSortedKeys error:nil];
    [json writeToFile:path atomically:YES];
    return;
  }
}

__attribute__((constructor)) static void startProbe(void) {
  const char *output = getenv("RNBASE_DIALOG_FOCUS_PROBE");
  if (!output) return;
  NSString *path = @(output);
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSTimer scheduledTimerWithTimeInterval:0.2 repeats:YES block:^(__unused NSTimer *timer) {
      sample(path);
    }];
  });
}
