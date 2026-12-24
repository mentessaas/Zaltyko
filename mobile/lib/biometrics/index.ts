// The lock of the app: face, finger or the code of the phone, on by default.
// It asks after half a minute away, also when the app was closed in between.
// Less would be a nuisance (looking at a message), more would be careless.

import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const ENABLED_KEY = 'biometric_lock_enabled';
const LAST_ACTIVE_KEY = 'last_active_at';

export async function isLockEnabled(): Promise<boolean> {
  try {
    const v = await SecureStore.getItemAsync(ENABLED_KEY);
    // On until she turns it off in her account.
    if (v === null) return true;
    return v === '1';
  } catch {
    // Not being able to read it is no reason to leave the door open.
    return true;
  }
}

export async function setLockEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(ENABLED_KEY, enabled ? '1' : '0');
}

export async function recordActiveNow(): Promise<void> {
  await SecureStore.setItemAsync(LAST_ACTIVE_KEY, Date.now().toString());
}

export async function secondsSinceLastActive(): Promise<number | null> {
  try {
    const v = await SecureStore.getItemAsync(LAST_ACTIVE_KEY);
    if (!v) return null;
    return Math.floor((Date.now() - Number(v)) / 1000);
  } catch {
    return null;
  }
}

/** A face, a finger or at least a code: without any of them there is nothing to lock with. */
export async function canLock(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

export async function authenticate(reason: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar el código',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

/** On, possible, and she has been away for longer than this. */
export async function needsReauth(thresholdSec = 30): Promise<boolean> {
  if (!(await isLockEnabled()) || !(await canLock())) return false;
  const since = await secondsSinceLastActive();
  // Before now: somebody has put the clock of the phone back.
  return since === null || since < 0 || since > thresholdSec;
}
