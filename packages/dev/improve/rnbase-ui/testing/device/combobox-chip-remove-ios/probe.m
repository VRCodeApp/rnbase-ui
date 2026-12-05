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
  if (name && [@[@"trial-marker", @"selected-values", @"editor", @"trigger", @"popup",
                @"list", @"option-apple", @"option-banana", @"chips", @"chip-apple",
                @"chip-banana", @"remove-apple", @"remove-banana", @"outside"] containsObject:name]) {
    views[name] = view;
  }
  if ([view isKindOfClass:UITextField.class]) {
    for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
      if ([ancestor.accessibilityIdentifier isEqualToString:@"editor"]) {
        views[@"backing-editor"] = view;
        break;
      }
    }
  }
  if (view.isFirstResponder) *focused = view;
  for (UIView *child in view.subviews) collect(child, views, focused);
}

static NSDictionary *sampleView(UIView *view, UIWindow *window) {
  BOOL hidden = NO;
  BOOL axHidden = NO;
  for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
    hidden |= ancestor.hidden || ancestor.alpha < 0.01;
    axHidden |= ancestor.accessibilityElementsHidden;
  }
  CGRect frame = [view convertRect:view.bounds toView:window];
  CGPoint center = CGPointMake(CGRectGetMidX(frame), CGRectGetMidY(frame));
  return @{
    @"class": NSStringFromClass(view.class), @"tag": @(view.tag),
    @"identity": [NSString stringWithFormat:@"%p", view],
    @"frame": rect(frame), @"path": pathOf(view),
    @"hit": pathOf([window hitTest:center withEvent:nil]),
    @"hidden": @(hidden), @"axHidden": @(axHidden),
    @"selected": @((view.accessibilityTraits & UIAccessibilityTraitSelected) != 0),
    @"isAccessibilityElement": @(view.isAccessibilityElement),
    @"firstResponder": @(view.isFirstResponder),
    @"label": view.accessibilityLabel ?: NSNull.null,
    @"text": [view isKindOfClass:UITextField.class] ? (((UITextField *)view).text ?: @"") : NSNull.null,
  };
}

static NSDictionary *snapshot(UIWindow *window) {
  NSMutableDictionary *views = [NSMutableDictionary dictionary];
  UIView *focused = nil;
  collect(window, views, &focused);
  UIView *marker = views[@"trial-marker"];
  if (!marker.accessibilityLabel) return nil;
  NSMutableDictionary *hosts = [NSMutableDictionary dictionary];
  for (NSString *name in views) {
    if (![name isEqualToString:@"trial-marker"]) hosts[name] = sampleView(views[name], window);
  }
  CGRect guide = window.keyboardLayoutGuide.layoutFrame;
  BOOL guideVisible = CGRectGetHeight(guide) > window.safeAreaInsets.bottom + 8;
  CGRect visibleKeyboard = guideVisible ? guide : [window convertRect:keyboardFrame fromWindow:nil];
  return @{
    @"trial": marker.accessibilityLabel, @"hosts": hosts, @"focus": pathOf(focused),
    @"keyboard": (guideVisible || keyboardVisible) ? rect(visibleKeyboard) : NSNull.null,
    @"responderIdentity": focused ? [NSString stringWithFormat:@"%p", focused] : NSNull.null,
  };
}

@interface ChipRemoveTouchObserver : UIGestureRecognizer
@property(nonatomic, strong) NSMutableArray *points;
@end

@implementation ChipRemoveTouchObserver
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
  const char *directory = getenv("RNBASE_CHIP_REMOVE_PROBE");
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
    __block ChipRemoveTouchObserver *observer = nil;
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
        observer = [[ChipRemoveTouchObserver alloc] initWithTarget:nil action:nil];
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
