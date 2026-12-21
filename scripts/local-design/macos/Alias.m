#import <Foundation/Foundation.h>
int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 3) return 2;
        NSFileManager *fm=NSFileManager.defaultManager;
        NSURL *app = [NSURL fileURLWithPath:@(argv[1]) isDirectory:YES];
        NSURL *alias = [NSURL fileURLWithPath:@(argv[2]) isDirectory:NO];
        NSError *err=nil;
        if (![fm fileExistsAtPath:app.path]) return 3;
        if (![fm fileExistsAtPath:alias.path]) {
            NSData *d = [app bookmarkDataWithOptions:NSURLBookmarkCreationSuitableForBookmarkFile
                       includingResourceValuesForKeys:nil relativeToURL:nil error:&err];
            if (!d || ![NSURL writeBookmarkData:d toURL:alias options:0 error:&err]) {
                NSLog(@"%@",err.localizedDescription);
                return 4;
            }
        }
        NSURL *actual=[NSURL URLByResolvingAliasFileAtURL:alias options:NSURLBookmarkResolutionWithoutUI error:&err];
        if (!actual || ![actual.path isEqualToString:app.path]) {
            NSLog(@"%@",err.localizedDescription ?: @"Genvägen har ett annat mål.");
            return 5;
        }
        NSLog(@"%@ → %@",alias.lastPathComponent,actual.path);
    }
    return 0;
}
