#import <AppKit/AppKit.h>
#include <node_api.h>
#include <time.h>

#ifndef SELFTEST_BUILD
#define SELFTEST_BUILD "unnamed"
#endif

enum { FIELDS = 5, MAX_EVENTS = 4096 };

typedef struct {
	int32_t phase;
	int32_t momentum;
	int32_t dx;
	int32_t dy;
	double afterMs;
} Step;

static NSEvent *scrollEvent(NSWindow *window, NSPoint inWindow, Step step) {
	CGFloat primaryHeight = NSScreen.screens.firstObject.frame.size.height;
	NSPoint onScreen = [window convertPointToScreen:inWindow];
	CGEventRef event = CGEventCreateScrollWheelEvent2(NULL, kCGScrollEventUnitPixel, 2, step.dy, step.dx, 0);
	if (event == NULL) return nil;
	CGEventSetLocation(event, CGPointMake(onScreen.x, primaryHeight - onScreen.y));
	CGEventSetIntegerValueField(event, kCGScrollWheelEventIsContinuous, 1);
	CGEventSetIntegerValueField(event, kCGScrollWheelEventScrollPhase, step.phase);
	CGEventSetIntegerValueField(event, kCGScrollWheelEventMomentumPhase, step.momentum);
	CGEventSetIntegerValueField(event, kCGMouseEventWindowUnderMousePointer, window.windowNumber);
	CGEventSetIntegerValueField(event, kCGMouseEventWindowUnderMousePointerThatCanHandleThisEvent, window.windowNumber);
	CGEventSetTimestamp(event, clock_gettime_nsec_np(CLOCK_UPTIME_RAW));
	NSEvent *made = [NSEvent eventWithCGEvent:event];
	CFRelease(event);
	return made;
}

static napi_value text(napi_env env, const char *value) {
	napi_value result;
	napi_create_string_utf8(env, value, NAPI_AUTO_LENGTH, &result);
	return result;
}

static napi_value fail(napi_env env, const char *message) {
	napi_throw_error(env, NULL, message);
	return NULL;
}

static NSView *viewOf(napi_env env, napi_value handle) {
	bool isBuffer = false;
	napi_is_buffer(env, handle, &isBuffer);
	if (!isBuffer) return nil;
	void *data = NULL;
	size_t length = 0;
	napi_get_buffer_info(env, handle, &data, &length);
	if (length != sizeof(void *)) return nil;
	id view = (__bridge id)(*(void **)data);
	return [view isKindOfClass:[NSView class]] ? view : nil;
}

static BOOL readStep(napi_env env, napi_value item, Step *step) {
	bool isArray = false;
	napi_is_array(env, item, &isArray);
	uint32_t length = 0;
	if (!isArray || napi_get_array_length(env, item, &length) != napi_ok || length != FIELDS) return NO;
	double values[FIELDS];
	for (uint32_t k = 0; k < FIELDS; k++) {
		napi_value value;
		napi_get_element(env, item, k, &value);
		if (napi_get_value_double(env, value, &values[k]) != napi_ok) return NO;
	}
	*step = (Step){(int32_t)values[0], (int32_t)values[1], (int32_t)values[2], (int32_t)values[3], values[4]};
	return step->afterMs >= 0;
}

static napi_value play(napi_env env, napi_callback_info info) {
	size_t argc = 4;
	napi_value args[4];
	napi_get_cb_info(env, info, &argc, args, NULL, NULL);
	if (argc < 4) return fail(env, "play(windowHandle, x, y, steps)");
	NSView *view = viewOf(env, args[0]);
	NSWindow *window = view.window;
	if (window == nil) return fail(env, "the handle is no view of a window of this process");
	double x = 0, y = 0;
	napi_get_value_double(env, args[1], &x);
	napi_get_value_double(env, args[2], &y);
	uint32_t count = 0;
	if (napi_get_array_length(env, args[3], &count) != napi_ok || count == 0 || count > MAX_EVENTS) return fail(env, "steps: 1 to 4096 of [phase, momentum, dx, dy, afterMs]");
	NSMutableArray<NSValue *> *steps = [NSMutableArray arrayWithCapacity:count];
	for (uint32_t i = 0; i < count; i++) {
		napi_value item;
		napi_get_element(env, args[3], i, &item);
		Step step;
		if (!readStep(env, item, &step)) return fail(env, "a step is [phase, momentum, dx, dy, afterMs]");
		[steps addObject:[NSValue valueWithBytes:&step objCType:@encode(Step)]];
	}
	NSPoint inWindow = [view convertPoint:NSMakePoint(x, view.isFlipped ? y : view.bounds.size.height - y) toView:nil];
	id<NSObject> awake = [[NSProcessInfo processInfo] beginActivityWithOptions:NSActivityUserInitiatedAllowingIdleSystemSleep | NSActivityLatencyCritical reason:@"trackpad self-test"];
	dispatch_time_t start = dispatch_time(DISPATCH_TIME_NOW, 0);
	double at = 0;
	NSUInteger left = steps.count;
	for (NSValue *boxed in steps) {
		Step step;
		[boxed getValue:&step];
		at += step.afterMs;
		BOOL last = --left == 0;
		dispatch_source_t timer = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, DISPATCH_TIMER_STRICT, dispatch_get_main_queue());
		dispatch_source_set_timer(timer, dispatch_time(start, (int64_t)(at * NSEC_PER_MSEC)), DISPATCH_TIME_FOREVER, 0);
		dispatch_source_set_event_handler(timer, ^{
			dispatch_source_cancel(timer);
			NSEvent *event = scrollEvent(window, inWindow, step);
			if (event != nil) [window sendEvent:event];
			if (last) [[NSProcessInfo processInfo] endActivity:awake];
		});
		dispatch_resume(timer);
	}
	napi_value total;
	napi_create_double(env, at, &total);
	return total;
}

static napi_value init(napi_env env, napi_value exports) {
	napi_value value;
	napi_create_function(env, "play", NAPI_AUTO_LENGTH, play, NULL, &value);
	napi_set_named_property(env, exports, "play", value);
	napi_set_named_property(env, exports, "build", text(env, SELFTEST_BUILD));
	return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
