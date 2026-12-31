import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectClientDeviceType,
  detectDeviceOs,
  detectIsIosDevice,
  isNativeAndroidApk,
  isNativeDesktopApp,
  isValidDeviceId,
} from './deviceIdentity';
import {
  evaluateDeviceSlotBinding,
  resolveVerifiedDeviceType,
  MAX_DEMO_DURATION_MS,
} from '../../functions/api/_deviceAuth';

test('device OS and category detection accurately distinguishes mobile and desktop', () => {
  assert.equal(detectDeviceOs('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), 'android');
  assert.equal(detectDeviceOs('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'windows');
  assert.equal(detectDeviceOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)'), 'macos');
  assert.equal(detectIsIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
  assert.equal(detectIsIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', 5), true);

  assert.equal(detectClientDeviceType('AsiaFlixNativeAPK/3.5 (Android 14)'), 'mobile');
  assert.equal(detectClientDeviceType('AsiaFlixNativeIOS/2.8'), 'mobile');
  assert.equal(detectClientDeviceType('AsiaFlixNativeDesktop/2.8 (Windows NT 10.0)'), 'desktop');
  assert.equal(detectClientDeviceType('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
  assert.equal(detectClientDeviceType('Mozilla/5.0 (Linux; Android 13; SM-G991B)'), 'mobile');
});

test('Electron desktop exposing window.AsiaFlixNative is never misclassified as Android APK', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setMockNav = (value: unknown) => {
    Object.defineProperty(globalThis, 'navigator', {
      value,
      configurable: true,
      writable: true,
    });
  };
  try {
    (globalThis as { window?: unknown }).window = {
      AsiaFlixNative: { getDeviceId: () => 'desk-123456' },
      __ASIAFLIX_NATIVE_DESKTOP__: true,
    };
    setMockNav({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AsiaFlixNativeDesktop/2.8',
    });
    assert.equal(isNativeDesktopApp(), true);
    assert.equal(isNativeAndroidApk(), false);
    assert.equal(detectClientDeviceType(), 'desktop');

    // iOS native wrapper exposing bridge must also NOT be treated as Android APK
    (globalThis as { window?: unknown }).window = {
      AsiaFlixNative: { getDeviceId: () => 'ios-123456' },
    };
    setMockNav({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AsiaFlixNativeIOS/2.8',
    });
    assert.equal(isNativeDesktopApp(), false);
    assert.equal(isNativeAndroidApk(), false);
    assert.equal(detectClientDeviceType(), 'mobile');
  } finally {
    if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWindow;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
    else delete (globalThis as { navigator?: unknown }).navigator;
  }
});

test('server-side UA cross-check blocks device type spoofing', () => {
  const okMob = resolveVerifiedDeviceType('mobile', 'Mozilla/5.0 (Linux; Android 14)');
  assert.equal(okMob.ok, true);
  if (okMob.ok) assert.equal(okMob.deviceType, 'mobile');

  const spoofDesk = resolveVerifiedDeviceType('desktop', 'Mozilla/5.0 (Linux; Android 14)');
  assert.equal(spoofDesk.ok, false);
  if (!spoofDesk.ok) assert.equal(spoofDesk.code, 'DEVICE_TYPE_SPOOFED');

  const spoofMob = resolveVerifiedDeviceType('mobile', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  assert.equal(spoofMob.ok, false);
});

test('strict 2-device limit allows 1 phone + 1 desktop and rejects any 2nd phone or 2nd PC', () => {
  // Bind first phone
  const r1 = evaluateDeviceSlotBinding(null, 'phone-1', 'mobile');
  assert.equal(r1.ok, true);
  if (!r1.ok) return;
  assert.equal(r1.boundMobileDeviceId, 'phone-1');
  assert.equal(r1.boundDesktopDeviceId, null);

  // Re-login same phone succeeds
  const r1Again = evaluateDeviceSlotBinding(r1, 'phone-1', 'mobile');
  assert.equal(r1Again.ok, true);

  // Second phone MUST be rejected with DEVICE_LIMIT_MOBILE
  const r2Phone = evaluateDeviceSlotBinding(r1, 'phone-2', 'mobile');
  assert.equal(r2Phone.ok, false);
  if (!r2Phone.ok) {
    assert.equal(r2Phone.code, 'DEVICE_LIMIT_MOBILE');
    assert.match(r2Phone.message, /Phone limit reached/);
  }

  // Bind first desktop alongside phone-1 (must NOT wipe phone-1)
  const r1Desk = evaluateDeviceSlotBinding(r1, 'pc-1', 'desktop');
  assert.equal(r1Desk.ok, true);
  if (!r1Desk.ok) return;
  assert.equal(r1Desk.boundMobileDeviceId, 'phone-1');
  assert.equal(r1Desk.boundDesktopDeviceId, 'pc-1');

  // Re-login same desktop succeeds
  const r1DeskAgain = evaluateDeviceSlotBinding(r1Desk, 'pc-1', 'desktop');
  assert.equal(r1DeskAgain.ok, true);

  // Second desktop MUST be rejected with DEVICE_LIMIT_DESKTOP
  const r2Desk = evaluateDeviceSlotBinding(r1Desk, 'pc-2', 'desktop');
  assert.equal(r2Desk.ok, false);
  if (!r2Desk.ok) {
    assert.equal(r2Desk.code, 'DEVICE_LIMIT_DESKTOP');
    assert.match(r2Desk.message, /Desktop limit reached/);
  }

  // Valid device ID helper and 12h max demo cap
  assert.equal(isValidDeviceId('afp-12345678-abcd'), true);
  assert.equal(isValidDeviceId('bad'), false);
  assert.equal(MAX_DEMO_DURATION_MS, 12 * 60 * 60 * 1000);
});
