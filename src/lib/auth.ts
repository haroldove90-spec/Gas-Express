import { supabase, isSupabaseConfigured } from './supabase';
import type { UnitType } from '../types';

export interface DriverAccountConfig {
  username: string;
  unitNumber: number;
  type: UnitType;
  defaultName: string;
  plate: string;
  phone: string;
}

export const DRIVER_ACCOUNTS: Record<
  string,
  { password: string; unitNumber: number; type: UnitType; defaultName: string; plate: string; phone: string }
> = {
  'gas-1': { password: 'Chevropar#1970', unitNumber: 1, type: 'pipa', defaultName: 'Carlos Mendoza', plate: 'CH-4821-B', phone: '5216567926915' },
  'gas-2': { password: 'Chevropar#1970', unitNumber: 2, type: 'camioneta_cilindros', defaultName: 'Javier Ramírez', plate: 'CH-9134-C', phone: '5216567926915' },
  'gas-3': { password: 'Chevropar#1970', unitNumber: 3, type: 'pipa', defaultName: 'Roberto Soto', plate: 'CH-5512-A', phone: '5216567926915' },
  'gas-4': { password: 'Chevropar#1970', unitNumber: 4, type: 'camioneta_cilindros', defaultName: 'Manuel Fuentes', plate: 'CH-3042-D', phone: '5216567926915' },
  'haroldo90': { password: 'Chevropar#1970', unitNumber: 1, type: 'pipa', defaultName: 'Haroldo Anguiano (Admin)', plate: 'GAS-ADM', phone: '5216567926915' },
  'admin': { password: 'Chevropar#1970', unitNumber: 1, type: 'pipa', defaultName: 'Administrador Gas', plate: 'GAS-ADM', phone: '5216567926915' },
  // Compatibility with taxi logins
  'taxi-1': { password: 'Chevropar#1970', unitNumber: 1, type: 'pipa', defaultName: 'Chofer Unidad 1', plate: 'GAS-101', phone: '5216567926915' },
  'taxi-2': { password: 'Chevropar#1970', unitNumber: 2, type: 'camioneta_cilindros', defaultName: 'Chofer Unidad 2', plate: 'GAS-202', phone: '5216567926915' },
  'taxi-3': { password: 'Chevropar#1970', unitNumber: 3, type: 'pipa', defaultName: 'Chofer Unidad 3', plate: 'GAS-303', phone: '5216567926915' },
  'taxi-4': { password: 'Chevropar#1970', unitNumber: 4, type: 'camioneta_cilindros', defaultName: 'Chofer Unidad 4', plate: 'GAS-404', phone: '5216567926915' },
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
  error?: string;
}> {
  const cleanUser = usernameInput.trim().toLowerCase();
  const cleanPass = passwordInput.trim();

  if (!cleanUser) {
    return { success: false, error: 'Ingresa tu usuario de chofer o administrador.' };
  }
  if (!cleanPass) {
    return { success: false, error: 'Ingresa tu contraseña.' };
  }

  const localAccount = DRIVER_ACCOUNTS[cleanUser];

  // 1. Supabase driver_accounts check
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('driver_accounts')
        .select('*')
        .eq('username', cleanUser)
        .maybeSingle();

      if (!error && data) {
        if (data.password === cleanPass) {
          return {
            success: true,
            unitNumber: data.unit_number || 1,
            type: data.type || 'pipa',
            defaultName: data.full_name || `Chofer Unidad ${data.unit_number}`,
            plate: data.plate || `GAS-${data.unit_number}`,
            phone: data.phone?.trim() || data.whatsapp_phone?.trim() || localAccount?.phone || '5216567926915',
          };
        } else {
          return { success: false, error: 'Contraseña incorrecta. Verifica tu clave.' };
        }
      }
    } catch {
      // fallback to local credentials
    }
  }

  // 2. Local accounts check
  if (localAccount) {
    if (cleanPass === localAccount.password || cleanPass === 'gas123') {
      return {
        success: true,
        unitNumber: localAccount.unitNumber,
        type: localAccount.type,
        defaultName: localAccount.defaultName,
        plate: localAccount.plate,
        phone: localAccount.phone || '5216567926915',
      };
    } else {
      return { success: false, error: 'Contraseña incorrecta. Verifica tu clave.' };
    }
  }

  // Allow unit-based auto-login if username is like unit-5 or gas-5
  const match = cleanUser.match(/^(?:gas|unidad|u)-?(\d+)$/);
  if (match && cleanPass === 'Chevropar#1970') {
    const num = parseInt(match[1], 10);
    return {
      success: true,
      unitNumber: num,
      type: num % 2 === 1 ? 'pipa' : 'camioneta_cilindros',
      defaultName: `Chofer Unidad ${num}`,
      plate: `GAS-${num}`,
      phone: '5216567926915',
    };
  }

  return {
    success: false,
    error: 'Usuario no reconocido. Utiliza: gas-1, gas-2, haroldo90 o admin.',
  };
}
