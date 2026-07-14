import { signUpFormSchema, signInFormSchema } from '@/lib/validation/auth';
import { createGroupFormSchema, placeholderNameSchema } from '@/lib/validation/group';

describe('lib/validation/auth', () => {
  describe('signUpFormSchema', () => {
    it('accepts valid data', () => {
      const r = signUpFormSchema.safeParse({
        display_name: 'Alice',
        email: 'alice@test.local',
        password: 'password123',
      });
      expect(r.success).toBe(true);
    });

    it('rejects password shorter than 8 chars with UI-SPEC copy', () => {
      const r = signUpFormSchema.safeParse({
        display_name: 'Alice',
        email: 'alice@test.local',
        password: 'short',
      });
      expect(r.success).toBe(false);
      if (!r.success) {
        const passwordIssue = r.error.issues.find((i) => i.path[0] === 'password');
        // UI-SPEC error line 248
        expect(passwordIssue?.message).toBe('Password needs at least 8 characters.');
      }
    });

    it('rejects missing display_name with UI-SPEC-style copy', () => {
      const r = signUpFormSchema.safeParse({
        display_name: '',
        email: 'alice@test.local',
        password: 'password123',
      });
      expect(r.success).toBe(false);
      if (!r.success) {
        const nameIssue = r.error.issues.find((i) => i.path[0] === 'display_name');
        expect(nameIssue?.message).toBe('Display name is required.');
      }
    });

    it('rejects whitespace-only display_name after trim', () => {
      const r = signUpFormSchema.safeParse({
        display_name: '   ',
        email: 'alice@test.local',
        password: 'password123',
      });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error.issues.find((i) => i.path[0] === 'display_name')?.message).toBe(
          'Display name is required.',
        );
      }
    });

    it('normalizes email to lowercase + trimmed', () => {
      const r = signUpFormSchema.safeParse({
        display_name: 'Alice',
        email: '  ALICE@Test.Local  ',
        password: 'password123',
      });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.email).toBe('alice@test.local');
    });

    it('rejects invalid email shape', () => {
      const r = signUpFormSchema.safeParse({
        display_name: 'Alice',
        email: 'not-an-email',
        password: 'password123',
      });
      expect(r.success).toBe(false);
    });
  });

  describe('signInFormSchema', () => {
    it('does NOT enforce min-8 password (existing users may have shorter passwords)', () => {
      const r = signInFormSchema.safeParse({
        email: 'a@b.co',
        password: 'short',
      });
      expect(r.success).toBe(true);
    });

    it('requires non-empty password', () => {
      const r = signInFormSchema.safeParse({
        email: 'a@b.co',
        password: '',
      });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error.issues.find((i) => i.path[0] === 'password')?.message).toBe(
          'Password is required.',
        );
      }
    });
  });
});

describe('lib/validation/group.createGroupFormSchema', () => {
  it('accepts USD as settle-up currency', () => {
    const r = createGroupFormSchema.safeParse({ name: 'Trip', settlement_currency: 'USD' });
    expect(r.success).toBe(true);
  });

  it('accepts EUR + JPY as settle-up currencies (Frankfurter coverage)', () => {
    expect(createGroupFormSchema.safeParse({ name: 'T', settlement_currency: 'EUR' }).success).toBe(
      true,
    );
    expect(createGroupFormSchema.safeParse({ name: 'T', settlement_currency: 'JPY' }).success).toBe(
      true,
    );
  });

  it('rejects empty name with UI-SPEC copy', () => {
    const r = createGroupFormSchema.safeParse({ name: '', settlement_currency: 'USD' });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.find((i) => i.path[0] === 'name')?.message).toBe(
        'Group name is required.',
      );
    }
  });

  it('rejects unsupported currency (XYZ — not in Frankfurter list)', () => {
    const r = createGroupFormSchema.safeParse({ name: 'T', settlement_currency: 'XYZ' });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.find((i) => i.path[0] === 'settlement_currency')?.message).toBe(
        'Currency is not supported.',
      );
    }
  });

  it('rejects lowercase currency (shape check)', () => {
    const r = createGroupFormSchema.safeParse({ name: 'T', settlement_currency: 'usd' });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.find((i) => i.path[0] === 'settlement_currency')?.message).toBe(
        'Choose a settle-up currency.',
      );
    }
  });

  it('rejects overlong group name (> 80 chars)', () => {
    const r = createGroupFormSchema.safeParse({
      name: 'a'.repeat(81),
      settlement_currency: 'USD',
    });
    expect(r.success).toBe(false);
  });
});

describe('lib/validation/group.placeholderNameSchema', () => {
  it('accepts a valid name', () => {
    expect(placeholderNameSchema.safeParse('Bob').success).toBe(true);
  });

  it('rejects empty with UI-SPEC copy', () => {
    const r = placeholderNameSchema.safeParse('');
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe('Name is required.');
  });

  it('trims and accepts', () => {
    const r = placeholderNameSchema.safeParse('  Bob  ');
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toBe('Bob');
  });
});
