#import <UIKit/UIKit.h>

static NSMutableSet *identifiers(void) {
  NSMutableSet *ids = [NSMutableSet setWithArray:@[@"trial-marker", @"portal-host", @"page",
    @"menubar", @"bar-cutout", @"File-trigger", @"Edit-trigger", @"File-popup", @"Edit-popup",
    @"File-positioner", @"Edit-positioner", @"File-scroll", @"Edit-scroll"]];
  for (NSString *owner in @[@"File", @"Edit"]) {
    for (int index = 0; index < 12; index++) {
      [ids addObject:[NSString stringWithFormat:@"%@-item-%d", owner, index]];
    }
  }
  return ids;
}

static void collect(UIView *view, NSSet *ids, NSMutableDictionary *result) {
  NSString *name = view.accessibilityIdentifier;
  if (name && [ids containsObject:name]) result[name] = view;
  for (UIView *child in view.subviews) collect(child, ids, result);
}

static UIScrollView *scrollView(UIView *view) {
  if ([view isKindOfClass:UIScrollView.class]) return (UIScrollView *)view;
  for (UIView *child in view.subviews) {
    UIScrollView *scroll = scrollView(child);
    if (scroll) return scroll;
  }
  return nil;
}

static NSArray *hitPath(UIView *view) {
  NSMutableArray *result = [NSMutableArray array];
  for (UIView *node = view; node; node = node.superview) {
    NSString *name = node.accessibilityIdentifier;
    [result addObject:@[name ?: NSNull.null, @(node.tag), NSStringFromClass(node.class)]];
    if ([name isEqualToString:@"portal-host"]) break;
  }
  return result;
}

static NSDictionary *viewState(NSString *name, UIView *view, UIWindow *window) {
  CGRect frame = [view convertRect:view.bounds toView:window];
  BOOL visible = view.window == window && !CGRectIsEmpty(frame) && CGRectIntersectsRect(frame, window.bounds);
  for (UIView *node = view; node && visible; node = node.superview) {
    visible = !node.isHidden && node.alpha > 0.01;
  }
  CGPoint center = CGPointMake(round(CGRectGetMidX(frame)), round(CGRectGetMidY(frame)));
  UIView *hit = visible ? [window hitTest:center withEvent:nil] : nil;
  UIScrollView *scroll = ([name isEqualToString:@"page"] || [name hasSuffix:@"-scroll"])
      ? scrollView(view) : nil;
  return @{
    @"tag": @(view.tag),
    @"frame": @[@(frame.origin.x), @(frame.origin.y), @(frame.size.width), @(frame.size.height)],
    @"visible": @(visible),
    @"hit": hitPath(hit),
    @"offset": scroll ? @(scroll.contentOffset.y) : NSNull.null,
    @"scrollClass": scroll ? NSStringFromClass(scroll.class) : NSNull.null,
  };
}

static void sample(NSString *path, NSSet *ids) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindow *window = ((UIWindowScene *)scene).keyWindow;
    if (!window) continue;
    NSMutableDictionary *found = [NSMutableDictionary dictionary];
    collect(window, ids, found);
    UIView *marker = found[@"trial-marker"];
    if (!marker.accessibilityLabel) continue;

    NSMutableDictionary *state = [NSMutableDictionary dictionary];
    for (NSString *name in found) state[name] = viewState(name, found[name], window);
    CGSize size = window.bounds.size;
    NSDictionary *record = @{@"trial": marker.accessibilityLabel, @"views": state,
      @"viewport": @[@(size.width), @(size.height)]};
    NSData *data = [NSJSONSerialization dataWithJSONObject:record options:NSJSONWritingSortedKeys error:nil];
    [data writeToFile:path atomically:YES];
    return;
  }
}

__attribute__((constructor)) static void startProbe(void) {
  const char *value = getenv("RNBASE_MENUBAR_MATRIX_PROBE");
  if (!value) return;
  NSString *path = @(value);
  NSSet *ids = identifiers();
  dispatch_async(dispatch_get_main_queue(), ^{
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.16 repeats:YES block:^(__unused NSTimer *timer) {
      sample(path, ids);
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
