#import <Foundation/Foundation.h>
#import <dlfcn.h>

@interface NSObject (SimulatorKeyboard)
+ (id)sharedServiceContextForDeveloperDir:(NSString *)developerDir error:(NSError **)error;
- (id)defaultDeviceSetWithError:(NSError **)error;
- (NSDictionary *)devicesByUDID;
- (BOOL)setHardwareKeyboardEnabled:(BOOL)enabled keyboardType:(NSInteger)type error:(NSError **)error;
@end

int main(int argc, char **argv) {
  @autoreleasepool {
    if (argc != 4 || (strcmp(argv[3], "on") != 0 && strcmp(argv[3], "off") != 0)) {
      fprintf(stderr, "Usage: %s <developer-dir> <booted-simulator-udid> <on|off>\n", argv[0]);
      return 2;
    }
    if (!dlopen("/Library/Developer/PrivateFrameworks/CoreSimulator.framework/CoreSimulator", RTLD_NOW)) {
      fprintf(stderr, "%s\n", dlerror());
      return 1;
    }
    NSError *error = nil;
    id context = [NSClassFromString(@"SimServiceContext")
        sharedServiceContextForDeveloperDir:@(argv[1]) error:&error];
    id devices = [context defaultDeviceSetWithError:&error];
    NSUUID *udid = [[NSUUID alloc] initWithUUIDString:@(argv[2])];
    id device = [devices devicesByUDID][udid];
    if (!device || ![device setHardwareKeyboardEnabled:strcmp(argv[3], "on") == 0
                                          keyboardType:0 error:&error]) {
      fprintf(stderr, "%s\n", error ? error.localizedDescription.UTF8String : "Simulator unavailable");
      return 1;
    }
    return 0;
  }
}
