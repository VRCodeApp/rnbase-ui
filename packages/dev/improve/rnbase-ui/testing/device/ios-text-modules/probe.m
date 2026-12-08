// Test instrumentation only: reads the app's UIKit editors and applies the actions that
// have no simulator input route. Inject it with SIMCTL_CHILD_DYLD_INSERT_LIBRARIES.
#import <UIKit/UIKit.h>

static void collect(UIView *view, NSMutableDictionary *editors, NSString **scene) {
  if ([view.accessibilityIdentifier isEqualToString:@"trial-marker"]) *scene = view.accessibilityLabel;
  if ([view isKindOfClass:UITextField.class]) {
    for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
      NSString *name = ancestor.accessibilityIdentifier;
      if ([name hasPrefix:@"slot-"] || [name isEqualToString:@"number"]) {
        editors[name] = view;
        break;
      }
    }
  }
  for (UIView *child in view.subviews) collect(child, editors, scene);
}

__attribute__((constructor)) static void startProbe(void) {
  const char *directory = getenv("RNBASE_TEXT_PROBE");
  if (!directory) return;
  NSString *commandPath = [@(directory) stringByAppendingPathComponent:@"command.json"];
  NSString *ackPath = [@(directory) stringByAppendingPathComponent:@"ack.json"];
  dispatch_async(dispatch_get_main_queue(), ^{
    __block NSNumber *last = nil;
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.05 repeats:YES block:^(__unused NSTimer *timer) {
      NSData *data = [NSData dataWithContentsOfFile:commandPath];
      NSDictionary *command = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
      if (!command[@"id"] || [command[@"id"] isEqual:last]) return;
      last = command[@"id"];
      NSMutableDictionary *editors = [NSMutableDictionary dictionary];
      NSString *scene = nil;
      for (UIScene *candidate in UIApplication.sharedApplication.connectedScenes) {
        if (![candidate isKindOfClass:UIWindowScene.class]) continue;
        for (UIWindow *window in ((UIWindowScene *)candidate).windows) collect(window, editors, &scene);
      }
      UITextField *focused = nil;
      for (UITextField *editor in editors.allValues) {
        if (editor.isFirstResponder) focused = editor;
      }
      NSString *action = command[@"action"];
      BOOL ok = YES;
      if ([action isEqualToString:@"copy"]) {
        UIPasteboard.generalPasteboard.string = command[@"text"];
      } else if ([action isEqualToString:@"select-all"]) {
        ok = focused != nil;
        focused.selectedTextRange = [focused textRangeFromPosition:focused.beginningOfDocument
                                                       toPosition:focused.endOfDocument];
      } else if ([action isEqualToString:@"mark"]) {
        ok = focused != nil;
        NSString *text = command[@"text"];
        [focused setMarkedText:text selectedRange:NSMakeRange(text.length, 0)];
      } else if ([action isEqualToString:@"unmark"]) {
        // The composing editor may have lost focus after its field was locked.
        UITextField *editor = editors[command[@"editor"]];
        ok = editor != nil;
        [editor unmarkText];
      }
      NSMutableDictionary *states = [NSMutableDictionary dictionary];
      NSString *focus = nil;
      for (NSString *name in editors) {
        UITextField *editor = editors[name];
        if (editor.isFirstResponder) focus = name;
        id delegate = editor.pasteDelegate;
        NSString *delegateName = delegate ? NSStringFromClass([delegate class]) : nil;
        // The OTP paste module is its own delegate, so its host attachment can be read here.
        id presenter = [delegateName isEqualToString:@"RnbaseOtpPaste"]
            ? @([delegate valueForKey:@"_presenter"] != nil) : (id)NSNull.null;
        states[name] = @{@"text": editor.text ?: @"", @"marked": @(editor.markedTextRange != nil),
                         @"pasteDelegate": delegateName ?: (id)NSNull.null, @"presenterAttached": presenter};
      }
      NSDictionary *ack = @{@"id": last, @"ok": @(ok), @"scene": scene ?: (id)NSNull.null,
                            @"focus": focus ?: (id)NSNull.null, @"editors": states};
      [[NSJSONSerialization dataWithJSONObject:ack options:NSJSONWritingSortedKeys error:nil]
          writeToFile:ackPath atomically:YES];
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
