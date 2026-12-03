#import <UIKit/UIKit.h>
#import <XCTest/XCTest.h>

@interface DialogFocusAppDelegate : UIResponder <UIApplicationDelegate>
@end
@implementation DialogFocusAppDelegate
@end

@interface DialogFocusSceneDelegate : UIResponder <UIWindowSceneDelegate>
@property (nonatomic, strong) UIWindow *window;
@end

@implementation DialogFocusSceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(__unused UISceneSession *)session
      options:(__unused UISceneConnectionOptions *)options
{
  self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
  self.window.rootViewController = [UIViewController new];
  self.window.rootViewController.view.backgroundColor = UIColor.whiteColor;
  [self.window makeKeyAndVisible];
}

- (void)sceneDidBecomeActive:(__unused UIScene *)scene
{
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    // Let XCTest pump the run loop while Fabric commits on the main queue.
    [self performSelector:@selector(runTests) withObject:nil afterDelay:0.25];
  });
}

- (void)runTests
{
  NSString *path = [NSBundle.mainBundle.builtInPlugInsPath stringByAppendingPathComponent:@"DialogFocusTests.xctest"];
  NSError *error = nil;
  if (![[NSBundle bundleWithPath:path] loadAndReturnError:&error]) {
    fprintf(stderr, "Could not load XCTest: %s\n", error.localizedDescription.UTF8String);
    exit(1);
  }
  XCTestSuite *suite = [XCTestSuite testSuiteForTestCaseWithName:@"DialogFocusTests/testPackedDialog"];
  [suite runTest];
  BOOL passed = suite.testRun.hasSucceeded && suite.testRun.executionCount == 1;
  fprintf(stdout, "DIALOG_XCTEST_RESULT %s\n", passed ? "PASS" : "FAIL");
  fflush(stdout);
  exit(passed ? 0 : 1);
}
@end

int main(int argc, char **argv)
{
  @autoreleasepool {
    return UIApplicationMain(argc, argv, nil, NSStringFromClass(DialogFocusAppDelegate.class));
  }
}
