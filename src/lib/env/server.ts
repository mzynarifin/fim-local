// Lokasi: src/lib/env/server.ts
// Level Topologis: L0 (Core Infrastructure — Server-Only Environment Validator)

import 'server-only';
import { z } from 'zod';
import { getPublicEnv } from './client';

const serverOnlyEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(20, 'SUPABASE_SERVICE_ROLE_KEY wajib diisi di environment server.'),
  CRON_SECRET: z
    .string()
    .min(32, 'fim2026_kunci_rahasia_cron_panjang_aman_463799'),
  /**
   * Keputusan Bisnis Final (TC-01A — PRD v1.1 & File 02 v1.4–06 v1.1):
   * Unit pada transaksi KPR dengan pencairan bertahap berubah menjadi SOLD
   * hanya saat pencairan mencapai 100% (FULLY_DISBURSED).
   */
  KPR_SOLD_POLICY_MODE: z.literal('TC-01A').default('TC-01A'),
});

const supabaseAdminEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(20, 'SUPABASE_SERVICE_ROLE_KEY wajib diisi di environment server.'),
});

const demoLoginEnvSchema = z.object({
  DEMO_LOGIN_ENABLED: z
    .enum(['true', 'false'])
    .default(process.env.NODE_ENV === 'production' ? 'false' : 'true')
    .transform((value) => value === 'true'),
  DEMO_ADMIN_EMAIL: z
    .string()
    .email()
    .default('ichsan.admin@fimproperty.local')
    .transform((value) => value.trim().toLowerCase()),
  DEMO_SUPERVISOR_EMAIL: z
    .string()
    .email()
    .default('muzayin.spv@fimproperty.local')
    .transform((value) => value.trim().toLowerCase()),
  DEMO_SALES_EMAIL: z
    .string()
    .email()
    .default('fariz.sales@fimproperty.local')
    .transform((value) => value.trim().toLowerCase()),
});

export interface DemoLoginConfig {
  enabled: boolean;
  emails: {
    ADMIN: string;
    SUPERVISOR: string;
    SALES: string;
  };
}

export type ServerEnv = ReturnType<typeof getPublicEnv> & z.infer<typeof serverOnlyEnvSchema>;
export type SupabaseAdminEnv = ReturnType<typeof getPublicEnv> &
  z.infer<typeof supabaseAdminEnvSchema>;

let cachedServerEnv: ServerEnv | null = null;
let cachedSupabaseAdminEnv: SupabaseAdminEnv | null = null;
let cachedDemoLoginConfig: DemoLoginConfig | null = null;

export function getDemoLoginConfig(): DemoLoginConfig {
  if (cachedDemoLoginConfig) {
    return cachedDemoLoginConfig;
  }

  const parsed = demoLoginEnvSchema.safeParse({
    DEMO_LOGIN_ENABLED: process.env.DEMO_LOGIN_ENABLED,
    DEMO_ADMIN_EMAIL: process.env.DEMO_ADMIN_EMAIL,
    DEMO_SUPERVISOR_EMAIL: process.env.DEMO_SUPERVISOR_EMAIL,
    DEMO_SALES_EMAIL: process.env.DEMO_SALES_EMAIL,
  });

  if (!parsed.success) {
    const formattedErrors = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(
      `[DEMO_LOGIN_ENV_CONFIGURATION_ERROR] Konfigurasi login demo tidak valid: ${formattedErrors}`
    );
  }

  cachedDemoLoginConfig = {
    enabled: parsed.data.DEMO_LOGIN_ENABLED,
    emails: {
      ADMIN: parsed.data.DEMO_ADMIN_EMAIL,
      SUPERVISOR: parsed.data.DEMO_SUPERVISOR_EMAIL,
      SALES: parsed.data.DEMO_SALES_EMAIL,
    },
  };

  return cachedDemoLoginConfig;
}

export function getSupabaseAdminEnv(): SupabaseAdminEnv {
  if (cachedSupabaseAdminEnv) {
    return cachedSupabaseAdminEnv;
  }

  const publicEnv = getPublicEnv();
  const parsed = supabaseAdminEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!parsed.success) {
    const formattedErrors = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(
      `[SUPABASE_ADMIN_ENV_CONFIGURATION_ERROR] Konfigurasi Supabase Admin tidak valid: ${formattedErrors}`
    );
  }

  cachedSupabaseAdminEnv = {
    ...publicEnv,
    ...parsed.data,
  };

  return cachedSupabaseAdminEnv;
}

export function getServerEnv(): ServerEnv {
  if (cachedServerEnv) {
    return cachedServerEnv;
  }

  const publicEnv = getPublicEnv();
  const parsed = serverOnlyEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    CRON_SECRET: process.env.CRON_SECRET,
    KPR_SOLD_POLICY_MODE: process.env.KPR_SOLD_POLICY_MODE ?? 'TC-01A',
  });

  if (!parsed.success) {
    const formattedErrors = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`[SERVER_ENV_CONFIGURATION_ERROR] Konfigurasi environment server tidak valid: ${formattedErrors}`);
  }

  cachedServerEnv = {
    ...publicEnv,
    ...parsed.data,
  };

  return cachedServerEnv;
}
