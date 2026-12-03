#import <UIKit/UIKit.h>

@interface ProbeScope : UIView
@property(nonatomic) NSArray<UIView *> *order;
@property(nonatomic) BOOL intercept;
@property(nonatomic) UILabel *status;
@property(nonatomic) NSUInteger commands;
@end

@implementation ProbeScope
- (BOOL)canBecomeFirstResponder { return YES; }
- (NSArray<UIKeyCommand *> *)keyCommands {
  if (!self.intercept) return @[];
  UIKeyCommand *forward = [UIKeyCommand keyCommandWithInput:@"\t" modifierFlags:0 action:@selector(cycle:)];
  UIKeyCommand *reverse = [UIKeyCommand keyCommandWithInput:@"\t" modifierFlags:UIKeyModifierShift action:@selector(cycle:)];
  forward.wantsPriorityOverSystemBehavior = YES;
  reverse.wantsPriorityOverSystemBehavior = YES;
  return @[forward, reverse];
}
- (void)cycle:(UIKeyCommand *)command {
  self.commands += 1;
  UIFocusSystem *system = self.window.windowScene.focusSystem;
  UIView *focused = (UIView *)system.focusedItem;
  NSInteger index = NSNotFound;
  for (NSInteger i = 0; i < (NSInteger)self.order.count; i++) {
    UIView *item = self.order[i];
    if (item.isFirstResponder || focused == item) { index = i; break; }
  }
  BOOL backward = (command.modifierFlags & UIKeyModifierShift) != 0;
  NSInteger count = self.order.count;
  NSInteger next = index == NSNotFound ? (backward ? count - 1 : 0) : ((index + count + (backward ? -1 : 1)) % count);
  UIView *target = self.order[next];
  if ([target isKindOfClass:UITextField.class]) {
    [target becomeFirstResponder];
    [system requestFocusUpdateToEnvironment:target];
    [system updateFocusIfNeeded];
  } else {
    [system requestFocusUpdateToEnvironment:target];
    [system updateFocusIfNeeded];
    if (system.focusedItem == target) [self becomeFirstResponder];
  }
  self.status.accessibilityLabel = [NSString stringWithFormat:@"commands=%lu target=%@ focus=%@",
      (unsigned long)self.commands, target.accessibilityIdentifier,
      [(UIView *)system.focusedItem accessibilityIdentifier] ?: @"nil"];
  self.status.text = self.status.accessibilityLabel;
}
@end

@interface AppDelegate : UIResponder <UIApplicationDelegate>
@end

@implementation AppDelegate
@end

@interface ProbeSceneDelegate : UIResponder <UIWindowSceneDelegate>
@property(nonatomic) UIWindow *window;
@end

static UIButton *button(UIView *parent, NSString *identifier, CGFloat y) {
  UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
  button.frame = CGRectMake(20, y, 340, 44);
  button.accessibilityIdentifier = identifier;
  [button setTitle:identifier forState:UIControlStateNormal];
  [parent addSubview:button];
  return button;
}

@implementation ProbeSceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
  self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
  UIViewController *controller = [UIViewController new];
  self.window.rootViewController = controller;
  controller.view.backgroundColor = UIColor.whiteColor;
  button(controller.view, @"outside-before", 66);
  ProbeScope *scope = [[ProbeScope alloc] initWithFrame:CGRectMake(0, 120, 390, 180)];
  scope.backgroundColor = UIColor.systemBlueColor;
  scope.intercept = ![NSProcessInfo.processInfo.arguments containsObject:@"baseline"];
  [controller.view addSubview:scope];
  UITextField *first = [[UITextField alloc] initWithFrame:CGRectMake(20, 10, 340, 44)];
  first.accessibilityIdentifier = @"first-input";
  first.placeholder = @"First input";
  first.backgroundColor = UIColor.whiteColor;
  [scope addSubview:first];
  UIButton *second = button(scope, @"second-button", 56);
  scope.order = @[first, second];
  scope.status = [[UILabel alloc] initWithFrame:CGRectMake(10, 110, 370, 55)];
  scope.status.accessibilityIdentifier = @"status";
  scope.status.text = @"commands=0";
  scope.status.numberOfLines = 2;
  [scope addSubview:scope.status];
  button(controller.view, @"outside-after", 310);
  UITextView *outside = [[UITextView alloc] initWithFrame:CGRectMake(20, 365, 340, 75)];
  outside.accessibilityIdentifier = @"outside-editor";
  outside.backgroundColor = UIColor.systemYellowColor;
  [controller.view addSubview:outside];
  [self.window makeKeyAndVisible];
  dispatch_async(dispatch_get_main_queue(), ^{ [first becomeFirstResponder]; });
}
@end

int main(int argc, char **argv) {
  return UIApplicationMain(argc, argv, nil, NSStringFromClass(AppDelegate.class));
}
