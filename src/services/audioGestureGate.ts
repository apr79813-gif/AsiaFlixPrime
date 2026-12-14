// Shared browser user-gesture gate for Web Audio API (AudioContext)
// Prevents Chromium "The AudioContext was not allowed to start" autoplay console spam
// by ensuring AudioContext is created/resumed only after an explicit user gesture.

let gestureUnlocked = false;
let listenersInstalled = false;

function hasNativeUserActivation(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = (
    navigator as unknown as {
      userActivation?: { hasBeenActive?: boolean; isActive?: boolean };
    }
  ).userActivation;
  return Boolean(ua?.isActive || ua?.hasBeenActive);
}

export function installAudioGestureGate(): void {
  if (typeof window === 'undefined' || listenersInstalled) return;
  listenersInstalled = true;

  const unlock = () => {
    gestureUnlocked = true;
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('click', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    window.removeEventListener('touchstart', unlock, true);
  };

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('click', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
}

if (typeof window !== 'undefined') {
  installAudioGestureGate();
}

export function markAudioGestureUnlocked(): void {
  gestureUnlocked = true;
}

export function canStartAudioContext(): boolean {
  if (typeof window === 'undefined') return false;
  installAudioGestureGate();
  return gestureUnlocked || hasNativeUserActivation();
}
