#import <UIKit/UIKit.h>
#import <XCTest/XCTest.h>

@interface AvatarFabricAppDelegate : UIResponder <UIApplicationDelegate>
@end
@implementation AvatarFabricAppDelegate
@end

@interface AvatarFabricSceneDelegate : UIResponder <UIWindowSceneDelegate>
@property (nonatomic, strong) UIWindow *window;
@property (nonatomic, strong) UIView *clock;
@property (nonatomic, assign) NSUInteger frame;
@end

@implementation AvatarFabricSceneDelegate

- (void)scene:(UIScene *)scene
    willConnectToSession:(__unused UISceneSession *)session
                 options:(__unused UISceneConnectionOptions *)options
{
  self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
  self.window.rootViewController = [UIViewController new];
  self.window.rootViewController.view.backgroundColor = UIColor.blackColor;
  self.clock = [[UIView alloc] initWithFrame:CGRectMake(176, 120, 6, 16)];
  self.clock.backgroundColor = UIColor.whiteColor;
  [self.window.rootViewController.view addSubview:self.clock];
  CADisplayLink *link = [CADisplayLink displayLinkWithTarget:self selector:@selector(drawTick:)];
  [link addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes];
  [self.window makeKeyAndVisible];
}

- (void)drawTick:(__unused CADisplayLink *)link
{
  self.frame++;
  self.clock.frame = CGRectMake(176 + 3 * (self.frame % 32), 120, 6, 16);
}

- (void)sceneDidBecomeActive:(__unused UIScene *)scene
{
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    // XCTest pumps the run loop while waiting. Start from a timer so the
    // main dispatch queue is available for Fabric's mounting transactions.
    [self performSelector:@selector(runTests) withObject:nil afterDelay:0.25];
  });
}

- (void)runTests
{
  NSString *path = [NSBundle.mainBundle.builtInPlugInsPath stringByAppendingPathComponent:@"AvatarFabricCacheTests.xctest"];
  NSBundle *bundle = [NSBundle bundleWithPath:path];
  NSError *error;
  if (![bundle loadAndReturnError:&error]) {
    fprintf(stderr, "Could not load XCTest: %s\n", error.localizedDescription.UTF8String);
    exit(1);
  }
  XCTestSuite *suite = [XCTestSuite testSuiteForTestCaseWithName:
      @"AvatarFabricCacheTests/testPackedAvatarFirstFabricTransaction"];
  [suite runTest];
  BOOL passed = suite.testRun.hasSucceeded && suite.testRun.executionCount == 1;
  fprintf(stdout, "AVATAR_XCTEST_RESULT %s\n", passed ? "PASS" : "FAIL");
  fflush(stdout);
  exit(passed ? 0 : 1);
}

@end

int main(int argc, char **argv)
{
  @autoreleasepool {
    return UIApplicationMain(argc, argv, nil, NSStringFromClass(AvatarFabricAppDelegate.class));
  }
}
