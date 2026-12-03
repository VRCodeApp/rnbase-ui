#import <XCTest/XCTest.h>
#import <React/RCTDefaultReactNativeFactoryDelegate.h>
#import <React/RCTFabricSurface.h>
#import <React/RCTReactNativeFactory.h>
#import <React/RCTRootViewFactory.h>
#import <React/RCTSurfaceHostingProxyRootView.h>

static UIView *findView(UIView *root, BOOL (^matches)(UIView *))
{
  if (matches(root)) return root;
  for (UIView *child in root.subviews) {
    UIView *match = findView(child, matches);
    if (match) return match;
  }
  return nil;
}

static UIView *identified(UIView *root, NSString *identifier)
{
  return findView(root, ^BOOL(UIView *view) {
    return [view.accessibilityIdentifier isEqualToString:identifier];
  });
}

static UIView *editor(UIView *root, NSString *identifier)
{
  return findView(identified(root, identifier), ^BOOL(UIView *view) {
    return [view isKindOfClass:UITextField.class] || [view isKindOfClass:UITextView.class];
  });
}

static NSString *identifier(UIView *view)
{
  for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
    if (ancestor.accessibilityIdentifier.length) return ancestor.accessibilityIdentifier;
  }
  return view ? NSStringFromClass(view.class) : @"none";
}

static UIView *firstResponder(UIWindow *window)
{
  return findView(window, ^BOOL(UIView *view) { return view.isFirstResponder; });
}

@interface DialogButtonResponder : UIView
@end
@implementation DialogButtonResponder
- (BOOL)canBecomeFirstResponder { return self.window != nil; }
- (BOOL)canBecomeFocused { return self.window != nil; }
@end

@interface DialogKeyScope : UIView
@property (nonatomic, weak) UIView *editor;
@property (nonatomic, weak) UIView *stockButton;
@property (nonatomic, weak) UIView *destination;
@property (nonatomic) NSUInteger tabCommands;
@property (nonatomic) NSUInteger enterCommands;
@property (nonatomic) BOOL activationAccepted;
@end

@implementation DialogKeyScope
- (NSArray<UIKeyCommand *> *)keyCommands
{
  UIView *current = firstResponder(self.window);
  if (!self.destination.window || (current != self.editor && current != self.destination)) return @[];
  UIKeyCommand *forward = [UIKeyCommand keyCommandWithInput:@"\t" modifierFlags:0 action:@selector(cycle:)];
  UIKeyCommand *backward = [UIKeyCommand keyCommandWithInput:@"\t" modifierFlags:UIKeyModifierShift action:@selector(cycle:)];
  forward.wantsPriorityOverSystemBehavior = YES;
  backward.wantsPriorityOverSystemBehavior = YES;
  if (current != self.destination) return @[forward, backward];
  UIKeyCommand *enter = [UIKeyCommand keyCommandWithInput:@"\r" modifierFlags:0 action:@selector(activate:)];
  enter.wantsPriorityOverSystemBehavior = YES;
  return @[forward, backward, enter];
}

- (void)cycle:(__unused UIKeyCommand *)command
{
  UIView *current = firstResponder(self.window);
  if (!self.destination.window || (current != self.editor && current != self.destination)) return;
  // Two eligible stops have the same next destination in either direction.
  UIView *next = current == self.editor ? self.destination : self.editor;
  self.tabCommands++;
  [next becomeFirstResponder];
  UIFocusSystem *system = self.window.windowScene.focusSystem;
  [system requestFocusUpdateToEnvironment:next];
  [system updateFocusIfNeeded];
}

- (void)activate:(__unused UIKeyCommand *)command
{
  if (!self.destination.window || !self.destination.isFirstResponder) return;
  self.enterCommands++;
  self.activationAccepted = [self.stockButton accessibilityActivate];
}
@end

@interface DialogBundleDelegate : RCTDefaultReactNativeFactoryDelegate
@property (nonatomic, strong) NSURL *fixtureURL;
@end
@implementation DialogBundleDelegate
- (NSURL *)bundleURL { return self.fixtureURL; }
@end

@interface DialogFocusTests : XCTestCase
@property (nonatomic, strong) RCTSurfaceHostingProxyRootView *root;
@property (nonatomic, strong) DialogKeyScope *scope;
@property (nonatomic, strong) DialogButtonResponder *proxy;
@property (nonatomic, copy) NSString *phase;
@property (nonatomic, copy) NSString *mode;
@property (nonatomic, copy) NSString *exchange;
@property (nonatomic) NSUInteger step;
@end

@implementation DialogFocusTests
- (BOOL)waitFor:(BOOL (^)(void))condition description:(NSString *)description
{
  NSPredicate *predicate = [NSPredicate predicateWithBlock:^BOOL(__unused id object, __unused NSDictionary *bindings) {
    return condition();
  }];
  XCTestExpectation *expectation = [[XCTNSPredicateExpectation alloc] initWithPredicate:predicate object:nil];
  XCTWaiterResult result = [XCTWaiter waitForExpectations:@[expectation] timeout:8];
  XCTAssertEqual(result, XCTWaiterResultCompleted, @"%@", description);
  return result == XCTWaiterResultCompleted;
}

- (BOOL)show:(NSString *)phase
{
  [self.proxy removeFromSuperview];
  self.proxy = nil;
  self.scope.editor = nil;
  self.scope.stockButton = nil;
  self.scope.destination = nil;
  self.scope.tabCommands = 0;
  self.scope.enterCommands = 0;
  self.scope.activationAccepted = NO;
  self.phase = phase;
  self.root.appProperties = @{@"phase": phase};
  BOOL trap = ![phase isEqualToString:@"nonmodal"];
  if (![self waitFor:^BOOL {
    UIView *field = editor(self.root, @"first-input");
    return field && (!trap || field.isFirstResponder) && identified(self.root, [@"phase-" stringByAppendingString:phase]);
  } description:phase]) return NO;
  self.scope.editor = editor(self.root, @"first-input");
  UIView *outside = editor(self.root, @"outside-editor");
  if (!trap) XCTAssertTrue([outside becomeFirstResponder]);
  UIView *stock = identified(self.root, @"second-button");
  self.scope.stockButton = stock;
  if (trap && stock && [self.mode isEqualToString:@"wrapper"]) {
    self.proxy = [[DialogButtonResponder alloc] initWithFrame:stock.bounds];
    self.proxy.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    self.proxy.accessibilityIdentifier = @"second-button-responder";
    self.proxy.isAccessibilityElement = NO;
    self.proxy.accessibilityElementsHidden = YES;
    [stock addSubview:self.proxy];
    self.scope.destination = self.proxy;
  } else if (trap && [self.mode isEqualToString:@"stock-target"]) {
    self.scope.destination = stock;
  }
  return YES;
}

- (void)sample:(NSString *)action
{
  UIWindow *window = self.root.window;
  UIFocusSystem *system = window.windowScene.focusSystem;
  id focus = system.focusedItem;
  UIView *responder = firstResponder(window);
  UIView *stock = self.scope.stockButton;
  UIView *disabled = identified(self.root, @"disabled-button");
  UIView *marker = identified(self.root, [@"phase-" stringByAppendingString:self.phase]);
  NSData *eventData = [marker.accessibilityLabel dataUsingEncoding:NSUTF8StringEncoding];
  NSDictionary *events = eventData ? [NSJSONSerialization JSONObjectWithData:eventData options:0 error:nil] : nil;
  XCTAssertEqualObjects(events[@"fabric"], @YES);
  CGColorRef background = stock.layer.backgroundColor;
  CGFloat red = 0, green = 0, blue = 0, alpha = 0;
  if (background) [[UIColor colorWithCGColor:background] getRed:&red green:&green blue:&blue alpha:&alpha];
  NSDictionary *sample = @{
    @"phase": self.phase, @"action": action, @"firstResponder": identifier(responder),
    @"firstResponderClass": responder ? NSStringFromClass(responder.class) : @"none",
    @"focusedItem": [focus isKindOfClass:UIView.class] ? identifier(focus) : (focus ? NSStringFromClass([focus class]) : @"none"),
    @"focusSystem": @(system != nil), @"tabCommands": @(self.scope.tabCommands),
    @"enterCommands": @(self.scope.enterCommands), @"activationAccepted": @(self.scope.activationAccepted),
    @"text": [(UITextField *)self.scope.editor text] ?: @"",
    @"outsideText": [(UITextView *)editor(self.root, @"outside-editor") text] ?: @"",
    @"stockClass": stock ? NSStringFromClass(stock.class) : @"none", @"stockCanRespond": @(stock.canBecomeFirstResponder),
    @"destinationCanFocus": @(self.scope.destination.canBecomeFocused),
    @"stockLabel": stock.accessibilityLabel ?: @"", @"stockAccessible": @(stock.isAccessibilityElement),
    @"stockButtonTrait": @((stock.accessibilityTraits & UIAccessibilityTraitButton) != 0),
    @"disabledTrait": @((disabled.accessibilityTraits & UIAccessibilityTraitNotEnabled) != 0),
    @"proxyAccessible": @(self.proxy.isAccessibilityElement),
    @"focusMarker": @(identified(self.root, @"button-focus-style") != nil),
    @"stockGreen": @(green > .95 && red < .05 && blue < .05 && alpha > .95),
    @"react": events ?: @{},
  };
  NSData *json = [NSJSONSerialization dataWithJSONObject:sample options:NSJSONWritingSortedKeys error:nil];
  fprintf(stdout, "DIALOG_SAMPLE %s\n", [[[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding] UTF8String]);
  fflush(stdout);
}

- (BOOL)input:(NSString *)action usage:(NSInteger)usage shift:(BOOL)shift tap:(UIView *)view
{
  self.step++;
  CGPoint center = view ? [view.superview convertPoint:view.center toView:self.root.window] : CGPointZero;
  NSDictionary *key = @{@"step": @(self.step), @"usage": @(usage), @"shift": @(shift),
    @"x": @(center.x), @"y": @(center.y)};
  NSString *command = [self.exchange stringByAppendingPathComponent:@"key.json"];
  NSString *ack = [self.exchange stringByAppendingPathComponent:@"ack"];
  NSData *json = [NSJSONSerialization dataWithJSONObject:key options:0 error:nil];
  XCTAssertTrue([json writeToFile:command atomically:YES]);
  NSString *expected = [@(self.step) stringValue];
  if (![self waitFor:^BOOL {
    return [[NSString stringWithContentsOfFile:ack encoding:NSUTF8StringEncoding error:nil] isEqualToString:expected];
  } description:action]) return NO;
  [self sample:action];
  return YES;
}

- (BOOL)key:(NSString *)action usage:(NSInteger)usage shift:(BOOL)shift
{
  return [self input:action usage:usage shift:shift tap:nil];
}

- (void)testPackedDialog
{
  NSDictionary *env = NSProcessInfo.processInfo.environment;
  self.exchange = env[@"RNBASE_DIALOG_EXCHANGE"];
  self.mode = env[@"RNBASE_DIALOG_MODE"];
  XCTAssertNotNil(self.exchange);
  UIWindow *window = nil;
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if ([scene isKindOfClass:UIWindowScene.class] && ((UIWindowScene *)scene).keyWindow) {
      window = ((UIWindowScene *)scene).keyWindow;
      break;
    }
  }
  XCTAssertNotNil(window);
  if (!window) return;
  DialogBundleDelegate *delegate = [DialogBundleDelegate new];
  delegate.fixtureURL = [[NSBundle bundleForClass:self.class] URLForResource:@"main" withExtension:@"hbc"];
  RCTReactNativeFactory *factory = [[RCTReactNativeFactory alloc] initWithDelegate:delegate];
  self.scope = [[DialogKeyScope alloc] initWithFrame:window.bounds];
  self.scope.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  [window.rootViewController.view addSubview:self.scope];
  self.root = (RCTSurfaceHostingProxyRootView *)[factory.rootViewFactory viewWithModuleName:@"DialogFocus" initialProperties:@{@"phase": @"idle"} launchOptions:nil];
  self.root.frame = self.scope.bounds;
  [self.scope addSubview:self.root];
  [self.root layoutIfNeeded];
  RCTFabricSurface *surface = (RCTFabricSurface *)self.root.surface;
  [surface setSize:self.scope.bounds.size];

  if (![self show:@"trap"]) return;
  [self sample:@"initial"];
  if (![self key:@"type-a" usage:4 shift:NO] || ![self key:@"tab" usage:43 shift:NO] ||
      ![self key:@"tab-wrap" usage:43 shift:NO] ||
      ![self key:@"shift-tab-wrap" usage:43 shift:YES] || ![self key:@"shift-tab" usage:43 shift:YES] ||
      ![self key:@"type-b" usage:5 shift:NO]) return;
  if (![self show:@"activation"]) return;
  if (![self key:@"tab" usage:43 shift:NO] || ![self key:@"enter" usage:40 shift:NO]) return;
  // Also compare the native keyboard activation with a genuine stock Pressable touch.
  if (![self input:@"touch-button" usage:0 shift:NO tap:self.scope.stockButton]) return;
  UIFocusSystem *system = window.windowScene.focusSystem;
  if (system && self.scope.destination) {
    [system requestFocusUpdateToEnvironment:self.scope.destination];
    [system updateFocusIfNeeded];
    if (![self key:@"public-focus-request" usage:-1 shift:NO]) return;
  }
  if (system) {
    // Full Keyboard Access can retain editing focus across keyed Fabric remounts.
    // Keep its comparison to the initial cycle and the separate activation mount.
    [surface stop];
    return;
  }
  if (![self show:@"outside-control"]) return;
  UIView *outside = editor(self.root, @"outside-editor");
  BOOL movedOutside = [outside becomeFirstResponder];
  [self sample:movedOutside ? @"outside-focus-accepted" : @"outside-focus-denied"];
  if (![self key:@"tab-from-outside" usage:43 shift:NO]) return;

  if (![self show:@"disabled"]) return;
  [self sample:@"initial"];
  if (![self key:@"tab-skip-disabled" usage:43 shift:NO] || ![self key:@"enter-enabled" usage:40 shift:NO]) return;
  for (NSString *phase in @[@"key-canceled", @"press-canceled"]) {
    if (![self show:phase]) return;
    if (![self key:@"tab" usage:43 shift:NO] || ![self key:@"enter" usage:40 shift:NO]) return;
  }
  if (![self show:@"removed"]) return;
  [self sample:@"initial"];
  if (![self key:@"tab-without-button" usage:43 shift:NO] || ![self key:@"enter-without-button" usage:40 shift:NO]) return;

  if (![self show:@"nonmodal"]) return;
  [self sample:@"outside-initial"];
  if (![self key:@"type-a" usage:4 shift:NO] || ![self key:@"enter" usage:40 shift:NO] ||
      ![self key:@"type-b" usage:5 shift:NO] || ![self key:@"tab" usage:43 shift:NO] ||
      ![self key:@"shift-tab" usage:43 shift:YES]) return;
  [surface stop];
}
@end
