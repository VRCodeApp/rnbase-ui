#import <XCTest/XCTest.h>
#import <React/RCTDefaultReactNativeFactoryDelegate.h>
#import <React/RCTFabricSurface.h>
#import <React/RCTImageComponentView.h>
#import <React/RCTImageLoader.h>
#import <React/RCTReactNativeFactory.h>
#import <React/RCTRootViewFactory.h>
#import <React/RCTSurfaceHostingProxyRootView.h>
#import <React/RCTSurfacePresenter.h>
#import <React/RCTSurfaceView.h>
#import <React/RCTUtils.h>
#import <ReactCommon/RCTHost.h>

@interface RCTImageLoader (AvatarCacheTest)
- (id<RCTImageCache>)imageCache;
@end

@interface AvatarFabricDelegate : RCTDefaultReactNativeFactoryDelegate
@property (nonatomic, strong) NSURL *fixtureURL;
@end

@implementation AvatarFabricDelegate
- (NSURL *)bundleURL
{
  return self.fixtureURL;
}
@end

static UIView *findView(UIView *view, NSString *identifier)
{
  if ([view.accessibilityIdentifier isEqualToString:identifier]) {
    return view;
  }
  if ([view isKindOfClass:RCTImageComponentView.class] &&
      [((UIView *)[(RCTImageComponentView *)view accessibilityElement]).accessibilityIdentifier isEqualToString:identifier]) {
    return view;
  }
  for (UIView *child in view.subviews) {
    UIView *match = findView(child, identifier);
    if (match) {
      return match;
    }
  }
  return nil;
}

static NSString *pixel(UIView *view, CGPoint point)
{
  uint8_t rgba[4]{};
  CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGContextRef context = CGBitmapContextCreate(rgba, 1, 1, 8, 4, rgb, kCGImageAlphaPremultipliedLast);
  CGContextTranslateCTM(context, -point.x, -point.y);
  [view.layer renderInContext:context];
  CGContextRelease(context);
  CGColorSpaceRelease(rgb);
  return [NSString stringWithFormat:@"%02x%02x%02x%02x", rgba[0], rgba[1], rgba[2], rgba[3]];
}

static BOOL exposesImage(UIImageView *drawable)
{
  if (!drawable.isAccessibilityElement) return NO;
  for (UIView *view = drawable; view; view = view.superview) {
    if (view.hidden || view.alpha < 0.01 || view.accessibilityElementsHidden) return NO;
  }
  return YES;
}

static UIWindow *keyWindow()
{
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if ([scene isKindOfClass:UIWindowScene.class]) {
      UIWindow *window = ((UIWindowScene *)scene).keyWindow;
      if (window) return window;
    }
  }
  return nil;
}

@interface AvatarFabricObserver : NSObject <RCTSurfacePresenterObserver>
@property (nonatomic, weak) RCTFabricSurface *surface;
@property (nonatomic, copy) NSString *phase;
@property (nonatomic, strong) NSMutableArray<NSDictionary *> *samples;
@property (nonatomic, strong) XCTestExpectation *nextMount;
@end

@implementation AvatarFabricObserver
- (void)didMountComponentsWithRootTag:(NSInteger)rootTag
{
  if (rootTag != self.surface.rootTag || self.phase == nil) {
    return;
  }
  UIView *root = self.surface.view;
  UIView *tile = findView(root, self.phase);
  if (!tile) {
    return;
  }
  id selected = findView(root, @"avatar-image") ?: findView(root, @"stock-image");
  RCTImageComponentView *image = [selected isKindOfClass:RCTImageComponentView.class] ? selected : nil;
  UIImageView *drawable = (UIImageView *)image.accessibilityElement;
  NSDictionary *sample = @{
    @"phase": self.phase,
    @"time": @(CACurrentMediaTime()),
    @"left": pixel(root, [tile convertPoint:CGPointMake(8, 48) toView:root]),
    @"right": pixel(root, [tile convertPoint:CGPointMake(86, 48) toView:root]),
    @"marker": pixel(root, [tile convertPoint:CGPointMake(104, 48) toView:root]),
    @"phaseColor": pixel(root, [tile convertPoint:CGPointMake(104, 8) toView:root]),
    @"mounted": @(findView(root, @"avatar-mounted") != nil),
    @"fallback": @(findView(root, @"avatar-fallback") != nil),
    @"stockLoaded": @(findView(root, @"stock-loaded") != nil),
    @"load": @(findView(root, @"load") != nil),
    @"error": @(findView(root, @"error") != nil),
    @"viewClass": image ? NSStringFromClass(image.class) : @"",
    @"drawable": @(drawable.image != nil),
    @"label": drawable.accessibilityLabel ?: @"",
    @"accessible": @(drawable.isAccessibilityElement),
    @"exposed": @(exposesImage(drawable)),
    @"imageWidth": @(image.bounds.size.width),
    @"imageHeight": @(image.bounds.size.height),
    @"imageTrait": @((drawable.accessibilityTraits & UIAccessibilityTraitImage) != 0),
    @"window": @(tile.window != nil),
  };
  [self.samples addObject:sample];
  NSData *json = [NSJSONSerialization dataWithJSONObject:sample options:NSJSONWritingSortedKeys error:nil];
  fprintf(stdout, "AVATAR_FABRIC %s\n", [[[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding] UTF8String]);
  fflush(stdout);
  [self.nextMount fulfill];
  self.nextMount = nil;
}
@end

@interface AvatarDisplayTicks : NSObject
@property (nonatomic, strong) XCTestExpectation *elapsed;
@property (nonatomic, assign) NSUInteger remaining;
@end

@implementation AvatarDisplayTicks
- (void)tick:(CADisplayLink *)link
{
  if (--self.remaining == 0) {
    [self.elapsed fulfill];
    [link invalidate];
  }
}
@end

@interface AvatarFabricCacheTests : XCTestCase
@property (nonatomic, strong) RCTSurfaceHostingProxyRootView *root;
@property (nonatomic, strong) AvatarFabricObserver *observer;
@end

@implementation AvatarFabricCacheTests
- (void)show:(NSString *)phase uri:(NSString *)uri cache:(NSString *)cache
{
  self.observer.phase = phase;
  [self.observer.samples removeAllObjects];
  self.root.appProperties = @{@"phase": phase, @"uri": uri ?: @"", @"cache": cache ?: @"default"};
}

- (BOOL)waitForSample:(NSString *)key
{
  NSPredicate *predicate = [NSPredicate predicateWithBlock:^BOOL(__unused id object, __unused NSDictionary *bindings) {
    return key ? [self.observer.samples.lastObject[key] boolValue] : self.observer.samples.count > 0;
  }];
  XCTestExpectation *expectation = [[XCTNSPredicateExpectation alloc] initWithPredicate:predicate object:nil];
  XCTWaiterResult result = [XCTWaiter waitForExpectations:@[expectation] timeout:8];
  XCTAssertEqual(result, XCTWaiterResultCompleted, @"%@ did not reach %@: %@",
      self.observer.phase, key ?: @"first mount", self.observer.samples);
  return result == XCTWaiterResultCompleted;
}

- (void)assertFallback
{
  NSDictionary *first = self.observer.samples.firstObject;
  XCTAssertEqualObjects(first[@"mounted"], @YES);
  XCTAssertEqualObjects(first[@"marker"], @"00ff00ff");
  XCTAssertEqualObjects(first[@"fallback"], @YES);
  XCTAssertEqualObjects(first[@"left"], @"ff0099ff");
  XCTAssertEqualObjects(first[@"right"], @"ff0099ff");
  XCTAssertEqualObjects(first[@"exposed"], @NO);
}

- (void)assertWarmMount:(NSString *)phase
{
  NSDictionary *first = self.observer.samples.firstObject;
  XCTAssertEqualObjects(first[@"mounted"], @YES);
  XCTAssertEqualObjects(first[@"marker"], @"00ff00ff");
  XCTAssertEqualObjects(first[@"viewClass"], @"RnbaseAvatarDecodedImageView");
  XCTAssertEqualObjects(first[@"fallback"], @NO);
  XCTAssertEqualObjects(first[@"drawable"], @YES);
  XCTAssertEqualObjects(first[@"left"], @"ffffffff");
  XCTAssertEqualObjects(first[@"right"], @"2563ebff");
  XCTAssertEqualObjects(first[@"label"], phase);
  XCTAssertEqualObjects(first[@"imageTrait"], @YES);
  XCTAssertEqualObjects(first[@"accessible"], @YES);
  XCTAssertEqualObjects(first[@"exposed"], @YES);
  XCTAssertEqualObjects(first[@"imageWidth"], @96);
  XCTAssertEqualObjects(first[@"imageHeight"], @96);
  XCTAssertEqualObjects(first[@"load"], @NO);
  for (NSDictionary *sample in self.observer.samples) {
    XCTAssertEqualObjects(sample[@"fallback"], @NO);
  }
}

- (void)testPackedAvatarFirstFabricTransaction
{
  NSString *origin = NSProcessInfo.processInfo.environment[@"RNBASE_AVATAR_CACHE_ORIGIN"];
  NSString *fixturePath = [NSBundle bundleForClass:self.class].resourcePath;
  XCTAssertNotNil(origin);
  if (!origin) {
    return;
  }
  AvatarFabricDelegate *delegate = [AvatarFabricDelegate new];
  delegate.fixtureURL = [NSURL fileURLWithPath:[fixturePath stringByAppendingPathComponent:@"main.hbc"]];
  RCTReactNativeFactory *factory = [[RCTReactNativeFactory alloc] initWithDelegate:delegate];
  self.root = (RCTSurfaceHostingProxyRootView *)[factory.rootViewFactory
      viewWithModuleName:@"AvatarFabricCache" initialProperties:@{@"phase": @"idle"} launchOptions:nil];
  UIWindow *window = keyWindow();
  if (NSProcessInfo.processInfo.environment[@"RNBASE_AVATAR_HOSTED"]) {
    XCTAssertNotNil(window);
  }
  self.root.frame = CGRectMake(window ? 40 : 0, window ? 120 : 0, 112, 96);
  [window.rootViewController.view addSubview:self.root];
  if (window) {
    CGPoint originInWindow = [self.root convertPoint:CGPointZero toView:window];
    fprintf(stdout, "AVATAR_SURFACE {\"x\":%g,\"y\":%g,\"scale\":%g}\n",
        originInWindow.x, originInWindow.y, window.windowScene.screen.scale);
  }
  [self.root layoutIfNeeded];
  RCTHost *host = factory.rootViewFactory.reactHost;
  RCTFabricSurface *surface = (RCTFabricSurface *)self.root.surface;
  [surface setSize:self.root.bounds.size];
  self.observer = [AvatarFabricObserver new];
  self.observer.surface = surface;
  self.observer.samples = [NSMutableArray new];
  [host.surfacePresenter addObserver:self.observer];

  [self show:@"ready" uri:nil cache:nil];
  if (![self waitForSample:nil]) return;

  // Capture a single pink Fabric commit, then give the hosted display two
  // ticks to sample it before issuing the blue commit.
  XCTestExpectation *pulse = [self expectationWithDescription:@"Pink calibration mount"];
  self.observer.nextMount = pulse;
  [self show:@"pulse" uri:nil cache:nil];
  [self waitForExpectations:@[pulse] timeout:8];
  XCTAssertEqualObjects(self.observer.samples.firstObject[@"right"], @"ff0099ff");
  if (window) {
    AvatarDisplayTicks *ticks = [AvatarDisplayTicks new];
    ticks.remaining = 2;
    ticks.elapsed = [self expectationWithDescription:@"Calibration display ticks"];
    CADisplayLink *link = [CADisplayLink displayLinkWithTarget:ticks selector:@selector(tick:)];
    [link addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes];
    [self waitForExpectations:@[ticks.elapsed] timeout:2];
    [link invalidate];
  }
  [self show:@"pulse-end" uri:nil cache:nil];
  if (![self waitForSample:nil]) return;
  XCTAssertEqualObjects(self.observer.samples.firstObject[@"right"], @"0044ffff");

  RCTImageLoader *loader = [host.moduleRegistry moduleForName:"ImageLoader"];
  XCTAssertEqual(loader.class, RCTImageLoader.class);
  NSString *warm = [origin stringByAppendingString:@"/alpha.png"];
  UIImage *(^cached)(NSString *) = ^UIImage *(NSString *uri) {
    return [[loader imageCache] imageForUrl:uri
                                       size:CGSizeMake(96, 96)
                                      scale:RCTScreenScale()
                                 resizeMode:RCTResizeModeStretch];
  };
  XCTAssertNil(cached(warm));
  [self show:@"warm" uri:warm cache:nil];
  if (![self waitForSample:@"stockLoaded"]) return;
  RCTImageComponentView *stock = (RCTImageComponentView *)findView(surface.view, @"stock-image");
  UIImage *seed = ((UIImageView *)stock.accessibilityElement).image;
  XCTAssertNotNil(seed);
  XCTAssertEqual(cached(warm), seed);

  [self show:@"warm-default" uri:warm cache:nil];
  if (![self waitForSample:@"load"]) return;
  [self assertWarmMount:@"warm-default"];

  // Start a fresh Avatar instance for the second warm control.
  [self show:@"idle" uri:nil cache:nil];
  if (![self waitForSample:nil]) return;
  [self show:@"warm-cache-only" uri:warm cache:@"only-if-cached"];
  if (![self waitForSample:@"load"]) return;
  [self assertWarmMount:@"warm-cache-only"];

  // Change the URI on the existing Avatar instance.
  NSString *changed = [origin stringByAppendingString:@"/changed.png"];
  XCTAssertNil(cached(changed));
  [self show:@"changed" uri:changed cache:nil];
  if (![self waitForSample:@"load"]) return;
  [self assertFallback];

  [self show:@"idle" uri:nil cache:nil];
  if (![self waitForSample:nil]) return;
  [self show:@"cold" uri:[origin stringByAppendingString:@"/cold.png"] cache:nil];
  if (![self waitForSample:@"load"]) return;
  [self assertFallback];

  [self show:@"idle" uri:nil cache:nil];
  if (![self waitForSample:nil]) return;
  [self show:@"404" uri:[origin stringByAppendingString:@"/missing.png"] cache:nil];
  if (![self waitForSample:@"error"]) return;
  [self assertFallback];
  XCTAssertEqualObjects(self.observer.samples.lastObject[@"fallback"], @YES);
  XCTAssertEqualObjects(self.observer.samples.lastObject[@"accessible"], @NO);

  [self show:@"idle" uri:nil cache:nil];
  if (![self waitForSample:nil]) return;
  XCTAssertNotNil(cached(warm));
  [[NSNotificationCenter defaultCenter] postNotificationName:UIApplicationDidReceiveMemoryWarningNotification object:nil];
  XCTAssertNil(cached(warm));
  [self show:@"evicted" uri:warm cache:@"only-if-cached"];
  if (![self waitForSample:@"load"]) return;
  // Disk/HTTP still has the data, so a stock reload can satisfy cache-only
  // without a claim or a painted fallback.
  XCTAssertEqualObjects(self.observer.samples.firstObject[@"viewClass"], @"RCTImageComponentView");
  XCTAssertEqualObjects(self.observer.samples.lastObject[@"exposed"], @YES);

  // Repeat with a URI warmed only by stock Image. The Avatar warm hint is
  // absent, so the cache-only request takes the normal stock fallback path.
  [self show:@"idle" uri:nil cache:nil];
  if (![self waitForSample:nil]) return;
  NSString *rawOnly = [origin stringByAppendingString:@"/evicted-raw.png"];
  [self show:@"warm" uri:rawOnly cache:nil];
  if (![self waitForSample:@"stockLoaded"]) return;
  XCTAssertNotNil(cached(rawOnly));
  [[NSNotificationCenter defaultCenter] postNotificationName:UIApplicationDidReceiveMemoryWarningNotification object:nil];
  XCTAssertNil(cached(rawOnly));
  [self show:@"evicted-raw" uri:rawOnly cache:@"only-if-cached"];
  if (![self waitForSample:@"load"]) return;
  [self assertFallback];
  XCTAssertEqualObjects(self.observer.samples.lastObject[@"exposed"], @YES);
  [host.surfacePresenter removeObserver:self.observer];
  [surface stop];
}
@end
