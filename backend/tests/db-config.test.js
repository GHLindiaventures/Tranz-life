import { describe, expect, it } from 'vitest';
import { pgPoolConfig } from '../src/db/index.js';

describe('pgPoolConfig', () => {
  it('enables TLS without strict chain error for Supabase session/pooler URLs', () => {
    const plain = pgPoolConfig('postgresql://postgres.ref:pw@aws-0-ap-south-1.pooler.supabase.com:5432/postgres');
    expect(plain.ssl).toEqual({ rejectUnauthorized: false });

    const withRequire = pgPoolConfig('postgresql://postgres:pw@db.ref.supabase.co:5432/postgres?sslmode=require');
    expect(withRequire.ssl).toEqual({ rejectUnauthorized: false });
    expect(withRequire.connectionString).not.toContain('sslmode=require');
  });

  it('keeps local and explicit strict SSL URLs untouched', () => {
    const local = pgPoolConfig('postgresql://postgres:root@localhost:5432/tranzlife');
    expect(local.ssl).toBeUndefined();

    const strict = pgPoolConfig('postgresql://postgres:pw@db.ref.supabase.co:5432/postgres?sslmode=verify-full');
    expect(strict.ssl).toBeUndefined();
    expect(strict.connectionString).toContain('sslmode=verify-full');
  });
});
