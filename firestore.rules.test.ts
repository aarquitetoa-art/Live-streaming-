import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('Security rules contain mandatory default-deny and helper primitives', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isValidId\(id\)/);
});

test('Every Firestore collection in firebase-blueprint.json is secured in firestore.rules', () => {
  const collections = Object.keys(blueprint.firestore);
  assert.ok(collections.length >= 14);
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /match \/private\/\{docId\}/);
  assert.match(rulesText, /match \/follows\/\{followId\}/);
  assert.match(rulesText, /match \/blocks\/\{blockId\}/);
  assert.match(rulesText, /match \/favorites\/\{favoriteId\}/);
  assert.match(rulesText, /match \/rooms\/\{roomId\}/);
  assert.match(rulesText, /match \/messages\/\{messageId\}/);
  assert.match(rulesText, /match \/guests\/\{guestId\}/);
  assert.match(rulesText, /match \/direct_messages\/\{dmId\}/);
  assert.match(rulesText, /match \/notifications\/\{notificationId\}/);
  assert.match(rulesText, /match \/wallet_transactions\/\{txId\}/);
  assert.match(rulesText, /match \/reports\/\{reportId\}/);
  assert.match(rulesText, /match \/audit_logs\/\{logId\}/);
  assert.match(rulesText, /match \/admins\/\{uid\}/);
});

test('Dirty Dozen security invariants are enforced by rule gates', () => {
  // 1. Self-admin escalation blocked
  assert.match(rulesText, /incoming\(\)\.role in \['viewer', 'creator'\]/);
  // 2. Shadow update blocked on users
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['username', 'displayName', 'bio', 'avatarUrl', 'country', 'language', 'role', 'gender', 'interestedIn', 'ageVerified18Plus', 'onboardingCompleted', 'followingCount', 'updatedAt'\]\)/);
  // 3. Wallet ledger immutable
  assert.match(rulesText, /match \/wallet_transactions\/\{txId\}[\s\S]*allow update, delete: if false;/);
  // 4. Terminal room state locked for non-admins
  assert.match(rulesText, /existing\(\)\.status == 'live'/);
  // 5. Audit logs restricted to verified admins
  assert.match(rulesText, /match \/audit_logs\/\{logId\}[\s\S]*allow create: if isValidId\(logId\)\s*&& isAdmin\(\)/);
  // 6. Strict 18+ age gate across ALL countries enforced via request.time and isolated in private account
  assert.match(rulesText, /function isAdultBirthDate\(bd\)/);
  assert.match(rulesText, /request\.time\.year\(\) - int\(bd\[0:4\]\) > 18/);
  assert.match(rulesText, /hasVerifiedAdultPrivateAccount\(userId\)/);
  // 7. Viewing interest & gender allowlists enforced
  assert.match(rulesText, /data\.interestedIn in \['women', 'men', 'both'\]/);
  assert.match(rulesText, /data\.gender in \['female', 'male', 'other'\]/);
  // 8. birthDate PII is NOT permitted in public UserProfile blueprint
  assert.ok(!('birthDate' in blueprint.entities.UserProfile.properties));
  assert.ok('birthDate' in blueprint.entities.UserPrivateAccount.properties);
});
