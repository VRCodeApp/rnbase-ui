#import <XCTest/XCTest.h>
#import <React/RCTHTTPRequestHandler.h>
#import <React/RCTImageLoaderWithAttributionProtocol.h>
#import <React/RCTNetworking.h>

#include <react/renderer/imagemanager/RCTImageManager.h>
#include <react/renderer/imagemanager/ImageRequest.h>

// Compile the package's candidate into this framework test bundle.
#include "RnbaseAvatarDecodedImage.mm"

@interface AvatarStockImage : RCTImageComponentView
@property (nonatomic, strong) XCTestExpectation *failed;
@end

@implementation AvatarStockImage
- (void)didReceiveFailure:(NSError *)error fromObserver:(const void *)observer
{
  [super didReceiveFailure:error fromObserver:observer];
  [self.failed fulfill];
}
@end

@interface AvatarModuleRegistry : RCTModuleRegistry
@property (nonatomic, strong) RCTNetworking *networking;
@property (nonatomic, strong) RCTImageLoader *imageLoader;
@end

@implementation AvatarModuleRegistry
- (id)moduleForName:(const char *)name lazilyLoadIfNecessary:(BOOL)load
{
  if (!strcmp(name, "Networking")) return self.networking;
  if (!strcmp(name, "ImageLoader")) return self.imageLoader;
  return [super moduleForName:name lazilyLoadIfNecessary:load];
}
@end

static ImageSource imageSource(NSURL *url)
{
  return {.type = ImageSource::Type::Remote,
          .uri = url.absoluteString.UTF8String,
          .scale = 3,
          .size = {.width = 96, .height = 96}};
}

static ImageShadowNode::ConcreteState::Shared imageState(ImageSource source, ImageRequest request)
{
  return std::make_shared<const ImageShadowNode::ConcreteState>(
      std::make_shared<const ImageState>(source, std::move(request), ImageRequestParams{}),
      ShadowNodeFamily::Weak{});
}

static void mount(UIView *parent,
                  RCTImageComponentView *view,
                  ImageShadowNode::ConcreteState::Shared state,
                  NSString *token)
{
  auto props = std::make_shared<ImageProps>();
  props->accessible = true;
  props->accessibilityLabel = "Jane Doe";
  props->accessibilityTraits = AccessibilityTraits::Image;
  props->resizeMode = ImageResizeMode::Cover;
  if (token) props->defaultSource.uri = token.UTF8String;

  LayoutMetrics layout;
  layout.frame = {{0, 0}, {96, 96}};
  layout.pointScaleFactor = 3;
  [view updateProps:props oldProps:nullptr];
  [view updateEventEmitter:std::make_shared<ImageEventEmitter>(nullptr, EventDispatcher::Weak{})];
  [view updateState:state oldState:nullptr];
  [view updateLayoutMetrics:layout oldLayoutMetrics:EmptyLayoutMetrics];
  [view finalizeUpdates:RNComponentViewUpdateMaskAll];
  [parent addSubview:view];
  [parent layoutIfNeeded];
}

static UIColor *sample(UIView *view, CGPoint point)
{
  uint8_t pixel[4]{};
  CGColorSpaceRef rgb = CGColorSpaceCreateDeviceRGB();
  CGContextRef context = CGBitmapContextCreate(pixel, 1, 1, 8, 4, rgb, kCGImageAlphaPremultipliedLast);
  CGContextTranslateCTM(context, -point.x, -point.y);
  [view.layer renderInContext:context];
  CGContextRelease(context);
  CGColorSpaceRelease(rgb);
  return [UIColor colorWithRed:pixel[0] / 255.0
                         green:pixel[1] / 255.0
                          blue:pixel[2] / 255.0
                         alpha:pixel[3] / 255.0];
}

@interface AvatarDecodedCacheTests : XCTestCase
@end

@implementation AvatarDecodedCacheTests

- (void)testStockImagePopulatesAnExactDecodedClaim
{
  AvatarModuleRegistry *registry = [AvatarModuleRegistry new];
  registry.networking = [[RCTNetworking alloc] initWithHandlersProvider:^NSArray<id<RCTURLRequestHandler>> *(
      __unused RCTModuleRegistry *modules) {
    return @[[RCTHTTPRequestHandler new]];
  }];
  [registry.networking setValue:dispatch_queue_create("rnbase.avatar.networking", DISPATCH_QUEUE_SERIAL)
                        forKey:@"methodQueue"];
  registry.imageLoader = [[RCTImageLoader alloc]
      initWithRedirectDelegate:nil
      loadersProvider:^NSArray<id<RCTImageURLLoader>> *(__unused RCTModuleRegistry *modules) { return @[]; }
      decodersProvider:^NSArray<id<RCTImageDataDecoder>> *(__unused RCTModuleRegistry *modules) { return @[]; }];
  registry.imageLoader.moduleRegistry = registry;

  NSString *origin = NSProcessInfo.processInfo.environment[@"RNBASE_AVATAR_CACHE_ORIGIN"];
  XCTAssertNotNil(origin);
  NSURL *baseURL = [NSURL URLWithString:origin];
  NSURL *url = [baseURL URLByAppendingPathComponent:@"alpha.png"];
  NSURL *missing = [baseURL URLByAppendingPathComponent:@"missing.png"];
  RCTImageManager *manager = [[RCTImageManager alloc]
      initWithImageLoader:(id<RCTImageLoaderWithAttributionProtocol>)registry.imageLoader];
  RnbaseAvatarDecodedCache *cacheModule = [RnbaseAvatarDecodedCache new];
  cacheModule.moduleRegistry = registry;
  XCTAssertEqual([cacheModule claimNetworkImage:url.absoluteString width:96 height:96 scale:3], (id)kCFNull);

  UIView *background = [[UIView alloc] initWithFrame:CGRectMake(0, 0, 96, 96)];
  background.backgroundColor = UIColor.whiteColor;
  RCTImageComponentView *stock = [RCTImageComponentView new];
  auto source = imageSource(url);
  mount(background, stock, imageState(source, [manager requestImage:source surfaceId:1]), nil);
  UIImageView *stockDrawable = (UIImageView *)stock.accessibilityElement;
  NSPredicate *loaded = [NSPredicate predicateWithBlock:^BOOL(__unused id view, __unused NSDictionary *bindings) {
    return stockDrawable.image != nil;
  }];
  [self expectationForPredicate:loaded evaluatedWithObject:stock handler:nil];
  [self waitForExpectationsWithTimeout:10 handler:nil];
  XCTAssertNotNil(stockDrawable.image);
  UIImage *cached = [[registry.imageLoader imageCache] imageForUrl:url.absoluteString
                                                            size:CGSizeMake(96, 96)
                                                           scale:3
                                                      resizeMode:RCTResizeModeStretch];
  XCTAssertEqual(cached, stockDrawable.image);

  id token = [cacheModule claimNetworkImage:url.absoluteString width:96 height:96 scale:3];
  XCTAssertTrue([token isKindOfClass:NSString.class]);
  XCTAssertEqual([cacheModule claimNetworkImage:url.absoluteString width:1 height:1 scale:3], (id)kCFNull);
  XCTAssertEqual([cacheModule claimNetworkImage:url.absoluteString width:96 height:96 scale:2], (id)kCFNull);
  XCTAssertEqual([cacheModule claimNetworkImage:missing.absoluteString width:96 height:96 scale:3], (id)kCFNull);
  if (![token isKindOfClass:NSString.class]) return;

  [stock removeFromSuperview];
  auto provider = [RnbaseAvatarDecodedImageView componentDescriptorProvider];
  auto viewDescriptor = [[RCTComponentViewFactory currentComponentViewFactory]
      createComponentViewWithComponentHandle:provider.handle];
  auto candidate = (RCTImageComponentView *)viewDescriptor.view;
  // Hold the ordinary stock response pending. The mounted host must have
  // pixels and accessibility in this transaction, before observer delivery.
  mount(background, candidate, imageState(source, ImageRequest(source, nullptr)), token);
  UIImageView *drawable = (UIImageView *)candidate.accessibilityElement;
  XCTAssertEqual(drawable.image, stockDrawable.image);
  XCTAssertTrue(drawable.isAccessibilityElement);
  XCTAssertEqualObjects(drawable.accessibilityLabel, @"Jane Doe");
  XCTAssertTrue((drawable.accessibilityTraits & UIAccessibilityTraitImage) != 0);
  CGFloat red, green, blue, alpha;
  [sample(background, CGPointMake(8, 48)) getRed:&red green:&green blue:&blue alpha:&alpha];
  XCTAssertGreaterThan(red, 0.95);
  XCTAssertGreaterThan(green, 0.95);
  XCTAssertGreaterThan(blue, 0.95);
  [sample(background, CGPointMake(86, 48)) getRed:&red green:&green blue:&blue alpha:&alpha];
  XCTAssertLessThan(red, 0.3);
  XCTAssertGreaterThan(blue, 0.7);

  // Also mount a live cache-only request through the real stock manager.
  auto cacheOnly = source;
  cacheOnly.cache = ImageSource::CacheStategy::OnlyIfCached;
  RCTImageComponentView *live = [RnbaseAvatarDecodedImageView new];
  mount(background, live, imageState(cacheOnly, [manager requestImage:cacheOnly surfaceId:1]),
      [cacheModule claimNetworkImage:url.absoluteString width:96 height:96 scale:3]);
  XCTAssertEqual(((UIImageView *)live.accessibilityElement).image, stockDrawable.image);

  // A token belongs to one mount and to the original decoded request.
  RCTImageComponentView *second = [RnbaseAvatarDecodedImageView new];
  mount(background, second, imageState(source, ImageRequest(source, nullptr)), token);
  XCTAssertNil(((UIImageView *)second.accessibilityElement).image);
  auto wrongSource = imageSource(missing);
  RCTImageComponentView *wrong = [RnbaseAvatarDecodedImageView new];
  mount(background, wrong, imageState(wrongSource, ImageRequest(wrongSource, nullptr)),
      [cacheModule claimNetworkImage:url.absoluteString width:96 height:96 scale:3]);
  XCTAssertNil(((UIImageView *)wrong.accessibilityElement).image);

  AvatarStockImage *failed = [AvatarStockImage new];
  failed.failed = [self expectationWithDescription:@"Real stock request reports the HTTP failure"];
  mount(background, failed, imageState(wrongSource, [manager requestImage:wrongSource surfaceId:1]), nil);
  [self waitForExpectationsWithTimeout:10 handler:nil];
  XCTAssertNil(((UIImageView *)failed.accessibilityElement).image);
  XCTAssertEqual([cacheModule claimNetworkImage:missing.absoluteString width:96 height:96 scale:3], (id)kCFNull);

  // The stock cache and unmounted claims both evict with a memory warning.
  id evicted = [cacheModule claimNetworkImage:url.absoluteString width:96 height:96 scale:3];
  [[NSNotificationCenter defaultCenter] postNotificationName:UIApplicationDidReceiveMemoryWarningNotification object:nil];
  XCTAssertEqual([cacheModule claimNetworkImage:url.absoluteString width:96 height:96 scale:3], (id)kCFNull);
  RCTImageComponentView *cleared = [RnbaseAvatarDecodedImageView new];
  mount(background, cleared, imageState(source, ImageRequest(source, nullptr)), evicted);
  XCTAssertNil(((UIImageView *)cleared.accessibilityElement).image);
  XCTAssertFalse(((UIImageView *)cleared.accessibilityElement).isAccessibilityElement);
}
@end
