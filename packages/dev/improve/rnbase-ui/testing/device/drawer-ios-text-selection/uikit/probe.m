#import <UIKit/UIKit.h>

static NSArray *frameIn(UIView *view, UIWindow *window) {
  CGRect rect = [view convertRect:view.bounds toView:window];
  return @[@(CGRectGetMinX(rect)), @(CGRectGetMinY(rect)), @(CGRectGetWidth(rect)), @(CGRectGetHeight(rect))];
}

static NSArray *gestureStates(UIView *view) {
  NSMutableArray *states = [NSMutableArray array];
  for (UIGestureRecognizer *gesture in view.gestureRecognizers) {
    [states addObject:@[NSStringFromClass(gesture.class), @(gesture.state)]];
  }
  return states;
}

static NSArray *interactions(UIView *view) {
  NSMutableArray *names = [NSMutableArray array];
  for (id<UIInteraction> interaction in view.interactions) {
    [names addObject:NSStringFromClass([interaction class])];
  }
  return names;
}

static NSArray *ancestry(UIView *view) {
  NSMutableArray *path = [NSMutableArray array];
  for (UIView *node = view; node; node = node.superview) {
    [path addObject:@[node.accessibilityIdentifier ?: NSNull.null, NSStringFromClass(node.class), @(node.tag)]];
  }
  return path;
}

static BOOL visible(UIView *view) {
  if (!view.window && ![view isKindOfClass:UIWindow.class]) return NO;
  while (view) {
    if (view.isHidden || view.alpha <= 0.01) return NO;
    view = view.superview;
  }
  return YES;
}

static void collect(UIView *view, NSSet *names, NSMutableDictionary *found, NSMutableArray *selection,
                    NSMutableArray *responders, UIWindow *main) {
  NSString *identifier = view.accessibilityIdentifier;
  if (identifier && [names containsObject:identifier] && (!found[identifier] || visible(view))) {
    found[identifier] = view;
  }
  if (view.isFirstResponder) [responders addObject:ancestry(view)];
  NSString *className = NSStringFromClass(view.class);
  if ([className isEqualToString:@"RCTParagraphComponentView"] &&
      [view.accessibilityLabel hasPrefix:@"alpha bravo charlie delta"]) {
    found[@"stock-paragraph"] = view;
  }
  if (visible(view) && ([className containsString:@"Selection"] || [className containsString:@"Grabber"])) {
    [selection addObject:@{@"class": className, @"frame": frameIn(view, main),
                           @"gestures": gestureStates(view)}];
  }
  for (UIView *child in view.subviews) collect(child, names, found, selection, responders, main);
}

static void inputs(UIView *view, NSMutableArray *descendants) {
  if ([view conformsToProtocol:@protocol(UITextInput)]) [descendants addObject:view];
  for (UIView *child in view.subviews) inputs(child, descendants);
}

static void dismissControls(UIView *view, BOOL withinControl) {
  NSString *name = view.accessibilityIdentifier;
  withinControl = withinControl || [name hasSuffix:@"-control"] ||
    [name isEqualToString:@"stock-paragraph"];
  if (withinControl) {
    if (view.isFirstResponder) [view resignFirstResponder];
    for (id<UIInteraction> interaction in view.interactions) {
      if ([interaction isKindOfClass:UIEditMenuInteraction.class]) {
        [(UIEditMenuInteraction *)interaction dismissMenu];
      }
    }
  }
  for (UIView *child in view.subviews) dismissControls(child, withinControl);
}

static NSDictionary *textInput(UIView *view, UIWindow *window) {
  id<UITextInput> input = (id<UITextInput>)view;
  UITextRange *range = input.selectedTextRange;
  NSMutableDictionary *data = [@{@"class": NSStringFromClass(view.class), @"frame": frameIn(view, window),
    @"identity": [NSString stringWithFormat:@"%p", view], @"firstResponder": @(view.isFirstResponder),
    @"gestures": gestureStates(view), @"interactions": interactions(view)} mutableCopy];
  if ([view isKindOfClass:UITextView.class]) {
    data[@"editable"] = @(((UITextView *)view).isEditable);
    data[@"selectable"] = @(((UITextView *)view).isSelectable);
  } else if ([view isKindOfClass:UITextField.class]) {
    data[@"editable"] = @(((UITextField *)view).isEnabled);
  }
  if (!range) return data;
  data[@"range"] = @[@([input offsetFromPosition:input.beginningOfDocument toPosition:range.start]),
                   @([input offsetFromPosition:input.beginningOfDocument toPosition:range.end])];
  data[@"selected"] = [input textInRange:range] ?: @"";
  NSMutableArray *rects = [NSMutableArray array];
  if (!range.isEmpty) {
    for (UITextSelectionRect *selection in [input selectionRectsForRange:range]) {
      CGRect rect = [view convertRect:selection.rect toView:window];
      [rects addObject:@{@"frame": @[@(rect.origin.x), @(rect.origin.y), @(rect.size.width), @(rect.size.height)],
                         @"start": @(selection.containsStart), @"end": @(selection.containsEnd)}];
    }
  }
  data[@"rects"] = rects;
  return data;
}

static NSDictionary *sample(void) {
  NSSet *names = [NSSet setWithArray:@[@"trial-marker", @"panel", @"viewport", @"portal-host",
    @"stock-paragraph", @"ordinary-surface", @"readonly-control", @"editable-control",
    @"setup-drawer", @"setup-plain", @"setup-nonselectable"]];
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:UIWindowScene.class]) continue;
    UIWindow *window = ((UIWindowScene *)scene).keyWindow;
    if (!window) continue;
    NSMutableDictionary *found = [NSMutableDictionary dictionary];
    NSMutableArray *selection = [NSMutableArray array];
    NSMutableArray *responders = [NSMutableArray array];
    for (UIWindow *view in ((UIWindowScene *)scene).windows) {
      collect(view, names, found, selection, responders, window);
    }
    UIView *marker = found[@"trial-marker"];
    if (!marker.accessibilityLabel || !found[@"stock-paragraph"]) {
      return @{@"knownViews": found.allKeys, @"markerLabel": marker.accessibilityLabel ?: NSNull.null};
    }
    NSMutableDictionary *views = [NSMutableDictionary dictionary];
    for (NSString *name in found) {
      if ([name isEqualToString:@"trial-marker"]) continue;
      UIView *view = found[name];
      NSMutableArray *descendants = [NSMutableArray array];
      NSMutableArray *editors = [NSMutableArray array];
      if ([name isEqualToString:@"stock-paragraph"] || [name hasSuffix:@"-control"]) {
        inputs(view, descendants);
        for (UIView *editor in descendants) [editors addObject:textInput(editor, window)];
      }
      views[name] = @{@"class": NSStringFromClass(view.class), @"frame": frameIn(view, window),
        @"identity": [NSString stringWithFormat:@"%p", view], @"tag": @(view.tag),
        @"firstResponder": @(view.isFirstResponder), @"gestures": gestureStates(view),
        @"interactions": interactions(view), @"textInputs": editors, @"ancestry": ancestry(view)};
    }
    return @{@"trial": marker.accessibilityLabel, @"views": views,
             @"selectionViews": selection, @"responders": responders};
  }
  return nil;
}

static void writeJSON(id data, NSString *path) {
  [[NSJSONSerialization dataWithJSONObject:data options:NSJSONWritingSortedKeys error:nil]
    writeToFile:path atomically:YES];
}

__attribute__((constructor)) static void startProbe(void) {
  const char *directory = getenv("RNBASE_DRAWER_SELECTION_PROBE");
  if (!directory) return;
  NSString *root = @(directory);
  NSString *(^file)(NSString *) = ^(NSString *name) { return [root stringByAppendingPathComponent:name]; };
  dispatch_async(dispatch_get_main_queue(), ^{
    NSString *tracePath = file(@"native-trace.ndjson");
    [NSFileManager.defaultManager createFileAtPath:tracePath contents:nil attributes:nil];
    NSFileHandle *trace = [NSFileHandle fileHandleForWritingAtPath:tracePath];
    __block NSDictionary *previous = nil;
    __block NSNumber *lastCommand = nil;
    __block NSArray *originalItems = nil;
    NSTimer *timer = [NSTimer timerWithTimeInterval:0.022 repeats:YES block:^(__unused NSTimer *timer) {
      NSDictionary *state = sample();
      if (!state) return;
      if (![state isEqualToDictionary:previous]) {
        previous = state;
        NSMutableDictionary *entry = [state mutableCopy];
        entry[@"at"] = @((long long)(NSDate.date.timeIntervalSince1970 * 1000));
        writeJSON(entry, file(@"native-latest.json"));
        NSData *json = [NSJSONSerialization dataWithJSONObject:entry options:NSJSONWritingSortedKeys error:nil];
        [trace writeData:json];
        [trace writeData:[@"\n" dataUsingEncoding:NSUTF8StringEncoding]];
      }
      NSData *data = [NSData dataWithContentsOfFile:file(@"command.json")];
      NSDictionary *command = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
      if (!command[@"id"] || [command[@"id"] isEqual:lastCommand]) return;
      lastCommand = command[@"id"];
      NSString *action = command[@"action"];
      UIPasteboard *clipboard = UIPasteboard.generalPasteboard;
      NSString *backup = file(@"clipboard.original.archive");
      NSMutableDictionary *ack = [@{@"id": lastCommand} mutableCopy];
      if ([action isEqualToString:@"dismiss-controls"]) {
        for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
          if (![scene isKindOfClass:UIWindowScene.class]) continue;
          for (UIWindow *window in ((UIWindowScene *)scene).windows) dismissControls(window, NO);
        }
        ack[@"ok"] = @YES;
      } else if ([action isEqualToString:@"seed"]) {
        if (!originalItems) {
          originalItems = [clipboard.items copy] ?: @[];
          NSData *archive = [NSKeyedArchiver archivedDataWithRootObject:originalItems
                                              requiringSecureCoding:NO error:nil];
          ack[@"ok"] = @([archive writeToFile:backup atomically:YES]);
        } else {
          ack[@"ok"] = @YES;
        }
        if ([ack[@"ok"] boolValue]) clipboard.string = @"rnbase-selection-sentinel";
      } else if ([action isEqualToString:@"read-copy"]) {
        NSString *text = clipboard.string;
        NSString *paragraph = @"alpha bravo charlie delta\necho foxtrot golf hotel\nindia juliet kilo lima";
        ack[@"copy"] = [text isEqualToString:paragraph] ? @"whole-paragraph" :
          [text isEqualToString:@"rnbase-selection-sentinel"] ? @"unchanged" : @"other";
        ack[@"ok"] = @YES;
      } else if ([action isEqualToString:@"restore"]) {
        if (!originalItems) {
          NSData *saved = [NSData dataWithContentsOfFile:backup];
          if (saved) {
            NSKeyedUnarchiver *decoder = [[NSKeyedUnarchiver alloc] initForReadingFromData:saved error:nil];
            decoder.requiresSecureCoding = NO;
            originalItems = [decoder decodeObjectForKey:NSKeyedArchiveRootObjectKey];
            [decoder finishDecoding];
          }
        }
        if (originalItems && ![clipboard.items isEqualToArray:originalItems]) clipboard.items = originalItems;
        ack[@"ok"] = @(originalItems ? [clipboard.items isEqualToArray:originalItems]
                                    : ![NSFileManager.defaultManager fileExistsAtPath:backup]);
        ack[@"originalItemCount"] = @(originalItems.count);
      }
      writeJSON(ack, file(@"ack.json"));
    }];
    [NSRunLoop.mainRunLoop addTimer:timer forMode:NSRunLoopCommonModes];
  });
}
