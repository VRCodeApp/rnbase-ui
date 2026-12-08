#import <React/RCTBridgeModule.h>
#import <TargetConditionals.h>
#if __has_include(<cxxreact/ReactNativeVersion.h>)
#include <cxxreact/ReactNativeVersion.h>
#endif

#if !TARGET_OS_TV && !defined(RCT_REMOVE_LEGACY_MODULE_INTEROP) && defined(REACT_NATIVE_VERSION_MAJOR) && \
    REACT_NATIVE_VERSION_MAJOR == 0 && REACT_NATIVE_VERSION_MINOR == 88 && REACT_NATIVE_VERSION_PATCH == 1
#import <React/RCTComponentViewRegistry.h>
#import <React/RCTMountingManager.h>
#import <React/RCTScheduler.h>
#import <React/RCTSurfacePresenter.h>
#import <React/RCTTextInputComponentView.h>
#import <ReactCommon/RCTInteropTurboModule.h>
#import <ReactCommon/RCTTurboModule.h>
#import <UIKit/UIKit.h>
#import <react/renderer/components/textinput/TextInputEventEmitter.h>
#import <react/renderer/core/ShadowNodeFamily.h>

using namespace facebook::react;

@interface RCTTextInputComponentView (RnbaseNumberFieldPasteMetrics)
- (TextInputEventEmitter::Metrics)_textInputMetrics;
@end

@interface RnbaseNumberPasteDelegate : NSObject <UITextPasteDelegate>
@property (nonatomic, weak) UITextField *field;
@property (nonatomic, weak) RCTTextInputComponentView *host;
@property (nonatomic, strong) NSMutableIndexSet *changes;
@property (nonatomic) BOOL performingPaste;
@end

@implementation RnbaseNumberPasteDelegate

- (UITextRange *)textPasteConfigurationSupporting:(id<UITextPasteConfigurationSupporting>)editor
                  performPasteOfAttributedString:(NSAttributedString *)attributedString
                                            toRange:(UITextRange *)range
{
  UITextField *field = self.field;
  id<UITextFieldDelegate> delegate = field.delegate;
  if (editor != field || !field.isFirstResponder || !field.enabled || !attributedString.length ||
      ![delegate respondsToSelector:@selector(textField:shouldChangeCharactersInRange:replacementString:)]) {
    return nil;
  }

  NSInteger start = [field offsetFromPosition:field.beginningOfDocument toPosition:range.start];
  NSInteger end = [field offsetFromPosition:field.beginningOfDocument toPosition:range.end];
  if (start < 0 || end < start || (NSUInteger)end > field.text.length) return nil;

  NSString *before = field.text;
  self.performingPaste = YES;
  @try {
    // UIKit gives this delegate ownership of the final insertion. Ask the stock
    // editor delegate first so RN still owns maxLength, including its truncation.
    if ([delegate textField:field
              shouldChangeCharactersInRange:NSMakeRange((NSUInteger)start, (NSUInteger)(end - start))
                          replacementString:attributedString.string]) {
      [field replaceRange:range withText:attributedString.string];
    }
    return [before isEqualToString:field.text] ? nil : field.selectedTextRange;
  } @finally {
    self.performingPaste = NO;
  }
}
@end

// Interop modules registered at build time are created with a bare `new`, which never calls
// setSurfacePresenter:. A TurboModule is created through the host, which attaches it.
@interface RnbaseNumberFieldPaste : NSObject <RCTBridgeModule, RCTTurboModule>
@end

@implementation RnbaseNumberFieldPaste {
  __weak RCTSurfacePresenter *_presenter;
  __weak RCTScheduler *_scheduler;
  std::shared_ptr<EventListener> _listener;
  NSMutableDictionary<NSNumber *, RnbaseNumberPasteDelegate *> *_editors;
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

- (void)bindEditor:(RnbaseNumberPasteDelegate *)editor tag:(NSNumber *)tag
{
  UIView *view = [_presenter.mountingManager.componentViewRegistry findComponentViewWithTag:tag.intValue];
  if (![view isKindOfClass:RCTTextInputComponentView.class] ||
      ![view respondsToSelector:@selector(_textInputMetrics)]) return;
  Class stockClass = NSClassFromString(@"RCTUITextField");
  for (UIView *child in view.subviews) {
    if (child.class != stockClass) continue;
    UITextField *field = (UITextField *)child;
    if (field.pasteDelegate != nil || field.allowsEditingTextAttributes) return;
    if (editor.field.pasteDelegate == editor) editor.field.pasteDelegate = nil;
    editor.field = field;
    editor.host = (RCTTextInputComponentView *)view;
    field.pasteDelegate = editor;
    return;
  }
}

- (void)observe:(const RawEvent &)event
{
  if (!NSThread.isMainThread || (event.type != "topFocus" && event.type != "topChange")) return;
  auto family = event.shadowNodeFamily.lock();
  if (!family) return;
  NSNumber *tag = @(family->getTag());
  @synchronized (_editors) {
    RnbaseNumberPasteDelegate *editor = _editors[tag];
    if (!editor || _invalidated) return;
    if (event.type == "topFocus") {
      [self bindEditor:editor tag:tag];
      return;
    }
    RCTTextInputComponentView *host = editor.host;
    UITextField *field = editor.field;
    if (!editor.performingPaste || !host || !field || host.tag != tag.integerValue ||
        field.pasteDelegate != editor || ![field isDescendantOfView:host]) return;
    int count = [host _textInputMetrics].eventCount;
    if (count > 0) [editor.changes addIndex:(NSUInteger)count];
  }
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(watch:(nonnull NSNumber *)tag)
{
  @synchronized (self) {
    RCTScheduler *scheduler = _presenter.scheduler;
    if (_invalidated || !scheduler) return @NO;

    if (_listener && _scheduler != scheduler) [self stopListening];
    if (!_listener) {
      __weak RnbaseNumberFieldPaste *weakSelf = self;
      _listener = std::make_shared<EventListener>([weakSelf](const RawEvent &event) {
        [weakSelf observe:event];
        return false;
      });
      _scheduler = scheduler;
      [scheduler addEventListener:_listener];
    }
    RnbaseNumberPasteDelegate *editor = [RnbaseNumberPasteDelegate new];
    editor.changes = [NSMutableIndexSet new];
    @synchronized (_editors) {
      if (_editors[tag]) return @YES;
      _editors[tag] = editor;
    }
    // A commit may not have mounted the host yet. The stock focus event retries
    // the binding before the editor handles the user's clipboard action.
    dispatch_async(dispatch_get_main_queue(), ^{
      @synchronized (self->_editors) {
        if (self->_editors[tag] == editor) [self bindEditor:editor tag:tag];
      }
    });
    return @YES;
  }
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(unwatch:(nonnull NSNumber *)tag)
{
  @synchronized (self) {
    RnbaseNumberPasteDelegate *editor;
    BOOL empty;
    @synchronized (_editors) {
      editor = _editors[tag];
      [_editors removeObjectForKey:tag];
      empty = _editors.count == 0;
    }
    if (empty) [self stopListening];
    dispatch_async(dispatch_get_main_queue(), ^{
      if (editor.field.pasteDelegate == editor) editor.field.pasteDelegate = nil;
    });
  }
  return (id)kCFNull;
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(takePaste:(nonnull NSNumber *)tag count:(nonnull NSNumber *)count)
{
  if (count.longLongValue <= 0 || count.longLongValue > INT_MAX) return @NO;
  @synchronized (_editors) {
    if (_invalidated) return @NO;
    NSMutableIndexSet *changes = _editors[tag].changes;
    NSUInteger index = count.unsignedIntegerValue;
    BOOL pasted = [changes containsIndex:index];
    [changes removeIndexesInRange:NSMakeRange(0, index + 1)];
    return @(pasted);
  }
}

- (void)stopListening
{
  if (!_listener) return;
  [_scheduler removeEventListener:_listener];
  _listener.reset();
  _scheduler = nil;
}

- (void)invalidate
{
  // The bridge can invalidate off the main queue. Stop exposing marks immediately.
  @synchronized (self) {
    [self stopListening];
    NSArray<RnbaseNumberPasteDelegate *> *editors;
    @synchronized (_editors) {
      _invalidated = YES;
      editors = _editors.allValues;
      [_editors removeAllObjects];
    }
    dispatch_async(dispatch_get_main_queue(), ^{
      for (RnbaseNumberPasteDelegate *editor in editors) {
        if (editor.field.pasteDelegate == editor) editor.field.pasteDelegate = nil;
      }
    });
  }
}

@end
#endif
