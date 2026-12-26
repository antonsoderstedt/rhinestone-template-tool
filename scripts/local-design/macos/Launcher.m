#import <Cocoa/Cocoa.h>

#ifndef STUDIO_ROOT
#error Set the local studio location at compile time
#endif
#ifndef PORT
#define PORT 3031
#endif

@interface Launcher : NSObject <NSApplicationDelegate, NSURLSessionTaskDelegate>
@property (nonatomic) NSTask *server;
@property (nonatomic) NSURLSession *session;
@property (nonatomic) BOOL pending;
@property (nonatomic) BOOL closing;
@property (nonatomic) NSTimeInterval started;
@property (nonatomic) NSString *studioURL;
@end

@implementation Launcher
- (void)addExtraItems:(NSMenu *)menu {
    [menu addItemWithTitle:@"Välj mapp för extrakopior…" action:@selector(chooseExtra:) keyEquivalent:@""].target = self;
    [menu addItemWithTitle:@"Stäng av extrakopior" action:@selector(disableExtra:) keyEquivalent:@""].target = self;
}
- (NSMenu *)applicationDockMenu:(NSApplication *)sender {
    NSMenu *menu = [NSMenu new];
    [self addExtraItems:menu];
    return menu;
}
- (void)storeExtra:(NSDictionary *)setting {
    NSFileManager *fm = NSFileManager.defaultManager;
    NSURL *base = [[fm URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject
        URLByAppendingPathComponent:@"Rhinestone Studio" isDirectory:YES];
    NSError *error = nil;
    NSAlert *alert = [NSAlert new];
    NSData *json = [NSJSONSerialization dataWithJSONObject:setting options:0 error:&error];
    if (json && [fm createDirectoryAtURL:base withIntermediateDirectories:YES
                            attributes:@{NSFilePosixPermissions:@0700} error:&error] &&
        [json writeToURL:[base URLByAppendingPathComponent:@"Extra.json"] options:NSDataWritingAtomic error:&error]) {
        NSString *path = setting[@"folder"];
        alert.messageText = path ? @"Mapp för extrakopior vald" : @"Extrakopior avstängda";
        alert.informativeText = path ? [NSString stringWithFormat:
            @"Öppna Projekt → Nattlig säkerhetskopia och välj Kontrollera extrakopior. Studion kontrollerar även mappen var 15:e minut när den körs. Kontrollera molnsynken i Finder.\n\n%@",path]
            : @"Tidigare filer ligger kvar. De lokala säkerhetskopiorna fortsätter som vanligt.";
    } else {
        alert.messageText = @"Kunde inte spara inställningen";
        alert.informativeText = error.localizedDescription ?: @"Kontrollera behörigheten till mappen.";
    }
    [alert runModal];
}
- (void)chooseExtra:(id)sender {
    [NSApp activateIgnoringOtherApps:YES];
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.canChooseDirectories = YES;
    panel.canChooseFiles = NO;
    panel.allowsMultipleSelection = NO;
    panel.canCreateDirectories = YES;
    panel.prompt = @"Spara extrakopior här";
    panel.message = @"Välj en privat mapp, exempelvis i iCloud Drive eller Google Drive. En ny undermapp får dagskopior från alla dina lokala Studio 3-profiler, inklusive bilder. Filerna sparas utan separat kryptering och ligger kvar tills du raderar dem.";
    if ([panel runModal] != NSModalResponseOK || !panel.URL.isFileURL) return;
    NSString *name = [@"Rhinestone Studio " stringByAppendingString:[NSUUID.UUID.UUIDString substringToIndex:8]];
    NSURL *folder = [panel.URL URLByAppendingPathComponent:name isDirectory:YES];
    NSError *error = nil;
    if (![NSFileManager.defaultManager createDirectoryAtURL:folder withIntermediateDirectories:NO
                                                attributes:@{NSFilePosixPermissions:@0700} error:&error]) {
        [[NSAlert alertWithError:error] runModal];
        return;
    }
    NSString *marker = NSUUID.UUID.UUIDString;
    NSURL *receipt = [folder URLByAppendingPathComponent:@".studio3-folder"];
    if (![marker writeToURL:receipt atomically:YES encoding:NSUTF8StringEncoding error:&error]) {
        [[NSAlert alertWithError:error] runModal];
        return;
    }
    [self storeExtra:@{@"folder":folder.URLByResolvingSymlinksInPath.path, @"marker":marker}];
}
- (void)disableExtra:(id)sender {
    [NSApp activateIgnoringOtherApps:YES];
    [self storeExtra:@{}];
}
- (void)applicationDidFinishLaunching:(NSNotification *)note {
    self.studioURL = [NSString stringWithFormat:@"http://localhost:%d/workspace", PORT];
    NSURLSessionConfiguration *cfg = [NSURLSessionConfiguration ephemeralSessionConfiguration];
    cfg.connectionProxyDictionary = @{};
    cfg.timeoutIntervalForRequest = 4;
    cfg.timeoutIntervalForResource = 6;
    self.session = [NSURLSession sessionWithConfiguration:cfg delegate:self delegateQueue:NSOperationQueue.mainQueue];
    NSMenu *bar = [NSMenu new];
    NSMenu *menu = [[NSMenu alloc] initWithTitle:@"Rhinestone Studio"];
    NSMenuItem *primary = [NSMenuItem new];
    [bar addItem:primary];
    primary.submenu = menu;
    [menu addItemWithTitle:@"Öppna studion" action:@selector(showStudio:) keyEquivalent:@"o"].target = self;
    [self addExtraItems:menu];
    [menu addItem:NSMenuItem.separatorItem];
    [menu addItemWithTitle:@"Avsluta Rhinestone Studio" action:@selector(terminate:) keyEquivalent:@"q"];
    NSApp.mainMenu = bar;
    [self showStudio:nil];
}
- (BOOL)applicationShouldHandleReopen:(NSApplication *)app hasVisibleWindows:(BOOL)visible {
    [self showStudio:nil];
    return YES;
}
- (void)showStudio:(id)sender {
    if (self.pending || self.closing) return;
    self.pending = YES;
    self.started = NSProcessInfo.processInfo.systemUptime;
    [self check];
}
// The readiness check only contacts the fixed loopback endpoint.
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
    willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request
    completionHandler:(void (^)(NSURLRequest *))completionHandler {
    completionHandler(nil);
}
- (void)problem:(NSString *)message {
    if (self.closing) return;
#ifdef TEST_LAUNCHER
    fprintf(stderr,"%s\n",message.UTF8String);
#else
    [NSApp activateIgnoringOtherApps:YES];
    NSAlert *alert = [NSAlert new];
    alert.messageText = @"Kunde inte öppna Rhinestone Studio";
    alert.informativeText = message;
    [alert addButtonWithTitle:@"Stäng"];
    [alert runModal];
#endif
    [NSApp terminate:nil];
}
- (void)start {
    NSString *root = @STUDIO_ROOT;
    NSFileManager *fm = NSFileManager.defaultManager;
    for (NSString *name in @[@"scripts/local-design/start.mjs", @".next/BUILD_ID"]) {
        if (![fm isReadableFileAtPath:[root stringByAppendingPathComponent:name]]) {
            [self problem:@"Studion kan inte läsa sin lokala installation. Kontrollera mappen ~/Library/Application Support/Rhinestone Studio/Offline eller installera om appen. Dina projektkopior ligger i den separata mappen Projektkopior."];
            return;
        }
    }
    NSTask *child = [NSTask new];
    NSString *node = @"/opt/homebrew/bin/node";
    if (![fm isExecutableFileAtPath:node]) node = @"/usr/local/bin/node";
    child.executableURL = [NSURL fileURLWithPath:node];
    child.currentDirectoryURL = [NSURL fileURLWithPath:root isDirectory:YES];
    child.arguments = @[@"scripts/local-design/start.mjs"];
    child.environment = @{@"HOME": NSHomeDirectory(), @"TMPDIR": NSTemporaryDirectory(),
        @"PATH": @"/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        @"NODE_ENV": @"production", @"NEXT_TELEMETRY_DISABLED": @"1", @"NEXT_PUBLIC_SYNC_ENABLED": @"0"};
    child.standardInput = child.standardOutput = child.standardError = NSFileHandle.fileHandleWithNullDevice;
    NSError *err = nil;
    if (![child launchAndReturnError:&err]) {
        [self problem:[@"Kunde inte starta Node.js. " stringByAppendingString:err.localizedDescription]];
        return;
    }
    self.server = child;
    child.terminationHandler = ^(NSTask *task) {
        dispatch_async(dispatch_get_main_queue(), ^{
            if (!self.closing && !self.pending) [NSApp terminate:nil];
        });
    };
    [self retry];
}
- (void)retry {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 300 * NSEC_PER_MSEC),dispatch_get_main_queue(),^{ [self check]; });
}
- (void)check {
    if (self.closing) return;
    NSURL *url = [NSURL URLWithString:[NSString stringWithFormat:@"http://127.0.0.1:%d/_atelier/status",PORT]];
    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:url];
    [req setValue:@"1" forHTTPHeaderField:@"X-Studio-Local"];
    [[self.session dataTaskWithRequest:req completionHandler:^(NSData *data, NSURLResponse *res, NSError *err){
        if (self.closing) return;
        id answer = data.length ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
        NSHTTPURLResponse *http = (NSHTTPURLResponse *)res;
        NSString *buildFile = [@STUDIO_ROOT stringByAppendingPathComponent:@".next/BUILD_ID"];
        NSString *build = [[NSString stringWithContentsOfFile:buildFile encoding:NSUTF8StringEncoding error:nil]
                           stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
        BOOL studio = http.statusCode == 200 && [answer isKindOfClass:NSDictionary.class]
            && [answer[@"text"] isKindOfClass:NSNumber.class] && [answer[@"image"] isKindOfClass:NSNumber.class];
        if (studio && (![[http valueForHTTPHeaderField:@"X-Studio-Archive"] isEqualToString:@"1"] ||
                       ![[http valueForHTTPHeaderField:@"X-Studio-Build"] isEqualToString:build])) {
            [self problem:@"En annan version av Rhinestone Studio körs. Spara dina projekt, avsluta den tidigare versionen och öppna appen igen."];
            return;
        }
        NSTimeInterval elapsed = NSProcessInfo.processInfo.systemUptime - self.started;
        if (studio) {
            if (self.server && ![answer[@"text"] boolValue] && elapsed < 12.5) { [self retry]; return; }
            self.pending = NO;
#ifdef TEST_LAUNCHER
            printf("%s %s\n",self.server ? "started" : "reused",self.studioURL.UTF8String);
            [NSApp terminate:nil];
#else
            if (![NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:self.studioURL]]) {
                [self problem:@"Kontrollera att du har en förvald webbläsare."];
            } else if (!self.server.running) [NSApp terminate:nil];
#endif
        } else if (res) {
            [self problem:@"Porten används av ett annat program. Stäng det och försök igen."];
        } else if (!self.server) {
            [self start];
        } else if (self.server.running && elapsed < 45) {
            [self retry];
        } else {
            [self problem:@"Starten tog för lång tid eller avbröts. Öppna Starta-Motivateljen.command i mappen rhinestone-local för att se detaljer."];
        }
    }] resume];
}
- (void)applicationWillTerminate:(NSNotification *)note {
    self.closing = YES;
    [self.session invalidateAndCancel];
    if (self.server.running) [self.server terminate];
}
@end
int main(void) {
    @autoreleasepool {
        NSApplication *app = NSApplication.sharedApplication;
        Launcher *launcher = [Launcher new];
        app.delegate = launcher;
#ifdef TEST_LAUNCHER
        [app setActivationPolicy:NSApplicationActivationPolicyAccessory];
#else
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
#endif
        [app run];
    }
    return 0;
}
