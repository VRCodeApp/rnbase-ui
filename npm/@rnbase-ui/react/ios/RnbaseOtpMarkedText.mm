#import <React/RCTBridgeModule.h>
#if __has_include(<cxxreact/ReactNativeVersion.h>)
#include <cxxreact/ReactNativeVersion.h>
#endif

#if !defined(RCT_REMOVE_LEGACY_MODULE_INTEROP) && defined(REACT_NATIVE_VERSION_MAJOR) && \
    REACT_NATIVE_VERSION_MAJOR == 0 && REACT_NATIVE_VERSION_MINOR == 88 && REACT_NATIVE_VERSION_PATCH == 1
#import <React/RCTComponentViewRegistry.h>
#import <React/RCTMountingManager.h>
#import <React/RCTScheduler.h>
#import <React/RCTSurfacePresenter.h>
#import <React/RCTTextInputComponentView.h>
#import <ReactCommon/RCTInteropTurboModule.h>
#import <ReactCommon/RCTTurboModule.h>
#import <react/renderer/components/textinput/TextInputEventEmitter.h>
#import <react/renderer/core/ShadowNodeFamily.h>

using namespace facebook::react;

// The pinned single-line Fabric view uses the same count in its stock change payload.
@interface RCTTextInputComponentView (RnbaseOtpEventCount)
- (TextInputEventEmitter::Metrics)_textInputMetrics;
@end

@interface RnbaseOtpEditorMarks : NSObject
@property (nonatomic, strong) NSMutableIndexSet *marked;
@property (nonatomic, strong) NSMutableIndexSet *finished;
@property (nonatomic) BOOL composing;
@end

@implementation RnbaseOtpEditorMarks
- (instancetype)init
{
  if ((self = [super init])) {
    _marked = [NSMutableIndexSet new];
    _finished = [NSMutableIndexSet new];
  }
  return self;
}
@end

// Interop modules registered at build time are created with a bare `new`, which never calls
// setSurfacePresenter:. A TurboModule is created through the host, which attaches it.
@interface RnbaseOtpMarkedText : NSObject <RCTBridgeModule, RCTTurboModule>
@end

@implementation RnbaseOtpMarkedText {
  __weak RCTSurfacePresenter *_presenter;
  __weak RCTScheduler *_scheduler;
  std::shared_ptr<EventListener> _listener;
  NSMutableDictionary<NSNumber *, RnbaseOtpEditorMarks *> *_editors;
  BOOL _invalidated;
}
RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return NO; }

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::ObjCInteropTurboModule>(params);
}

- (instancetype)init
{
  if ((self = [super init])) _editors = [NSMutableDictionary new];
  return self;
}

- (void)setSurfacePresenter:(id<RCTSurfacePresenterStub>)presenter
{
  if ([presenter isKindOfClass:RCTSurfacePresenter.class]) _presenter = (RCTSurfacePresenter *)presenter;
}

- (void)capture:(const RawEvent &)event
{
  if ((event.type != "topChange" && event.type != "topBlur") || !NSThread.isMainThread) return;
  auto family = event.shadowNodeFamily.lock();
  if (!family) return;
  NSNumber *tag = @(family->getTag());
  RnbaseOtpEditorMarks *editor;
  @synchronized (_editors) { editor = _editors[tag]; }
  if (!editor) return;
  if (event.type == "topBlur") {
    editor.composing = NO;
    return;
  }

  UIView *host = [_presenter.mountingManager.componentViewRegistry findComponentViewWithTag:tag.intValue];
  if (![host isKindOfClass:RCTTextInputComponentView.class] ||
      ![host respondsToSelector:@selector(_textInputMetrics)]) return;
  for (UIView *child in host.subviews) {
    if (![child isKindOfClass:UITextField.class]) continue;
    UITextField *field = (UITextField *)child;
    UITextRange *range = field.markedTextRange;
    BOOL marked = range != nil && !range.empty;
    if (!marked && !editor.composing) return;
    editor.composing = marked;
    // UIKit can finish, replace or start a mark again before JS handles the first change.
    // Capture its state while Fabric is dispatching the original non-coalesced event.
    int count = [(RCTTextInputComponentView *)host _textInputMetrics].eventCount;
    @synchronized (editor) {
      [(marked ? editor.marked : editor.finished) addIndex:count];
    }
    return;
  }
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(watch:(nonnull NSNumber *)tag)
{
  @synchronized (self) {
    RCTScheduler *scheduler = _presenter.scheduler;
    if (_invalidated || !scheduler) return @NO;
    if (_listener && _scheduler != scheduler) [self stopListening];
    if (!_listener) {
      __weak RnbaseOtpMarkedText *weakSelf = self;
      _listener = std::make_shared<EventListener>([weakSelf](const RawEvent &event) {
        [weakSelf capture:event];
        return false;
      });
      _scheduler = scheduler;
      [scheduler addEventListener:_listener];
    }
    @synchronized (_editors) { _editors[tag] = [RnbaseOtpEditorMarks new]; }
    return @YES;
  }
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(unwatch:(nonnull NSNumber *)tag)
{
  @synchronized (self) {
    BOOL empty;
    @synchronized (_editors) {
      [_editors removeObjectForKey:tag];
      empty = _editors.count == 0;
    }
    if (empty) [self stopListening];
  }
  return (id)kCFNull;
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(takePhase:(nonnull NSNumber *)tag count:(nonnull NSNumber *)count)
{
  if (count.longLongValue <= 0 || count.longLongValue > INT_MAX) return (id)kCFNull;
  RnbaseOtpEditorMarks *editor;
  @synchronized (_editors) { editor = _editors[tag]; }
  if (!editor) return (id)kCFNull;
  @synchronized (editor) {
    NSUInteger index = count.unsignedIntegerValue;
    NSString *phase = nil;
    if ([editor.marked containsIndex:index]) phase = @"marked";
    else if ([editor.finished containsIndex:index]) phase = @"finish";
    NSRange consumed = NSMakeRange(0, index + 1);
    [editor.marked removeIndexesInRange:consumed];
    [editor.finished removeIndexesInRange:consumed];
    return phase ?: (id)kCFNull;
  }
}

- (void)stopListening
{
  if (_listener) {
    [_scheduler removeEventListener:_listener];
    _listener.reset();
    _scheduler = nil;
  }
}

- (void)invalidate
{
  @synchronized (self) {
    _invalidated = YES;
    [self stopListening];
    @synchronized (_editors) { [_editors removeAllObjects]; }
  }
}

@end
#endif
