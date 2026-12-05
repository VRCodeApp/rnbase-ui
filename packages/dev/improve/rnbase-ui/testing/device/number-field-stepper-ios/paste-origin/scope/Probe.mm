#import <React/RCTBridgeModule.h>
#import <React/RCTComponentViewRegistry.h>
#import <React/RCTMountingManager.h>
#import <React/RCTScheduler.h>
#import <React/RCTSurfacePresenter.h>
#import <React/RCTTextInputComponentView.h>
#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <react/renderer/components/textinput/TextInputEventEmitter.h>
#import <react/renderer/core/ShadowNodeFamily.h>

using namespace facebook::react;

@interface RCTTextInputComponentView (PasteProbeMetrics)
- (TextInputEventEmitter::Metrics)_textInputMetrics;
@end

static const char StateKey = 0;

@interface PasteProbeEditor : NSObject <UITextPasteDelegate>
@property (nonatomic, weak) UITextField *field;
@property (nonatomic) Class originalClass;
@property (nonatomic) NSUInteger actionDepth;
@property (nonatomic) NSUInteger providerDepth;
@property (nonatomic) NSUInteger combines;
@property (nonatomic) NSUInteger pendingCombine;
@property (nonatomic, strong) NSMutableArray<NSDictionary *> *trace;
@property (nonatomic, strong) NSMutableDictionary<NSNumber *, NSDictionary *> *changes;
@end

@implementation PasteProbeEditor
- (instancetype)init
{
  if ((self = [super init])) {
    _trace = [NSMutableArray new];
    _changes = [NSMutableDictionary new];
  }
  return self;
}

- (void)record:(NSString *)phase
{
  [_trace addObject:@{@"phase": phase, @"action": @(_actionDepth), @"providers": @(_providerDepth),
                     @"combine": @(_pendingCombine)}];
}

- (void)textPasteConfigurationSupporting:(id<UITextPasteConfigurationSupporting>)editor
                       transformPasteItem:(id<UITextPasteItem>)item
{
  [self record:@"transform"];
  [item setDefaultResult];
}

- (NSAttributedString *)textPasteConfigurationSupporting:(id<UITextPasteConfigurationSupporting>)editor
                           combineItemAttributedStrings:(NSArray<NSAttributedString *> *)strings
                                                forRange:(UITextRange *)range
{
  NSUInteger token = ++_combines;
  _pendingCombine = token;
  [self record:@"combine"];
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self.pendingCombine == token) {
      [self record:@"expire"];
      self.pendingCombine = 0;
    }
  });

  NSMutableAttributedString *combined = [NSMutableAttributedString new];
  for (NSAttributedString *string in strings) [combined appendAttributedString:string];
  return combined;
}
@end

static void ObserveAction(UITextField *field, SEL selector, id arg)
{
  PasteProbeEditor *editor = objc_getAssociatedObject(field, &StateKey);
  Class original = class_getSuperclass(object_getClass(field));
  auto perform = reinterpret_cast<void (*)(id, SEL, id)>(class_getMethodImplementation(original, selector));
  BOOL paste = selector == @selector(paste:);
  if (paste) editor.actionDepth++;
  else editor.providerDepth++;
  [editor record:paste ? @"paste-enter" : @"providers-enter"];
  @try {
    perform(field, selector, arg);
  } @finally {
    [editor record:paste ? @"paste-exit" : @"providers-exit"];
    if (paste) editor.actionDepth--;
    else editor.providerDepth--;
  }
}

static Class ObservedClass(Class original)
{
  NSString *name = [@"RnbasePasteProbe_" stringByAppendingString:NSStringFromClass(original)];
  Class subclass = NSClassFromString(name);
  if (subclass) return subclass;
  subclass = objc_allocateClassPair(original, name.UTF8String, 0);
  for (NSString *action in @[@"paste:", @"pasteItemProviders:"]) {
    SEL selector = NSSelectorFromString(action);
    Method inherited = class_getInstanceMethod(original, selector);
    if (inherited) class_addMethod(subclass, selector, (IMP)ObserveAction, method_getTypeEncoding(inherited));
  }
  objc_registerClassPair(subclass);
  return subclass;
}

static void Unwatch(PasteProbeEditor *editor)
{
  UITextField *field = editor.field;
  if (!field || objc_getAssociatedObject(field, &StateKey) != editor) return;
  if (field.pasteDelegate == editor) field.pasteDelegate = nil;
  if (class_getSuperclass(object_getClass(field)) == editor.originalClass) {
    object_setClass(field, editor.originalClass);
  }
  objc_setAssociatedObject(field, &StateKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}

@interface RnbaseNumberFieldPasteScope : NSObject <RCTBridgeModule>
@end

@implementation RnbaseNumberFieldPasteScope {
  __weak RCTSurfacePresenter *_presenter;
  __weak RCTScheduler *_scheduler;
  std::shared_ptr<EventListener> _listener;
  NSMutableDictionary<NSNumber *, PasteProbeEditor *> *_editors;
}

RCT_EXPORT_MODULE()
+ (BOOL)requiresMainQueueSetup { return NO; }

- (instancetype)init
{
  if ((self = [super init])) _editors = [NSMutableDictionary new];
  return self;
}

- (void)setSurfacePresenter:(id<RCTSurfacePresenterStub>)presenter
{
  if ([presenter isKindOfClass:RCTSurfacePresenter.class]) _presenter = (RCTSurfacePresenter *)presenter;
}

- (RCTTextInputComponentView *)host:(NSNumber *)tag
{
  UIView *view = [_presenter.mountingManager.componentViewRegistry findComponentViewWithTag:tag.intValue];
  return [view isKindOfClass:RCTTextInputComponentView.class] ? (RCTTextInputComponentView *)view : nil;
}

- (UITextField *)field:(NSNumber *)tag
{
  for (UIView *child in [self host:tag].subviews) {
    if ([child isKindOfClass:UITextField.class]) return (UITextField *)child;
  }
  return nil;
}

- (void)capture:(const RawEvent &)event
{
  if (event.type != "topChange" || !NSThread.isMainThread) return;
  auto family = event.shadowNodeFamily.lock();
  if (!family) return;
  NSNumber *tag = @(family->getTag());
  PasteProbeEditor *editor;
  @synchronized (_editors) { editor = _editors[tag]; }
  if (!editor) return;
  UITextField *field = [self field:tag];
  if (field != editor.field) return;
  int count = [[self host:tag] _textInputMetrics].eventCount;
  NSDictionary *origin = @{
    @"action": @(editor.actionDepth), @"providers": @(editor.providerDepth),
    @"combine": @(editor.pendingCombine),
    @"cached": [field valueForKey:@"textWasPasted"],
  };
  [editor record:@"change"];
  @synchronized (editor) { editor.changes[@(count)] = origin; }
  editor.pendingCombine = 0;
}

RCT_EXPORT_METHOD(watch:(nonnull NSNumber *)tag mode:(NSString *)mode
                  resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    UITextField *field = [self field:tag];
    RCTScheduler *scheduler = self->_presenter.scheduler;
    if (!field || !scheduler || field.pasteDelegate || objc_getAssociatedObject(field, &StateKey)) {
      resolve(@NO);
      return;
    }
    if (!self->_listener) {
      __weak RnbaseNumberFieldPasteScope *weakSelf = self;
      self->_listener = std::make_shared<EventListener>([weakSelf](const RawEvent &event) {
        [weakSelf capture:event];
        return false;
      });
      self->_scheduler = scheduler;
      [scheduler addEventListener:self->_listener];
    }
    PasteProbeEditor *editor = [PasteProbeEditor new];
    editor.field = field;
    editor.originalClass = object_getClass(field);
    @synchronized (self->_editors) { self->_editors[tag] = editor; }
    objc_setAssociatedObject(field, &StateKey, editor, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    object_setClass(field, ObservedClass(editor.originalClass));
    if ([mode isEqualToString:@"combine"]) field.pasteDelegate = editor;
    resolve(@YES);
  });
}

RCT_EXPORT_METHOD(unwatch:(nonnull NSNumber *)tag
                  resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    PasteProbeEditor *editor;
    @synchronized (self->_editors) {
      editor = self->_editors[tag];
      [self->_editors removeObjectForKey:tag];
    }
    Unwatch(editor);
    resolve(@(editor != nil));
  });
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(take:(nonnull NSNumber *)tag count:(nonnull NSNumber *)count)
{
  PasteProbeEditor *editor;
  @synchronized (_editors) { editor = _editors[tag]; }
  if (!editor) return (id)kCFNull;
  @synchronized (editor) {
    NSDictionary *origin = editor.changes[count];
    [editor.changes removeObjectForKey:count];
    return origin ?: (id)kCFNull;
  }
}

RCT_EXPORT_METHOD(snapshot:(nonnull NSNumber *)tag
                  resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    UITextField *field = [self field:tag];
    if (!field) { resolve((id)kCFNull); return; }
    PasteProbeEditor *editor = objc_getAssociatedObject(field, &StateKey);
    UITextRange *range = field.selectedTextRange;
    SEL perform = @selector(textPasteConfigurationSupporting:performPasteOfAttributedString:toRange:);
    resolve(@{
      @"kind": NSStringFromClass(object_getClass(field)), @"focused": @(field.isFirstResponder),
      @"text": field.text ?: @"", @"delegate": @(field.pasteDelegate != nil),
      @"defaultPerformer": @([field respondsToSelector:perform]),
      @"start": @(range ? [field offsetFromPosition:field.beginningOfDocument toPosition:range.start] : -1),
      @"end": @(range ? [field offsetFromPosition:field.beginningOfDocument toPosition:range.end] : -1),
      @"trace": editor ? [editor.trace copy] : @[],
    });
  });
}

- (void)invalidate
{
  [_scheduler removeEventListener:_listener];
  _listener.reset();
  dispatch_async(dispatch_get_main_queue(), ^{
    @synchronized (self->_editors) {
      for (PasteProbeEditor *editor in self->_editors.allValues) Unwatch(editor);
      [self->_editors removeAllObjects];
    }
  });
}

@end
