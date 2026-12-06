#import <UIKit/UIKit.h>

static UIWindow *appWindow(void) {
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if ([scene isKindOfClass:UIWindowScene.class] && ((UIWindowScene *)scene).keyWindow) {
      return ((UIWindowScene *)scene).keyWindow;
    }
  }
  return nil;
}

static void collect(UIView *view, NSMutableDictionary *editors, NSString **trial) {
  if ([view.accessibilityIdentifier isEqualToString:@"trial-marker"]) {
    *trial = view.accessibilityLabel;
  }
  if ([view isKindOfClass:UITextField.class]) {
    for (UIView *ancestor = view; ancestor; ancestor = ancestor.superview) {
      NSString *name = ancestor.accessibilityIdentifier;
      if ([name hasPrefix:@"slot-"] || [name isEqualToString:@"email"]) {
        editors[name] = view;
        break;
      }
    }
  }
  for (UIView *child in view.subviews) collect(child, editors, trial);
}

static NSDictionary *snapshot(UIWindow *window, NSDictionary *editors, NSString *trial) {
  NSMutableDictionary *slots = [NSMutableDictionary dictionary];
  NSString *focused = nil;
  NSString *emailBackground = nil;
  for (NSString *name in editors) {
    UITextField *editor = editors[name];
    if (editor.isFirstResponder) focused = name;
    if ([name isEqualToString:@"email"]) {
      for (UIView *view = editor; view && view != window; view = view.superview) {
        CGFloat red, green, blue, alpha;
        if ([view.backgroundColor getRed:&red green:&green blue:&blue alpha:&alpha] && alpha == 1) {
          emailBackground = [NSString stringWithFormat:@"#%02x%02x%02x",
                             (unsigned int)lround(red * 255), (unsigned int)lround(green * 255),
                             (unsigned int)lround(blue * 255)];
          break;
        }
      }
    }
    BOOL visible = CGRectIntersectsRect([editor convertRect:editor.bounds toView:window], window.bounds);
    for (UIView *view = editor; view && visible; view = view.superview) {
      visible = !view.isHidden && view.alpha > 0.01;
    }
    slots[name] = @{
      @"text": editor.text ?: @"",
      @"identity": [NSString stringWithFormat:@"%p", editor],
      @"class": NSStringFromClass(editor.class),
      @"visible": @(visible),
      @"marked": @(editor.markedTextRange != nil),
      @"accessibilityLabel": editor.accessibilityLabel ?: NSNull.null,
      @"accessibilityHint": editor.accessibilityHint ?: NSNull.null,
      @"accessibilityValue": editor.accessibilityValue ?: NSNull.null,
      @"accessibilityTraits": @(editor.accessibilityTraits),
    };
  }
  return @{@"trial": trial, @"focus": focused ?: NSNull.null, @"slots": slots,
           @"emailBackground": emailBackground ?: NSNull.null};
}

static NSNumber *epochMilliseconds(void) {
  return @((long long)(NSDate.date.timeIntervalSince1970 * 1000));
}

static void writeJSON(id data, NSString *path) {
  NSData *json = [NSJSONSerialization dataWithJSONObject:data options:NSJSONWritingSortedKeys error:nil];
  [json writeToFile:path atomically:YES];
}

__attribute__((constructor)) static void startProbe(void) {
  const char *directory = getenv("RNBASE_OTP_FORM_PROBE");
  if (!directory) return;
  NSString *root = @(directory);
  NSString *tracePath = [root stringByAppendingPathComponent:@"native-trace.json"];
  NSString *commandPath = [root stringByAppendingPathComponent:@"command.json"];
  NSString *ackPath = [root stringByAppendingPathComponent:@"ack.json"];
  dispatch_async(dispatch_get_main_queue(), ^{
    NSMutableArray *trace = [NSMutableArray array];
    __block NSDictionary *lastState = nil;
    __block NSNumber *lastCommand = nil;
    __block NSArray *originalClipboard = nil;
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.016 repeats:YES block:^(__unused NSTimer *timer) {
      UIWindow *window = appWindow();
      if (!window) return;
      NSString *trial = nil;
      NSMutableDictionary *editors = [NSMutableDictionary dictionary];
      collect(window, editors, &trial);
      if (!trial) return;
      if (!originalClipboard) originalClipboard = [UIPasteboard.generalPasteboard.items copy] ?: @[];
      NSDictionary *state = snapshot(window, editors, trial);
      if (![state isEqualToDictionary:lastState]) {
        lastState = state;
        NSMutableDictionary *sample = [state mutableCopy];
        sample[@"at"] = epochMilliseconds();
        [trace addObject:sample];
        writeJSON(trace, tracePath);
      }

      NSData *data = [NSData dataWithContentsOfFile:commandPath];
      NSDictionary *command = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
      if (!command[@"id"] || [command[@"id"] isEqual:lastCommand]) return;
      lastCommand = command[@"id"];
      NSString *action = command[@"action"];
      NSMutableDictionary *ack = [@{@"id": lastCommand, @"at": epochMilliseconds(), @"before": state} mutableCopy];
      if ([action isEqualToString:@"clipboard-check"]) {
        UIPasteboard *clipboard = UIPasteboard.generalPasteboard;
        BOOL restored = ![clipboard.items isEqualToArray:originalClipboard];
        if (restored) clipboard.items = originalClipboard;
        BOOL matches = [clipboard.items isEqualToArray:originalClipboard];
        ack[@"clipboard"] = @{@"itemCount": @(originalClipboard.count), @"restored": @(restored),
                              @"matches": @(matches)};
        ack[@"ok"] = @(matches);
      } else if ([action isEqualToString:@"observe"]) {
        ack[@"ok"] = @YES;
      } else {
        UITextField *editor = editors[command[@"slot"]];
        BOOL paste = [action isEqualToString:@"paste"];
        BOOL accepted = ([action isEqualToString:@"insert-text"] || paste) && editor.isFirstResponder
            && [trial isEqualToString:command[@"trial"]] && editor.markedTextRange == nil;
        ack[@"ok"] = @(accepted);
        if (accepted && paste) {
          if ([command[@"caretAtEnd"] boolValue]) {
            editor.selectedTextRange = [editor textRangeFromPosition:editor.endOfDocument
                                                          toPosition:editor.endOfDocument];
          }
          UITextRange *selected = editor.selectedTextRange;
          if (selected) {
            ack[@"selection"] = @[@([editor offsetFromPosition:editor.beginningOfDocument toPosition:selected.start]),
                                  @([editor offsetFromPosition:editor.beginningOfDocument toPosition:selected.end])];
          }
          ack[@"pasteDelegate"] = editor.pasteDelegate ? NSStringFromClass([editor.pasteDelegate class]) : NSNull.null;
          UIPasteboard.generalPasteboard.string = command[@"text"];
          ack[@"clipboardMatches"] = @([UIPasteboard.generalPasteboard.string isEqual:command[@"text"]]);
          ack[@"canPaste"] = @([editor canPerformAction:@selector(paste:) withSender:nil]);
          [editor paste:nil];
        } else if (accepted) {
          [editor insertText:command[@"text"]];
        }
      }
      writeJSON(ack, ackPath);
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
