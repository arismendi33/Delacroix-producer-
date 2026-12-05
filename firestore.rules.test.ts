/**
 * Security Rules Verification Spec for Go Delivery Firestore Database
 * Validates the Dirty Dozen security invariants defined in security_spec.md.
 */

export const DIRTY_DOZEN_SECURITY_CASES = [
  { name: 'Unauthenticated read on /users/u1', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user read on /users/u1 by u2', expected: 'PERMISSION_DENIED' },
  { name: 'Spoofed admin email with email_verified: false', expected: 'PERMISSION_DENIED' },
  { name: 'Self-assigned admin role on create', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection (isVerified: true)', expected: 'PERMISSION_DENIED' },
  { name: 'Client-supplied timestamp forgery on create', expected: 'PERMISSION_DENIED' },
  { name: 'Blocked user attempting self-update', expected: 'PERMISSION_DENIED' },
  { name: 'Mismatched uid field in /users/u1 payload', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin unfiltered list query on /users', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin create on /live_broadcasts/b1', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin unfiltered list query on /live_broadcasts', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin write on /app_runtime_config/global', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-driver read/list on /driver_presence/d1 by d2', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid coordinate bounds (lat: 999) in /driver_presence/d1', expected: 'PERMISSION_DENIED' }
] as const;
