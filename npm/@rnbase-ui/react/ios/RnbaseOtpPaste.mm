#import <React/RCTBridgeModule.h>
#import <TargetConditionals.h>

#if !TARGET_OS_TV && !defined(RCT_REMOVE_LEGACY_MODULE_INTEROP) && __has_include(<React/RCTTextInputComponentView.h>)
#import <React/RCTComponentViewRegistry.h>
#import <React/RCTEventEmitter.h>
#import <React/RCTMountingManager.h>
#import <React/RCTSurfacePresenter.h>
#import <React/RCTTextInputComponentView.h>
#import <ReactCommon/RCTInteropTurboModule.h>
#import <ReactCommon/RCTTurboModule.h>
#import <UIKit/UIKit.h>

@interface RnbaseOtpPasteSlot : NSObject
@property (nonatomic, strong) NSNumber *registration;
@property (nonatomic, weak) UITextField *field;
@end

@implementation RnbaseOtpPasteSlot
@end

// Interop modules registered at build time are created with a bare `new`, which never calls
// setSurfacePresenter:. A TurboModule is created through the host, which attaches it.
@interface RnbaseOtpPaste : RCTEventEmitter <UITextPasteDelegate, RCTTurboModule>
@end

@implementation RnbaseOtpPaste {
  __weak RCTSurfacePresenter *_presenter;
  NSMutableDictionary<NSNumber *, RnbaseOtpPasteSlot *> *_slots;
}
RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup { return NO; }

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::ObjCInteropTurboModule>(params);
}

- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }
- (NSArray<NSString *> *)supportedEvents { return @[@"rnbaseOtpPaste"]; }

- (void)setSurfacePresenter:(id<RCTSurfacePresenterStub>)presenter
{
  if ([presenter isKindOfClass:RCTSurfacePresenter.class]) _presenter = (RCTSurfacePresenter *)presenter;
}

- (void)bindField:(UITextField *)field
{
  if (![field isMemberOfClass:NSClassFromString(@"RCTUITextField")] ||
      ![field.superview isKindOfClass:RCTTextInputComponentView.class] ||
      field.allowsEditingTextAttributes || (field.pasteDelegate && field.pasteDelegate != self)) return;
  RnbaseOtpPasteSlot *slot = _slots[@(field.superview.tag)];
  if (!slot || (slot.field == field && field.pasteDelegate == self)) return;
  if (slot.field.pasteDelegate == self) slot.field.pasteDelegate = nil;
  slot.field = field;
  field.pasteDelegate = self;
}

- (void)didFocus:(NSNotification *)notification
{
  [self bindField:notification.object];
}

- (void)didBlur:(NSNotification *)notification
{
  UITextField *field = notification.object;
  if (field.pasteDelegate != self) return;
  field.pasteDelegate = nil;
  RnbaseOtpPasteSlot *slot = _slots[@(field.superview.tag)];
  if (slot.field == field) slot.field = nil;
}

- (void)startObserving
{
  _slots = [NSMutableDictionary new];
  [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(didFocus:)
      name:UITextFieldTextDidBeginEditingNotification object:nil];
  [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(didBlur:)
      name:UITextFieldTextDidEndEditingNotification object:nil];
}

- (void)stopObserving
{
  [NSNotificationCenter.defaultCenter removeObserver:self name:UITextFieldTextDidBeginEditingNotification object:nil];
  [NSNotificationCenter.defaultCenter removeObserver:self name:UITextFieldTextDidEndEditingNotification object:nil];
  for (RnbaseOtpPasteSlot *slot in _slots.allValues) {
    if (slot.field.pasteDelegate == self) slot.field.pasteDelegate = nil;
  }
  _slots = nil;
}

RCT_EXPORT_METHOD(watch:(nonnull NSNumber *)tag registration:(nonnull NSNumber *)registration)
{
  RnbaseOtpPasteSlot *slot = _slots[tag] ?: [RnbaseOtpPasteSlot new];
  slot.registration = registration;
  _slots[tag] = slot;
  // Also bind an editor that received initial focus in the mounting transaction.
  UIView *host = [_presenter.mountingManager.componentViewRegistry findComponentViewWithTag:tag.intValue];
  if (![host isKindOfClass:RCTTextInputComponentView.class]) return;
  for (UIView *child in host.subviews) {
    if (child.isFirstResponder) [self bindField:(UITextField *)child];
  }
}

RCT_EXPORT_METHOD(unwatch:(nonnull NSNumber *)tag registration:(nonnull NSNumber *)registration)
{
  RnbaseOtpPasteSlot *slot = _slots[tag];
  if (![registration isEqual:slot.registration]) return;
  if (slot.field.pasteDelegate == self) slot.field.pasteDelegate = nil;
  [_slots removeObjectForKey:tag];
}

- (UITextRange *)textPasteConfigurationSupporting:(id<UITextPasteConfigurationSupporting>)editor
                   performPasteOfAttributedString:(NSAttributedString *)attributedString
                                          toRange:(UITextRange *)range
{
  UITextField *field = (UITextField *)editor;
  NSNumber *tag = @(field.superview.tag);
  RnbaseOtpPasteSlot *slot = _slots[tag];
  if (slot.field == field && field.isFirstResponder && field.enabled && attributedString.length) {
    // The root owns normalization, cancellation and completion, including an identical full code.
    [self sendEventWithName:@"rnbaseOtpPaste" body:@{@"target": tag, @"text": attributedString.string,
                                                     @"registration": slot.registration}];
  }
  return nil;
}
@end
#endif
