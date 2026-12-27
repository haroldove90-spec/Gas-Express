import { supabase, isSupabaseConfigured } from './supabase';
import type { UnitType } from '../types';

export interface DriverAccountConfig {
  username: string;
  unitNumber: number;
  type: UnitType;
  defaultName: string;
  plate: string;
  phone: string;
  role: 'driver' | 'admin';
}

export const DRIVER_ACCOUNTS: Record<
  string,
  {
    password: string;
    unitNumber: number;
    type: UnitType;
    defaultName: string;
    plate: string;
    phone: string;
    role: 'driver' | 'admin';
  }
> = {
  'gas-1': {
    password: 'Chevropar#1970',
    unitNumber: 1,
    type: 'pipa',
    defaultName: 'Carlos Mendoza',
    plate: 'CH-4821-B',
    phone: '5216567926915',
    role: 'driver',
  },
  'gas-2': {
    password: 'Chevropar#1970',
    unitNumber: 2,
    type: 'camioneta_cilindros',
    defaultName: 'Javier Ramírez',
    plate: 'CH-9134-C',
    phone: '5216567926915',
    role: 'driver',
  },
  'gas-3': {
    password: 'Chevropar#1970',
    unitNumber: 3,
    type: 'pipa',
    defaultName: 'Roberto Soto',
    plate: 'CH-5512-A',
    phone: '5216567926915',
    role: 'driver',
  },
  'gas-4': {
    password: 'Chevropar#1970',
    unitNumber: 4,
    type: 'camioneta_cilindros',
    defaultName: 'Manuel Fuentes',
    plate: 'CH-3042-D',
    phone: '5216567926915',
    role: 'driver',
  },
  haroldo90: {
    password: 'Chevropar#1970',
    unitNumber: 1,
    type: 'pipa',
    defaultName: 'Haroldo Anguiano (Admin)',
    plate: 'GAS-ADM',
    phone: '5216567926915',
    role: 'admin',
  },
  admin: {
    password: 'Chevropar#1970',
    unitNumber: 1,
    type: 'pipa',
    defaultName: 'Administrador Gas',
    plate: 'GAS-ADM',
    phone: '5216567926915',
    role: 'admin',
  },
};

export async function verifyDriverCredentials(
  usernameInput: string,
  passwordInput: string
): Promise<{
  success: boolean;
  unitNumber?: number;
  type?: UnitType;
  defaultName?: string;
  plate?: string;
  phone?: string;
  role?: 'driver' | 'admin';
  error?: string;
}> {
  const cleanUser = usernameInput.trim().toLowerCase();
  const cleanPass = passwordInput.trim();

  if (!cleanUser) {
    return { success: false, error: 'Ingresa tu usuario de operador o administrador.' };
  }
  if (!cleanPass) {
    return { success: false, error: 'Ingresa tu contraseña.' };
  }

  const localAccount = DRIVER_ACCOUNTS[cleanUser];

  // 1. Primary check against Supabase driver_accounts table
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('driver_accounts')
        .select('*')
        .eq('username', cleanUser)
        .maybeSingle();

      if (!error && data) {
        if (data.password === cleanPass) {
          const resolvedRole: 'driver' | 'admin' =
            data.role === 'admin' ? 'admin' : 'driver';
          return {
            success: true,
            unitNumber: data.unit_number || 1,
            type: (data.type as UnitType) || 'pipa',
            defaultName: data.full_name || `Operador Unidad ${data.unit_number}`,
            plate: data.plate || `GAS-${data.unit_number}`,
            phone:
              data.phone?.trim() ||
              data.whatsapp_phone?.trim() ||
              localAccount?.phone ||
              '5216567926915',
            role: resolvedRole,
          };
        }
        return { success: false, error: 'Contraseña incorrecta. Verifica tu clave.' };
      }
    } catch {
      // fallback to local credentials if Supabase is temporarily unreachable
    }
  }

  // 2. Fallback local accounts check
  if (localAccount) {
    if (cleanPass === localAccount.password) {
      return {
        success: true,
        unitNumber: localAccount.unitNumber,
        type: localAccount.type,
        defaultName: localAccount.defaultName,
        plate: localAccount.plate,
        phone: localAccount.phone || '5216567926915',
        role: localAccount.role,
      };
    }
    return { success: false, error: 'Contraseña incorrecta. Verifica tu clave.' };
  }

  return {
    success: false,
    error: 'Usuario no encontrado. Verifica tus credenciales con el administrador.',
  };
}
