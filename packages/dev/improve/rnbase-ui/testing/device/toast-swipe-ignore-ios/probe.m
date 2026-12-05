#import <UIKit/UIKit.h>

static UIView *viewWithID(UIView *root, NSString *identifier) {
  if ([root.accessibilityIdentifier isEqualToString:identifier]) return root;
  for (UIView *child in root.subviews) {
    UIView *found = viewWithID(child, identifier);
    if (found) return found;
  }
  return nil;
}

static id frameOf(UIView *view, UIWindow *window) {
  if (!view) return NSNull.null;
  CGRect frame = [view convertRect:view.bounds toView:window];
  return @[@(frame.origin.x), @(frame.origin.y), @(frame.size.width), @(frame.size.height)];
}

static NSArray *hitPath(UIView *view, UIWindow *window) {
  if (!view) return @[];
  CGRect bounds = view.bounds;
  CGPoint center = CGPointMake(bounds.origin.x + bounds.size.width / 2,
                               bounds.origin.y + bounds.size.height / 2);
  UIView *hit = [window hitTest:[view convertPoint:center toView:window] withEvent:nil];
  NSMutableArray *result = [NSMutableArray array];
  for (UIView *current = hit; current && current != window; current = current.superview) {
    [result addObject:@{
      @"id": current.accessibilityIdentifier ?: NSNull.null,
      @"tag": @(current.tag),
      @"class": NSStringFromClass(current.class),
    }];
  }
  return result;
}

static void sample(NSFileHandle *output) {
  static NSDictionary *previous;
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindow *window = ((UIWindowScene *)scene).keyWindow;
    UIView *heading = viewWithID(window, @"mode");
    if (!heading.accessibilityLabel.length) continue;
    UIView *toast = viewWithID(window, @"toast-root");
    UIView *tile = viewWithID(window, @"tile");
    UIView *leaf = viewWithID(window, @"hit-leaf");
    NSDictionary *current = @{
      @"mode": heading.accessibilityLabel,
      @"root": frameOf(toast, window),
      @"rootTag": toast ? @(toast.tag) : NSNull.null,
      @"tile": frameOf(tile, window),
      @"leaf": frameOf(leaf, window),
      @"hitPath": hitPath(leaf, window),
    };
    if ([previous isEqual:current]) return;
    previous = current;
    NSMutableDictionary *row = [current mutableCopy];
    row[@"time"] = @(NSDate.date.timeIntervalSince1970 * 1000);
    NSData *data = [NSJSONSerialization dataWithJSONObject:row options:0 error:nil];
    if (data) {
      NSMutableData *line = [data mutableCopy];
      [line appendBytes:"\n" length:1];
      [output writeData:line];
    }
    return;
  }
}

__attribute__((constructor)) static void startProbe(void) {
  const char *output = getenv("RNBASE_TOAST_SWIPE_PROBE");
  if (!output) return;
  NSString *path = @(output);
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSFileManager.defaultManager createFileAtPath:path contents:nil attributes:nil];
    NSFileHandle *handle = [NSFileHandle fileHandleForWritingAtPath:path];
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.016 repeats:YES block:^(__unused NSTimer *tick) {
      sample(handle);
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
