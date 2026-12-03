#import <UIKit/UIKit.h>

static UIView *findView(UIView *view, NSString *identifier) {
  if ([view.accessibilityIdentifier isEqualToString:identifier]) return view;
  for (UIView *child in view.subviews) {
    UIView *target = findView(child, identifier);
    if (target) return target;
  }
  return nil;
}

__attribute__((constructor)) static void startFocusRequestProbe(void) {
  const char *trigger = getenv("RNBASE_DIALOG_FOCUS_REQUEST");
  if (!trigger) return;
  NSString *path = @(trigger);
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSTimer scheduledTimerWithTimeInterval:0.2 repeats:YES block:^(NSTimer *timer) {
      if (![NSFileManager.defaultManager fileExistsAtPath:path]) return;
      for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
        if (![scene isKindOfClass:UIWindowScene.class]) continue;
        UIWindowScene *windowScene = (UIWindowScene *)scene;
        UIView *target = findView(windowScene.keyWindow, @"second-button");
        if (!target) continue;
        UIFocusSystem *focus = windowScene.focusSystem;
        [focus requestFocusUpdateToEnvironment:target];
        [focus updateFocusIfNeeded];
        NSDictionary *result = @{
          @"targetClass": NSStringFromClass(target.class),
          @"canBecomeFocused": @(target.canBecomeFocused),
          @"canBecomeFirstResponder": @(target.canBecomeFirstResponder),
          @"focusSystemPresent": @(focus != nil),
          @"accepted": @(focus.focusedItem == target),
        };
        NSData *json = [NSJSONSerialization dataWithJSONObject:result options:NSJSONWritingSortedKeys error:nil];
        [json writeToFile:[path stringByAppendingString:@".json"] atomically:YES];
        [timer invalidate];
        return;
      }
    }];
  });
}
