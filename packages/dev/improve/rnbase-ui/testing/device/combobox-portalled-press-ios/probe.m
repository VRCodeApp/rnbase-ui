#import <UIKit/UIKit.h>

static id testID(UIView *view) {
  return view.accessibilityIdentifier ?: NSNull.null;
}

static NSArray *ancestry(UIView *view) {
  NSMutableArray *tags = [NSMutableArray array];
  for (UIView *node = view; node; node = node.superview) {
    [tags addObject:@{@"id": testID(node), @"tag": @(node.tag),
                      @"class": NSStringFromClass(node.class)}];
  }
  return tags;
}

static void collect(UIView *view, NSSet *ids, NSMutableDictionary *found) {
  NSString *name = view.accessibilityIdentifier;
  if (name && [ids containsObject:name]) found[name] = view;
  for (UIView *child in view.subviews) collect(child, ids, found);
}

static NSDictionary *describe(UIView *view, UIWindow *window) {
  CGRect frame = [view convertRect:view.bounds toView:window];
  BOOL shown = view.window == window && !CGRectIsEmpty(frame);
  for (UIView *node = view; node && shown; node = node.superview) {
    shown = !node.isHidden && node.alpha > 0;
  }
  CGPoint center = CGPointMake(CGRectGetMidX(frame), CGRectGetMidY(frame));
  UIView *hit = [window hitTest:center withEvent:nil];
  return @{
    @"frame": @[@(frame.origin.x), @(frame.origin.y), @(frame.size.width), @(frame.size.height)],
    @"visible": @(shown),
    @"tag": @(view.tag),
    @"ancestry": ancestry(view),
    @"hit": ancestry(hit)
  };
}

static void sample(NSString *path) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindow *window = ((UIWindowScene *)scene).keyWindow;
    if (!window) continue;
    NSSet *ids = [NSSet setWithArray:@[@"scene", @"portal-host", @"popup-slot", @"owned-slot",
      @"positioner", @"popup", @"list", @"apple", @"banana", @"plain-wrapper",
      @"pad", @"editor", @"trigger", @"owned", @"foreign", @"outside"]];
    NSMutableDictionary *found = [NSMutableDictionary dictionary];
    collect(window, ids, found);
    UIView *marker = found[@"scene"];
    if (!marker.accessibilityLabel) return;
    NSMutableDictionary *views = [NSMutableDictionary dictionary];
    for (NSString *name in found) {
      views[name] = describe(found[name], window);
    }
    NSDictionary *state = @{@"scene": marker.accessibilityLabel, @"views": views};
    NSData *json = [NSJSONSerialization dataWithJSONObject:state options:NSJSONWritingSortedKeys error:nil];
    [json writeToFile:path atomically:YES];
    return;
  }
}

__attribute__((constructor)) static void startProbe(void) {
  const char *output = getenv("RNBASE_COMBOBOX_PORTAL_PROBE");
  if (!output) return;
  NSString *path = @(output);
  dispatch_async(dispatch_get_main_queue(), ^{
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.16 repeats:YES block:^(__unused NSTimer *timer) {
      sample(path);
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
