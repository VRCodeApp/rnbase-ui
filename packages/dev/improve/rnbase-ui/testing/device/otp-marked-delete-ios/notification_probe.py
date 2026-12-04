"""Collect UIKit mark snapshots on the selected thread of the existing editor fixture."""

import lldb


def capture(debugger, command, result, internal_dict):
    options = lldb.SBExpressionOptions()
    options.SetLanguage(lldb.eLanguageTypeObjC_plus_plus)
    value = debugger.GetSelectedTarget().GetProcess().GetSelectedThread().GetSelectedFrame().EvaluateExpression(
        SOURCE, options
    )
    if value.GetError().Fail():
        result.SetError(value.GetError().GetCString())
        return
    result.AppendMessage(value.GetObjectDescription())


SOURCE = r'''({
  UITextField *ed = $active;
  NSMutableArray *samples = [NSMutableArray array];
  __block NSString *op = @"before";
  void (^record)(NSString *) = ^(NSString *signal) {
    UITextRange *m = ed.markedTextRange;
    [samples addObject:@{
      @"op": op, @"signal": signal, @"text": ed.text ?: @"", @"focused": @(ed.isFirstResponder),
      @"mark": @[@(m ? [ed offsetFromPosition:ed.beginningOfDocument toPosition:m.start] : -1),
                 @(m ? [ed offsetFromPosition:ed.beginningOfDocument toPosition:m.end] : -1)]
    }];
  };
  NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
  id change = [center addObserverForName:UITextFieldTextDidChangeNotification object:ed queue:nil
                              usingBlock:^(NSNotification *note) { record(@"textDidChange"); }];
  UIAction *action = [UIAction actionWithHandler:^(UIAction *sender) { record(@"editingChanged"); }];
  [ed addAction:action forControlEvents:UIControlEventEditingChanged];
  record(@"checkpoint");
  op = @"mark"; [ed setMarkedText:@"a" selectedRange:NSMakeRange(1, 0)]; record(@"returned");
  op = @"extend"; [ed setMarkedText:@"ab" selectedRange:NSMakeRange(2, 0)]; record(@"returned");
  op = @"finish"; [ed unmarkText]; record(@"returned");
  op = @"ordinary"; [ed insertText:@"d"]; record(@"returned");
  op = @"remark"; [ed setMarkedText:@"e" selectedRange:NSMakeRange(1, 0)]; record(@"returned");
  op = @"erase"; [ed deleteBackward]; record(@"returned");
  [center removeObserver:change];
  [ed removeAction:action forControlEvents:UIControlEventEditingChanged];
  [@"OTP_SIGNALS|" stringByAppendingString:[[NSString alloc] initWithData:
      [NSJSONSerialization dataWithJSONObject:samples options:0 error:nil] encoding:NSUTF8StringEncoding]];
})'''
