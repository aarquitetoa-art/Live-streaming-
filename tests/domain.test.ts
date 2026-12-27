import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COIN_PACKS,
  GIFT_CATALOG,
  INTEREST_OPTIONS,
  MINIMUM_SIGNUP_AGE,
  calculateAgeYears,
  calculateCreatorEarningsCents,
  isAdultAge,
} from '../src/shared/catalog.ts';
import { SlidingWindowRateLimiter } from '../src/server/rateLimiter.ts';
import { isSupportedTargetLanguage } from '../src/server/translator.ts';

test('Creator revenue share calculates 70% floor accurately and rejects invalid amounts', () => {
  assert.equal(calculateCreatorEarningsCents(100), 70);
  assert.equal(calculateCreatorEarningsCents(250), 175);
  assert.equal(calculateCreatorEarningsCents(0), 0);
  assert.equal(calculateCreatorEarningsCents(-50), 0);
  assert.equal(calculateCreatorEarningsCents(Number.NaN), 0);
});

test('Gift catalog and coin packs maintain valid positive pricing invariants', () => {
  assert.ok(GIFT_CATALOG.length >= 4);
  for (const gift of GIFT_CATALOG) {
    assert.ok(gift.coinCost > 0);
    assert.ok(gift.name.pt && gift.name.en && gift.name.es);
  }
  for (const pack of COIN_PACKS) {
    assert.ok(pack.coins > 0 && pack.priceUsdCents > 0);
  }
});

test('SlidingWindowRateLimiter blocks bursts beyond limit and recovers after window expires', () => {
  const limiter = new SlidingWindowRateLimiter(3, 1000);
  assert.equal(limiter.allow('user_1:room_a', 100), true);
  assert.equal(limiter.allow('user_1:room_a', 200), true);
  assert.equal(limiter.allow('user_1:room_a', 300), true);
  assert.equal(limiter.allow('user_1:room_a', 400), false);
  // After 1000ms window passes
  assert.equal(limiter.allow('user_1:room_a', 1500), true);
});

test('Translation language allowlist accepts only supported target codes', () => {
  assert.equal(isSupportedTargetLanguage('pt'), true);
  assert.equal(isSupportedTargetLanguage('en'), true);
  assert.equal(isSupportedTargetLanguage('es'), true);
  assert.equal(isSupportedTargetLanguage('xx'), false);
  assert.equal(isSupportedTargetLanguage(''), false);
});

test('Strict 18+ age verification enforces calendar boundaries and rejects invalid dates for all countries', () => {
  const refDate = new Date('2026-12-27T12:00:00.000Z');
  assert.equal(MINIMUM_SIGNUP_AGE, 18);
  // Exactly 18 years old today -> allowed
  assert.equal(calculateAgeYears('2008-12-27', refDate), 18);
  assert.equal(isAdultAge('2008-12-27', refDate), true);
  // Turns 18 tomorrow -> rejected
  assert.equal(calculateAgeYears('2008-12-28', refDate), 17);
  assert.equal(isAdultAge('2008-12-28', refDate), false);
  // Older adult -> allowed
  assert.equal(isAdultAge('1990-05-10', refDate), true);
  // Impossible calendar date, future date, malformed date -> rejected
  assert.equal(isAdultAge('2000-02-30', refDate), false);
  assert.equal(isAdultAge('2030-01-01', refDate), false);
  assert.equal(isAdultAge('not-a-date', refDate), false);
  assert.equal(isAdultAge('', refDate), false);
  // Interest options must contain women, men, both
  assert.deepEqual(
    INTEREST_OPTIONS.map((o) => o.id),
    ['women', 'men', 'both'],
  );
});
