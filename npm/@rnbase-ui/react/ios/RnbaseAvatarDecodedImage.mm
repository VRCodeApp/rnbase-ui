#import <React/RCTBridgeModule.h>

#if __has_include(<cxxreact/ReactNativeVersion.h>)
#include <cxxreact/ReactNativeVersion.h>
#endif

#if !defined(RCT_REMOVE_LEGACY_MODULE_INTEROP) && defined(REACT_NATIVE_VERSION_MAJOR) && \
    REACT_NATIVE_VERSION_MAJOR == 0 && REACT_NATIVE_VERSION_MINOR == 88 && REACT_NATIVE_VERSION_PATCH == 1
#import <React/RCTComponentViewFactory.h>
#import <React/RCTImageComponentView.h>
#import <React/RCTImageLoader.h>

#include <react/renderer/components/image/ImageComponentDescriptor.h>
#include <react/renderer/imagemanager/RCTImagePrimitivesConversions.h>
#include <cmath>

using namespace facebook::react;

// These accessors belong to the pinned stock loader. They do not start a load.
@interface RCTImageLoader (RnbaseAvatarDecodedImage)
- (id<RCTImageCache>)imageCache;
- (id<RCTImageURLLoader>)imageURLLoaderForURL:(NSURL *)url;
@end

@interface RnbaseAvatarImageClaim : NSObject
@property (nonatomic, strong) UIImage *image;
@property (nonatomic, strong) NSURL *url;
@property (nonatomic, assign) CGSize size;
@property (nonatomic, assign) CGFloat scale;
@end

@implementation RnbaseAvatarImageClaim
@end

static NSCache<NSString *, RnbaseAvatarImageClaim *> *imageClaims()
{
  static NSCache<NSString *, RnbaseAvatarImageClaim *> *cache;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    cache = [NSCache new];
    cache.countLimit = 32;
    cache.totalCostLimit = 4 * 1024 * 1024;
    for (NSString *name in @[ UIApplicationDidReceiveMemoryWarningNotification,
                              UIApplicationWillResignActiveNotification ]) {
      [[NSNotificationCenter defaultCenter] addObserverForName:name
                                                        object:nil
                                                         queue:nil
                                                    usingBlock:^(__unused NSNotification *notification) {
        [cache removeAllObjects];
      }];
    }
  });
  return cache;
}

static NSString *claimDecodedImage(RCTImageLoader *loader, NSURL *url, CGSize size, CGFloat scale)
{
  if (!url.host.length || url.user != nil || url.password != nil ||
      !([url.scheme isEqualToString:@"http"] || [url.scheme isEqualToString:@"https"]) ||
      !(size.width > 0 && size.height > 0 && scale > 0) ||
      !std::isfinite(size.width) || !std::isfinite(size.height) || !std::isfinite(scale) ||
      [loader class] != RCTImageLoader.class || [loader imageURLLoaderForURL:url] != nil) {
    return nil;
  }
  id<RCTImageCache> cache = [loader imageCache];
  if ([cache class] != RCTImageCache.class) {
    return nil;
  }
  UIImage *image = [cache imageForUrl:url.absoluteString size:size scale:scale resizeMode:RCTResizeModeStretch];
  if (!image.CGImage || image.images != nil || [image conformsToProtocol:@protocol(RCTAnimatedImage)]) {
    return nil;
  }

  // Hold the drawable across React's render and Fabric mounting. Uncommitted
  // renders can abandon a claim, so bound its cost and expire unused tokens.
  auto claim = [RnbaseAvatarImageClaim new];
  claim.image = image;
  claim.url = url;
  claim.size = size;
  claim.scale = scale;
  NSString *token = [NSUUID UUID].UUIDString;
  [imageClaims() setObject:claim forKey:token cost:CGImageGetBytesPerRow(image.CGImage) * CGImageGetHeight(image.CGImage)];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    [imageClaims() removeObjectForKey:token];
  });
  return token;
}

namespace {
const char decodedImageName[] = "RnbaseAvatarDecodedImage";

// Use the stock Image shadow node, state, emitter and native view. This
// descriptor gives the opt-in view its own registration in Fabric.
class DecodedImageDescriptor final : public ConcreteComponentDescriptor<ImageShadowNode> {
 public:
  explicit DecodedImageDescriptor(const ComponentDescriptorParameters &parameters)
      : ConcreteComponentDescriptor(parameters),
        imageManager_(getManagerByName<ImageManager>(contextContainer_, ImageManagerKey))
  {}

  ComponentName getComponentName() const override { return decodedImageName; }
  ComponentHandle getComponentHandle() const override { return reinterpret_cast<ComponentHandle>(decodedImageName); }

 protected:
  void adopt(ShadowNode &node) const override
  {
    ConcreteComponentDescriptor::adopt(node);
    static_cast<ImageShadowNode &>(node).setImageManager(imageManager_);
  }

 private:
  const std::shared_ptr<ImageManager> imageManager_;
};
} // namespace

@interface RnbaseAvatarDecodedImageView : RCTImageComponentView
@end

@implementation RnbaseAvatarDecodedImageView {
  BOOL _claimMissed;
  BOOL _claimMissReported;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider
{
  return {reinterpret_cast<ComponentHandle>(decodedImageName),
          decodedImageName,
          nullptr,
          &concreteComponentDescriptorConstructor<DecodedImageDescriptor>};
}

- (void)updateState:(const State::Shared &)state oldState:(const State::Shared &)oldState
{
  if (!oldState && state) {
    const auto &props = static_cast<const ImageProps &>(*_props);
    const auto &source = static_cast<const ImageShadowNode::ConcreteState &>(*state).getData().getImageSource();
    // The stock Fabric iOS Image has no defaultSource drawing path. The
    // private host carries its one-use claim there without changing source.
    NSString *token = [NSString stringWithUTF8String:props.defaultSource.uri.c_str()];
    RnbaseAvatarImageClaim *claim = [imageClaims() objectForKey:token];
    [imageClaims() removeObjectForKey:token];
    if (claim && [claim.url isEqual:NSURLFromImageSource(source)] &&
        CGSizeEqualToSize(claim.size, CGSizeMake(source.size.width, source.size.height)) &&
        claim.scale == source.scale) {
      _imageView.image = claim.image;
    } else {
      _claimMissed = YES;
    }
  }
  [super updateState:state oldState:oldState];
}

- (void)finalizeUpdates:(RNComponentViewUpdateMask)updateMask
{
  [super finalizeUpdates:updateMask];
  if (!_claimMissed) return;
  if (_imageView.image != nil) {
    _imageView.isAccessibilityElement = static_cast<const ImageProps &>(*_props).accessible;
  } else {
    _imageView.isAccessibilityElement = NO;
  }
  if (!_claimMissReported && _eventEmitter) {
    _claimMissReported = YES;
    _eventEmitter->dispatchEvent("decodedClaimMiss");
  }
}

- (void)prepareForRecycle
{
  [super prepareForRecycle];
  _claimMissed = NO;
  _claimMissReported = NO;
}

@end

@interface RnbaseAvatarDecodedCache : NSObject <RCTBridgeModule>
@end

@implementation RnbaseAvatarDecodedCache

@synthesize moduleRegistry = _moduleRegistry;

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(claimNetworkImage:(NSString *)uri
                                      width:(double)width
                                      height:(double)height
                                      scale:(double)scale)
{
  RCTImageLoader *loader = [_moduleRegistry moduleForName:"ImageLoader" lazilyLoadIfNecessary:NO];
  NSString *token = claimDecodedImage(loader, [NSURL URLWithString:uri], CGSizeMake(width, height), scale);
  if (!token) {
    return (id)kCFNull;
  }
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    [[RCTComponentViewFactory currentComponentViewFactory] registerComponentViewClass:RnbaseAvatarDecodedImageView.class];
  });
  return token;
}

@end
#endif
