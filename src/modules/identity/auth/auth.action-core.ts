import type { DemoLoginConfig } from '@/lib/env/demo-login-env';
import { demoRoleMatchesProfile, resolveDemoLoginEmail } from './demo-login';
import { loginFormSchema } from './auth.schemas';
import type { AuthActionResult } from './auth.actions';

interface LoginProfile {
  id: string;
  full_name: string | null;
  system_role: string;
  is_active: boolean;
}

export interface LoginSupabaseClient {
  auth: {
    signInWithPassword(credentials: {
      email: string;
      password: string;
    }): Promise<{
      data: { user: { id: string } | null };
      error: unknown | null;
    }>;
    signOut(): Promise<unknown>;
  };
  from(table: 'profiles'): {
    select(columns: string): {
      eq(column: string, value: string): {
        single(): Promise<{
          data: LoginProfile | null;
          error: unknown | null;
        }>;
      };
    };
  };
}

export interface LoginActionDependencies {
  createSupabaseServerClient: () => Promise<LoginSupabaseClient>;
  getDemoLoginConfig: () => DemoLoginConfig;
  revalidatePath: (path: string, type: 'layout') => void | Promise<void>;
  redirect: (path: string) => never;
}

export async function loginWithEmailPasswordActionWithDependencies(
  _prevState: AuthActionResult | null,
  formData: FormData,
  dependencies: LoginActionDependencies
): Promise<AuthActionResult> {
  const rawInput = {
    email: formData.get('email') || undefined,
    demoRole: formData.get('demoRole') || undefined,
    password: formData.get('password'),
    redirectTo: formData.get('redirectTo') ?? '/dashboard',
  };

  const parsed = loginFormSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      success: false,
      message: 'Mohon periksa kembali email dan password yang Anda masukkan.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const { password, redirectTo, demoRole } = parsed.data;
  let email = parsed.data.email;

  if (demoRole) {
    const demoLoginConfig = dependencies.getDemoLoginConfig();
    if (!demoLoginConfig.enabled) {
      return {
        success: false,
        message: 'Login role demo sedang dinonaktifkan. Gunakan email kerja Anda.',
      };
    }

    email = resolveDemoLoginEmail(demoRole, demoLoginConfig.emails) ?? undefined;
    if (!email) {
      return {
        success: false,
        message: 'Role demo tidak valid. Silakan pilih Admin, Supervisor, atau Sales.',
      };
    }
  }

  if (!email) {
    return {
      success: false,
      message: 'Email kerja atau role demo wajib dipilih.',
    };
  }

  const supabase = await dependencies.createSupabaseServerClient();
  const { data: authData, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError || !authData.user) {
    return {
      success: false,
      message: 'Email atau password salah. Pastikan akun Anda telah terdaftar oleh Admin.',
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, system_role, is_active')
    .eq('id', authData.user.id)
    .single();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return {
      success: false,
      message: 'Profil staf tidak ditemukan di database FIM-Property. Hubungi Administrator.',
    };
  }

  if (!profile.is_active) {
    await supabase.auth.signOut();
    return {
      success: false,
      message: 'Akun Anda berstatus nonaktif (Inactive). Hubungi Administrator FIM-Property.',
    };
  }

  if (demoRole && !demoRoleMatchesProfile(demoRole, profile.system_role)) {
    await supabase.auth.signOut();
    return {
      success: false,
      message: 'Akun demo tidak sesuai dengan role yang dipilih. Hubungi Administrator.',
    };
  }

  await dependencies.revalidatePath('/', 'layout');
  dependencies.redirect(redirectTo);
}
