#import <UIKit/UIKit.h>
#import <UIKit/UIGestureRecognizerSubclass.h>

static NSString *output;
static CGRect keyboardFrame;
static BOOL keyboardVisible;
static NSArray *clipboard;
static NSMutableArray *timeline;

static NSNumber *now(void) {
  return @((long long)(NSDate.date.timeIntervalSince1970 * 1000));
}

static NSArray *rect(CGRect frame) {
  return @[@(frame.origin.x), @(frame.origin.y), @(frame.size.width), @(frame.size.height)];
}

static void writeJSON(id row, NSString *name) {
  NSData *data = [NSJSONSerialization dataWithJSONObject:row options:NSJSONWritingSortedKeys error:nil];
  [data writeToFile:[output stringByAppendingPathComponent:name] atomically:YES];
}

static NSArray *pathOf(UIView *view) {
  NSMutableArray *path = [NSMutableArray array];
  for (UIView *node = view; node; node = node.superview) {
    [path addObject:@{
      @"id": node.accessibilityIdentifier ?: NSNull.null,
      @"class": NSStringFromClass(node.class),
      @"tag": @(node.tag),
    }];
  }
  return path;
}

static void collect(UIView *view, NSMutableDictionary *views, UIView **focused) {
  NSString *name = view.accessibilityIdentifier;
  if (name && [@[@"trial-marker", @"viewport", @"popup", @"body", @"target-area",
                @"outside-area", @"inside-area", @"filler"] containsObject:name]) {
    views[name] = view;
  }
  if (view.isFirstResponder) *focused = view;
  for (UIView *child in view.subviews) collect(child, views, focused);
}

static UIView *inside(UIView *view, Class kind) {
  if ([view isKindOfClass:kind]) return view;
  for (UIView *child in view.subviews) {
    UIView *match = inside(child, kind);
    if (match) return match;
  }
  return nil;
}

static NSDictionary *snapshot(UIWindow *window) {
  NSMutableDictionary *views = [NSMutableDictionary dictionary];
  UIView *focused = nil;
  collect(window, views, &focused);
  UIView *marker = views[@"trial-marker"];
  if (!marker.accessibilityLabel) return nil;
  NSMutableDictionary *frames = [NSMutableDictionary dictionary];
  for (NSString *name in views) {
    if ([name isEqualToString:@"trial-marker"]) continue;
    UIView *view = views[name];
    frames[name] = rect([view convertRect:view.bounds toView:window]);
  }
  UIScrollView *scroll = (UIScrollView *)inside(views[@"body"], UIScrollView.class);
  NSMutableDictionary *editors = [NSMutableDictionary dictionary];
  for (NSString *name in @[@"target", @"inside", @"outside"]) {
    UIView *host = views[[name stringByAppendingString:@"-area"]];
    UITextField *field = (UITextField *)inside(host, UITextField.class);
    if (!field) continue;
    frames[name] = rect([field convertRect:field.bounds toView:window]);
    editors[name] = @{@"identity": [NSString stringWithFormat:@"%p", field],
                      @"tag": @(field.tag), @"class": NSStringFromClass(field.class),
                      @"focused": @(field.isFirstResponder)};
  }
  UIView *target = views[@"target-area"];
  NSMutableArray *tail = [NSMutableArray array];
  BOOL afterTarget = NO;
  for (UIView *view in target.superview.subviews) {
    if (afterTarget) {
      [tail addObject:@{@"tag": @(view.tag), @"class": NSStringFromClass(view.class),
                        @"frame": rect([view convertRect:view.bounds toView:window])}];
    }
    if (view == target) afterTarget = YES;
  }
  CGRect guide = window.keyboardLayoutGuide.layoutFrame;
  BOOL guideVisible = CGRectGetHeight(guide) > window.safeAreaInsets.bottom + 8;
  CGRect visibleKeyboard = guideVisible ? guide : [window convertRect:keyboardFrame fromWindow:nil];
  return @{
    @"trial": marker.accessibilityLabel, @"frames": frames, @"focus": pathOf(focused),
    @"keyboard": (guideVisible || keyboardVisible) ? rect(visibleKeyboard) : NSNull.null,
    @"scroll": scroll ? @{@"offset": @(scroll.contentOffset.y), @"height": @(scroll.contentSize.height),
                          @"viewport": @(scroll.bounds.size.height),
                          @"insetBottom": @(scroll.adjustedContentInset.bottom), @"class": NSStringFromClass(scroll.class)}
                       : NSNull.null,
    @"editors": editors, @"tail": tail,
    @"responderIdentity": focused ? [NSString stringWithFormat:@"%p", focused] : NSNull.null,
  };
}

@interface DrawerTouchObserver : UIGestureRecognizer
@property(nonatomic, strong) NSMutableArray *points;
@end

@implementation DrawerTouchObserver
- (BOOL)canPreventGestureRecognizer:(__unused UIGestureRecognizer *)other { return NO; }
- (BOOL)canBePreventedByGestureRecognizer:(__unused UIGestureRecognizer *)other { return NO; }

- (void)append:(NSSet<UITouch *> *)touches phase:(NSString *)phase {
  UIWindow *window = (UIWindow *)self.view;
  NSDictionary *sample = snapshot(window);
  if (!sample) return;
  for (UITouch *touch in touches) {
    CGPoint point = [touch locationInView:window];
    UIView *geometricHit = [window hitTest:point withEvent:nil];
    [self.points addObject:@{@"phase": phase, @"at": now(), @"touchTime": @(touch.timestamp),
                            @"point": @[@(point.x), @(point.y)],
                            @"delivery": pathOf(touch.view), @"hit": pathOf(geometricHit),
                            @"state": sample}];
  }
}

- (void)touchesBegan:(NSSet<UITouch *> *)touches withEvent:(__unused UIEvent *)event {
  self.points = [NSMutableArray array];
  [self append:touches phase:@"down"];
}
- (void)touchesMoved:(NSSet<UITouch *> *)touches withEvent:(__unused UIEvent *)event {
  [self append:touches phase:@"move"];
}
- (void)touchesEnded:(NSSet<UITouch *> *)touches withEvent:(__unused UIEvent *)event {
  [self append:touches phase:@"up"];
  writeJSON(self.points, @"contact.json");
  self.state = UIGestureRecognizerStateFailed;
}
- (void)touchesCancelled:(NSSet<UITouch *> *)touches withEvent:(__unused UIEvent *)event {
  [self append:touches phase:@"cancel"];
  writeJSON(self.points, @"contact.json");
  self.state = UIGestureRecognizerStateFailed;
}
@end

static UIWindow *appWindow(void) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if ([scene isKindOfClass:UIWindowScene.class] && ((UIWindowScene *)scene).keyWindow) {
      return ((UIWindowScene *)scene).keyWindow;
    }
  }
  return nil;
}

__attribute__((constructor)) static void startProbe(void) {
  const char *directory = getenv("RNBASE_DRAWER_BLUR_PROBE");
  if (!directory) return;
  output = @(directory);
  dispatch_async(dispatch_get_main_queue(), ^{
    timeline = [NSMutableArray array];
    for (NSNotificationName name in @[UITextFieldTextDidBeginEditingNotification, UITextFieldTextDidEndEditingNotification,
                                     UIKeyboardWillHideNotification, UIKeyboardDidHideNotification,
                                     UIKeyboardDidShowNotification]) {
      [NSNotificationCenter.defaultCenter addObserverForName:name object:nil queue:nil usingBlock:^(NSNotification *note) {
        UIWindow *window = appWindow();
        NSDictionary *state = window ? snapshot(window) : nil;
        if (!state) return;
        NSString *identity = [note.object isKindOfClass:UITextField.class]
            ? [NSString stringWithFormat:@"%p", note.object] : nil;
        [timeline addObject:@{@"at": now(), @"event": note.name,
                               @"editor": identity ?: NSNull.null, @"state": state}];
      }];
    }
    for (NSNotificationName name in @[UIKeyboardDidShowNotification, UIKeyboardDidHideNotification,
                                     UIKeyboardDidChangeFrameNotification]) {
      [NSNotificationCenter.defaultCenter addObserverForName:name object:nil queue:nil usingBlock:^(NSNotification *note) {
        UIWindow *window = appWindow();
        keyboardFrame = [note.userInfo[UIKeyboardFrameEndUserInfoKey] CGRectValue];
        keyboardVisible = ![name isEqualToString:UIKeyboardDidHideNotification] &&
            window && CGRectGetHeight(CGRectIntersection(window.bounds, keyboardFrame)) > 0;
      }];
    }
    __block UIWindow *observedWindow = nil;
    __block DrawerTouchObserver *observer = nil;
    __block UIView *anchor = nil;
    __block NSDictionary *last = nil;
    __block NSNumber *commandID = nil;
    NSString *commandFile = [output stringByAppendingPathComponent:@"command.json"];
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.025 repeats:YES block:^(__unused NSTimer *timer) {
      UIWindow *window = appWindow();
      NSDictionary *state = window ? snapshot(window) : nil;
      if (!state) return;
      if (window != observedWindow) {
        if (observer) [observedWindow removeGestureRecognizer:observer];
        [anchor removeFromSuperview];
        observedWindow = window;
        anchor = [[UIView alloc] initWithFrame:CGRectZero];
        anchor.translatesAutoresizingMaskIntoConstraints = NO;
        anchor.userInteractionEnabled = NO;
        [window addSubview:anchor];
        [NSLayoutConstraint activateConstraints:@[
          [anchor.topAnchor constraintEqualToAnchor:window.keyboardLayoutGuide.topAnchor],
          [anchor.leftAnchor constraintEqualToAnchor:window.leftAnchor],
          [anchor.widthAnchor constraintEqualToConstant:0],
          [anchor.heightAnchor constraintEqualToConstant:0],
        ]];
        observer = [[DrawerTouchObserver alloc] initWithTarget:nil action:nil];
        observer.cancelsTouchesInView = NO;
        observer.delaysTouchesBegan = NO;
        observer.delaysTouchesEnded = NO;
        [window addGestureRecognizer:observer];
      }
      if (!clipboard) clipboard = [UIPasteboard.generalPasteboard.items copy] ?: @[];
      if (![state isEqualToDictionary:last]) {
        last = state;
        NSMutableDictionary *sample = [state mutableCopy];
        sample[@"at"] = now();
        writeJSON(sample, @"state.json");
        [timeline addObject:@{@"at": sample[@"at"], @"event": @"layout", @"state": state}];
      }
      NSData *bytes = [NSData dataWithContentsOfFile:commandFile];
      NSDictionary *command = bytes ? [NSJSONSerialization JSONObjectWithData:bytes options:0 error:nil] : nil;
      if (!command[@"id"] || [command[@"id"] isEqual:commandID]) return;
      commandID = command[@"id"];
      if ([command[@"action"] isEqual:@"clipboard-check"]) {
        writeJSON(timeline, @"timeline.json");
        UIPasteboard *board = UIPasteboard.generalPasteboard;
        BOOL changed = ![board.items isEqualToArray:clipboard];
        if (changed) board.items = clipboard;
        writeJSON(@{@"id": commandID, @"matches": @([board.items isEqualToArray:clipboard]),
                    @"restored": @(changed), @"itemCount": @(clipboard.count)}, @"ack.json");
      }
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
