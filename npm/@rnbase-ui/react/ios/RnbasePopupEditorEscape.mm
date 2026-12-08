#import <React/RCTBridgeModule.h>

#if __has_include(<cxxreact/ReactNativeVersion.h>)
#include <cxxreact/ReactNativeVersion.h>
#endif

#if !defined(RCT_REMOVE_LEGACY_MODULE_INTEROP) && defined(REACT_NATIVE_VERSION_MAJOR) && \
    REACT_NATIVE_VERSION_MAJOR == 0 && REACT_NATIVE_VERSION_MINOR == 88 && REACT_NATIVE_VERSION_PATCH == 1
#import <React/RCTComponentViewFactory.h>
#import <React/RCTComponentViewRegistry.h>
#import <React/RCTMountingManager.h>
#import <React/RCTScheduler.h>
#import <React/RCTSurfacePresenter.h>
#import <React/RCTTextInputComponentView.h>
#import <React/RCTViewComponentView.h>
#import <ReactCommon/RCTInteropTurboModule.h>
#import <ReactCommon/RCTTurboModule.h>
#import <objc/runtime.h>

#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>
#include <react/renderer/uimanager/UIManager.h>

using namespace facebook::react;

namespace {
const char scopeName[] = "RnbasePopupEditorEscapeScope";

struct EscapeScopeProps final : ViewProps {
  using ViewProps::ViewProps;
};

class EscapeScopeShadowNode final : public ConcreteViewShadowNode<scopeName, EscapeScopeProps> {
 public:
  EscapeScopeShadowNode(const ShadowNodeFragment &fragment, const ShadowNodeFamily::Shared &family,
                        ShadowNodeTraits traits)
      : ConcreteViewShadowNode(fragment, family, traits)
  {
    traits_.unset(ShadowNodeTraits::ForceFlattenView);
  }

  EscapeScopeShadowNode(const ShadowNode &source, const ShadowNodeFragment &fragment)
      : ConcreteViewShadowNode(source, fragment)
  {
    traits_.unset(ShadowNodeTraits::ForceFlattenView);
  }
};

using EscapeScopeDescriptor = ConcreteComponentDescriptor<EscapeScopeShadowNode>;

NSMapTable<NSString *, RCTSurfacePresenter *> *presenters()
{
  static NSMapTable<NSString *, RCTSurfacePresenter *> *table;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    table = [NSMapTable strongToWeakObjectsMapTable];
  });
  return table;
}

UIView<UITextInput> *focusedEditor(UIView *root)
{
  if (root.isFirstResponder && [root conformsToProtocol:@protocol(UITextInput)]) {
    return (UIView<UITextInput> *)root;
  }
  for (UIView *child in root.subviews) {
    if (UIView<UITextInput> *editor = focusedEditor(child)) return editor;
  }
  return nil;
}

BOOL hasUnmarkedEditor(UIView *root)
{
  UIView<UITextInput> *editor = focusedEditor(root);
  UITextRange *mark = editor.markedTextRange;
  return editor != nil && (mark == nil || mark.empty);
}

NSArray<UIKeyCommand *> *editorCommands(NSArray<UIKeyCommand *> *ancestors)
{
  UIKeyCommand *escape = [UIKeyCommand keyCommandWithInput:UIKeyInputEscape
                                            modifierFlags:0
                                                   action:NSSelectorFromString(@"handleEditorEscape:")];
  escape.wantsPriorityOverSystemBehavior = YES;
  return [ancestors ?: @[] arrayByAddingObject:escape];
}

// UIKit would otherwise insert a tab character into the editor.
NSArray<UIKeyCommand *> *tabCommands(NSArray<UIKeyCommand *> *commands, SEL action)
{
  NSMutableArray<UIKeyCommand *> *result = [commands mutableCopy];
  for (NSNumber *flags in @[@0, @(UIKeyModifierShift)]) {
    UIKeyCommand *command = [UIKeyCommand keyCommandWithInput:@"\t" modifierFlags:flags.integerValue action:action];
    command.wantsPriorityOverSystemBehavior = YES;
    [result addObject:command];
  }
  return result;
}

void sendEditorKey(RCTTextInputComponentView *host, NSString *token, UIKeyCommand *command, bool trap = false)
{
  if (!host) return;
  const bool down = [command.input isEqualToString:UIKeyInputDownArrow];
  const bool up = [command.input isEqualToString:UIKeyInputUpArrow];
  const bool tab = [command.input isEqualToString:@"\t"];
  const bool shift = tab && command.modifierFlags == UIKeyModifierShift;
  if (command.modifierFlags != 0 && !shift) return;
  if (!up && !down && !tab && ![command.input isEqualToString:UIKeyInputEscape]) return;
  RCTSurfacePresenter *presenter;
  @synchronized (presenters()) { presenter = [presenters() objectForKey:token]; }
  RCTScheduler *scheduler = presenter.scheduler;
  if (!scheduler || [presenter.mountingManager.componentViewRegistry
      findComponentViewWithTag:host.tag] != host) return;
  const auto node = scheduler.uiManager->findShadowNodeByTag_DEPRECATED((Tag)host.tag);
  if (!node || !node->getEventEmitter()) return;

  if (tab && trap) {
    // A focus trap moves focus from a bubbling keyDown, which the editor's callers can cancel.
    node->getEventEmitter()->dispatchEvent("keyDown", folly::dynamic::object
        ("target", host.tag)("key", "Tab")("code", "Tab")("shiftKey", shift)("isComposing", false),
        RawEvent::Category::Discrete);
    return;
  }

  if (up || down || tab) {
    // The stock editor's keyPress path runs caller cancellation before navigation.
    node->getEventEmitter()->dispatchEvent("keyPress", folly::dynamic::object
        ("target", host.tag)("key", tab ? "Tab" : up ? "ArrowUp" : "ArrowDown")
        ("shiftKey", shift)("rnbasePopupEditorTab", tab), RawEvent::Category::Discrete);
    return;
  }

  // Target the stock TextInput so its React handlers run before popup dismissal.
  // Keep this separate from UIKit's accessibility Escape and text input events.
  node->getEventEmitter()->dispatchEvent("keyDown", folly::dynamic::object
      ("target", host.tag)("key", "Escape")("code", "Escape")("isComposing", false)
      ("rnbasePopupEditorEscape", true), RawEvent::Category::Discrete);
}
} // namespace

@interface RnbasePopupEditorEscapeScopeView : RCTViewComponentView
@end

@implementation RnbasePopupEditorEscapeScopeView

+ (ComponentDescriptorProvider)componentDescriptorProvider
{
  return concreteComponentDescriptorProvider<EscapeScopeDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    _props = EscapeScopeShadowNode::defaultSharedProps();
  }
  return self;
}

// Yoga positions our children relative to the surrounding layout box.
// Give UIKit that same coordinate space for accessibility and hit testing.
- (void)syncResponderFrame
{
  if (UIView *parent = self.superview) {
    self.frame = (CGRect){CGPointZero, parent.bounds.size};
  }
}

- (void)didMoveToSuperview
{
  [super didMoveToSuperview];
  self.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  [self syncResponderFrame];
}

- (void)updateLayoutMetrics:(const LayoutMetrics &)layoutMetrics
           oldLayoutMetrics:(const LayoutMetrics &)oldLayoutMetrics
{
  [super updateLayoutMetrics:layoutMetrics oldLayoutMetrics:oldLayoutMetrics];
  [self syncResponderFrame];
}

- (UIView *)hitTest:(CGPoint)point withEvent:(UIEvent *)event
{
  if (self.hidden || !self.userInteractionEnabled || self.alpha < 0.01) return nil;
  for (UIView *child in self.subviews.reverseObjectEnumerator) {
    UIView *hit = [child hitTest:[child convertPoint:point fromView:self] withEvent:event];
    if (hit) return hit;
  }
  return nil;
}

- (RCTTextInputComponentView *)editorHost
{
  if (self.nativeId.length == 0 || !self.window) return nil;
  UIView<UITextInput> *editor = focusedEditor(self);
  UITextRange *mark = editor.markedTextRange;
  if (mark && !mark.empty) return nil;
  for (UIView *view = editor.superview; view && view != self; view = view.superview) {
    if ([view isKindOfClass:RCTTextInputComponentView.class]) {
      return (RCTTextInputComponentView *)view;
    }
  }
  return nil;
}

// JavaScript marks the native ID of a scope whose popup traps focus.
- (BOOL)trapsTab
{
  return [self.nativeId hasSuffix:@"|trap"];
}

- (NSString *)presenterToken
{
  return [self.nativeId componentsSeparatedByString:@"|"].firstObject;
}

- (NSArray<UIKeyCommand *> *)keyCommands
{
  if (![self editorHost]) return [super keyCommands];
  NSArray<UIKeyCommand *> *commands = editorCommands([super keyCommands]);
  return [self trapsTab] ? tabCommands(commands, @selector(handleTrapTab:)) : commands;
}

- (BOOL)canPerformAction:(SEL)action withSender:(id)sender
{
  if (action == @selector(handleEditorEscape:)) return [self editorHost] != nil;
  if (action == @selector(handleTrapTab:)) return [self trapsTab] && [self editorHost] != nil;
  return [super canPerformAction:action withSender:sender];
}

- (void)handleEditorEscape:(UIKeyCommand *)command
{
  sendEditorKey([self editorHost], [self presenterToken], command);
}

- (void)handleTrapTab:(UIKeyCommand *)command
{
  sendEditorKey([self editorHost], [self presenterToken], command, true);
}

@end

// An external Combobox editor has caller-owned Yoga layout. Attach the command
// to its existing Fabric host for the active scope, without wrapping or
// changing the UIKit field and without altering the stock class globally.
@interface RnbasePopupEditorEscapeInputView : RCTTextInputComponentView
@end

namespace {
char inputOwnerKey;
char inputPresenterKey;
char listNavigationKey;

void releaseEditor(RCTTextInputComponentView *view)
{
  objc_setAssociatedObject(view, &listNavigationKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  objc_setAssociatedObject(view, &inputOwnerKey, nil, OBJC_ASSOCIATION_COPY_NONATOMIC);
  objc_setAssociatedObject(view, &inputPresenterKey, nil, OBJC_ASSOCIATION_COPY_NONATOMIC);
  if (object_getClass(view) == RnbasePopupEditorEscapeInputView.class) {
    object_setClass(view, RCTTextInputComponentView.class);
  }
}
}

@implementation RnbasePopupEditorEscapeInputView

// A render callback can substitute a multiline editor after React chooses the binding.
- (UITextField *)listEditor
{
  if (![objc_getAssociatedObject(self, &listNavigationKey) boolValue]) return nil;
  UIView<UITextInput> *editor = focusedEditor(self);
  if (![editor isKindOfClass:UITextField.class] || (editor.markedTextRange && !editor.markedTextRange.empty)) return nil;
  UITextField *field = (UITextField *)editor;
  return field.enabled ? field : nil;
}

- (NSArray<UIKeyCommand *> *)keyCommands
{
  if (!hasUnmarkedEditor(self)) return [super keyCommands];
  NSArray<UIKeyCommand *> *commands = editorCommands([super keyCommands]);
  if (![self listEditor]) return commands;
  NSMutableArray<UIKeyCommand *> *result = [commands mutableCopy];
  // UIKit would otherwise insert a tab character into the editor.
  for (NSString *input in @[UIKeyInputUpArrow, UIKeyInputDownArrow, @"\t"]) {
    UIKeyCommand *command = [UIKeyCommand keyCommandWithInput:input modifierFlags:0 action:@selector(handleListKey:)];
    command.wantsPriorityOverSystemBehavior = YES;
    [result addObject:command];
  }
  UIKeyCommand *backwardTab = [UIKeyCommand keyCommandWithInput:@"\t"
                                                  modifierFlags:UIKeyModifierShift
                                                         action:@selector(handleListKey:)];
  backwardTab.wantsPriorityOverSystemBehavior = YES;
  [result addObject:backwardTab];
  return result;
}

- (BOOL)canPerformAction:(SEL)action withSender:(id)sender
{
  if (action == @selector(handleListKey:)) return [self listEditor] != nil;
  if (action == @selector(handleEditorEscape:)) return hasUnmarkedEditor(self);
  return [super canPerformAction:action withSender:sender];
}

- (void)handleEditorEscape:(UIKeyCommand *)command
{
  if (hasUnmarkedEditor(self)) {
    sendEditorKey(self, objc_getAssociatedObject(self, &inputPresenterKey), command);
  }
}

- (void)handleListKey:(UIKeyCommand *)command
{
  if ([self listEditor]) {
    sendEditorKey(self, objc_getAssociatedObject(self, &inputPresenterKey), command);
  }
}

- (void)prepareForRecycle
{
  [super prepareForRecycle];
  releaseEditor(self);
}

@end

#if !TARGET_OS_TV
// React Native 0.88.1 enables RCTViewComponentView.canBecomeFirstResponder under
// enableImperativeFocus. RCTTextInputComponentView delegates focus/blur to its backed
// UITextField/UITextView without overriding canBecomeFirstResponder, so blurring the
// editor lets UIKit promote the wrapper itself to first responder and fire a spurious onFocus.
@implementation RCTTextInputComponentView (RnbaseTextInputResponder)

- (BOOL)canBecomeFirstResponder
{
  return NO;
}

@end
#endif

// React Native creates a build-linked legacy module with a bare `new`, which skips
// setSurfacePresenter:. A TurboModule is created through the host, which supplies it.
@interface RnbasePopupEditorEscape : NSObject <RCTBridgeModule, RCTTurboModule, RCTSurfacePresenterObserver>
@end

@implementation RnbasePopupEditorEscape {
  __weak RCTSurfacePresenter *_presenter;
  NSString *_token;
  NSMapTable<NSString *, RCTTextInputComponentView *> *_editors;
  // Main queue only. Bindings that arrived before their editor was mounted.
  NSMutableDictionary<NSString *, NSArray<NSNumber *> *> *_pending;
}

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return NO; }

// Keep the RCT_EXPORT methods below as the module's JavaScript interface.
- (std::shared_ptr<TurboModule>)getTurboModule:(const ObjCTurboModule::InitParams &)params
{
  return std::make_shared<ObjCInteropTurboModule>(params);
}

- (void)setSurfacePresenter:(id<RCTSurfacePresenterStub>)presenter
{
  if ([presenter isKindOfClass:RCTSurfacePresenter.class]) _presenter = (RCTSurfacePresenter *)presenter;
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(prepare)
{
  RCTSurfacePresenter *presenter = _presenter;
  if (!presenter) return (id)kCFNull;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    [[RCTComponentViewFactory currentComponentViewFactory]
        registerComponentViewClass:RnbasePopupEditorEscapeScopeView.class];
  });
  [presenter addObserver:self];
  @synchronized (presenters()) {
    _token = _token ?: [NSUUID UUID].UUIDString;
    [presenters() setObject:presenter forKey:_token];
    return _token;
  }
}

RCT_EXPORT_METHOD(bindEditor:(NSString *)owner tag:(NSNumber *)tag)
{
  [self bindOwner:owner tag:tag listNavigation:NO];
}

RCT_EXPORT_METHOD(bindListEditor:(NSString *)owner tag:(NSNumber *)tag)
{
  [self bindOwner:owner tag:tag listNavigation:YES];
}

- (void)bindOwner:(NSString *)owner tag:(NSNumber *)tag listNavigation:(BOOL)listNavigation
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (!self->_editors) self->_editors = [NSMapTable strongToWeakObjectsMapTable];
    RCTTextInputComponentView *previous = [self->_editors objectForKey:owner];
    if (previous && [objc_getAssociatedObject(previous, &inputOwnerKey) isEqual:owner]) {
      releaseEditor(previous);
    }
    [self->_editors removeObjectForKey:owner];
    [self->_pending removeObjectForKey:owner];
    if (!tag) return;
    if (![self attachOwner:owner tag:tag listNavigation:listNavigation]) {
      if (!self->_pending) self->_pending = [NSMutableDictionary new];
      self->_pending[owner] = @[ tag, @(listNavigation) ];
    }
  });
}

// Returns NO only while the editor is not mounted yet.
- (BOOL)attachOwner:(NSString *)owner tag:(NSNumber *)tag listNavigation:(BOOL)listNavigation
{
  UIView *host = [_presenter.mountingManager.componentViewRegistry findComponentViewWithTag:tag.intValue];
  if (!host) return NO;
  if (object_getClass(host) != RCTTextInputComponentView.class) return YES;
  objc_setAssociatedObject(host, &listNavigationKey, @(listNavigation), OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  objc_setAssociatedObject(host, &inputOwnerKey, owner, OBJC_ASSOCIATION_COPY_NONATOMIC);
  objc_setAssociatedObject(host, &inputPresenterKey, _token, OBJC_ASSOCIATION_COPY_NONATOMIC);
  object_setClass(host, RnbasePopupEditorEscapeInputView.class);
  [_editors setObject:(RCTTextInputComponentView *)host forKey:owner];
  return YES;
}

// JavaScript can ask for a binding in the commit that creates the editor.
- (void)didMountComponentsWithRootTag:(NSInteger)rootTag
{
  for (NSString *owner in _pending.allKeys) {
    NSArray<NSNumber *> *request = _pending[owner];
    if ([self attachOwner:owner tag:request[0] listNavigation:request[1].boolValue]) {
      [_pending removeObjectForKey:owner];
    }
  }
}

- (void)invalidate
{
  [_presenter removeObserver:self];
  @synchronized (presenters()) {
    if (_token) [presenters() removeObjectForKey:_token];
  }
  dispatch_async(dispatch_get_main_queue(), ^{
    for (NSString *owner in self->_editors) {
      RCTTextInputComponentView *host = [self->_editors objectForKey:owner];
      if ([objc_getAssociatedObject(host, &inputOwnerKey) isEqual:owner]) releaseEditor(host);
    }
    [self->_editors removeAllObjects];
    [self->_pending removeAllObjects];
  });
}

@end
#endif
