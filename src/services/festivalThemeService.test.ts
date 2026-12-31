import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEW_YEAR_2027_START,
  NEW_YEAR_2027_END,
  detectActiveFestival,
  isNewYear2027WindowActive,
  isNewYear2027CountdownActive,
  getNewYear2027CountdownMs,
  formatCountdownHms,
} from './festivalThemeService';

test('New Year 2027 obeys strict 24-hour IST timestamp window', () => {
  // Verify exact 24h duration
  assert.equal(NEW_YEAR_2027_END - NEW_YEAR_2027_START, 24 * 60 * 60 * 1000);

  // Dec 31, 2026 afternoon IST -> MUST NOT show Happy New Year
  const dec31Noon = new Date('2026-12-31T12:00:00+05:30');
  assert.equal(isNewYear2027WindowActive(dec31Noon), false);
  assert.equal(isNewYear2027CountdownActive(dec31Noon), true);
  assert.equal(detectActiveFestival(dec31Noon, { allowOwnerPreview: false }), null);

  // 1 second before midnight IST -> STILL countdown only
  const beforeMidnight = new Date('2026-12-31T23:59:59+05:30');
  assert.equal(isNewYear2027WindowActive(beforeMidnight), false);
  assert.equal(isNewYear2027CountdownActive(beforeMidnight), true);
  assert.equal(getNewYear2027CountdownMs(beforeMidnight), 1000);
  assert.equal(formatCountdownHms(1000), '00:00:01');
  assert.equal(detectActiveFestival(beforeMidnight, { allowOwnerPreview: false }), null);

  // Exact midnight Jan 1, 2027 00:00:00 IST -> ACTIVE
  const midnight = new Date('2027-01-01T00:00:00+05:30');
  assert.equal(isNewYear2027WindowActive(midnight), true);
  assert.equal(isNewYear2027CountdownActive(midnight), false);
  assert.equal(detectActiveFestival(midnight, { allowOwnerPreview: false })?.id, 'new_year');

  // 1 second before end (Jan 1, 2027 23:59:59 IST) -> STILL ACTIVE
  const endMinusOne = new Date('2027-01-01T23:59:59+05:30');
  assert.equal(isNewYear2027WindowActive(endMinusOne), true);
  assert.equal(detectActiveFestival(endMinusOne, { allowOwnerPreview: false })?.id, 'new_year');

  // Exact Jan 2, 2027 00:00:00 IST -> AUTO-DISABLED
  const jan2Midnight = new Date('2027-01-02T00:00:00+05:30');
  assert.equal(isNewYear2027WindowActive(jan2Midnight), false);
  assert.equal(isNewYear2027CountdownActive(jan2Midnight), false);
  assert.equal(detectActiveFestival(jan2Midnight, { allowOwnerPreview: false }), null);

  // Recurring future year check: Dec 31, 2027 must ALSO never trigger prematurely
  const dec31_2027 = new Date('2027-12-31T20:00:00+05:30');
  assert.equal(detectActiveFestival(dec31_2027, { allowOwnerPreview: false }), null);
  const jan1_2028 = new Date('2028-01-01T09:00:00+05:30');
  assert.equal(detectActiveFestival(jan1_2028, { allowOwnerPreview: false })?.id, 'new_year');
});
