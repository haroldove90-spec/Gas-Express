import React, { useState } from 'react';
import { Eye, EyeOff, Flame, Truck, User, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { verifyDriverCredentials } from '../lib/auth';
import type { CustomerProfile, DriverProfile, GasUnit } from '../types';

interface RoleSelectorScreenProps {
  units: GasUnit[];
  savedPassenger: CustomerProfile | null;
  savedDriver: DriverProfile | null;
  onEnterPassenger: (profile: CustomerProfile) => void;
  onEnterDriver: (profile: DriverProfile) => Promise<void>;
}

export const RoleSelectorScreen: React.FC<RoleSelectorScreenProps> = ({
  savedPassenger,
  savedDriver,
  onEnterPassenger,
  onEnterDriver,
}) => {
  const [modalRole, setModalRole] = useState<'customer' | 'driver' | null>(null);

  // Customer quick-access form state
  const [cName, setCName] = useState(savedPassenger?.name || '');
  const [cPhone, setCPhone] = useState(savedPassenger?.phone || '');
  const [cError, setCError] = useState('');

  // Driver credentials login form state
  const [dUsername, setDUsername] = useState(savedDriver?.username || '');
  const [dPassword, setDPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [dError, setDError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCustomerCardClick = () => {
    if (savedPassenger?.name && savedPassenger?.phone) {
      onEnterPassenger(savedPassenger);
      return;
    }
    setCError('');
    setModalRole('customer');
  };

  const handleDriverCardClick = () => {
    setDError('');
    setDPassword('');
    setModalRole('driver');
  };

  const handleCustomerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = cName.trim();
    const cleanPhone = cPhone.trim();
    if (!cleanName) {
      setCError('Ingresa tu nombre para continuar.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setCError('Ingresa un número de WhatsApp / teléfono válido.');
      return;
    }
    const id =
      savedPassenger?.id || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    onEnterPassenger({ id, name: cleanName, phone: cleanPhone });
    setModalRole(null);
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDError('');
    setSubmitting(true);

    try {
      const res = await verifyDriverCredentials(dUsername, dPassword);
      if (!res.success || !res.unitNumber) {
        setDError(res.error || 'Credenciales no válidas.');
        setSubmitting(false);
        return;
      }

      const profile: DriverProfile = {
        unitNumber: res.unitNumber,
        type: res.type || 'pipa',
        username: dUsername.trim().toLowerCase(),
        name: res.defaultName || `Chofer Unidad ${res.unitNumber}`,
        phone: res.phone || '5216567926915',
        plate: res.plate || `GAS-${res.unitNumber}`,
      };

      await onEnterDriver(profile);
      setModalRole(null);
    } catch (err) {
      setDError(err instanceof Error ? err.message : 'Error iniciando sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-neutral-50 flex flex-col items-center justify-center px-4 py-10 sm:px-8">
      {/* Brand Emblem */}
      <div className="mb-8 sm:mb-10 flex flex-col items-center text-center">
        <BrandLogo className="scale-125 mb-2" />
        <p className="text-xs sm:text-sm text-neutral-500 font-medium max-w-xs mt-2">
          Solicitud de gas LP a domicilio y rastreo en tiempo real de pipas y camionetas de cilindros
        </p>
      </div>

      {/* Role Selector Grid */}
      <section
        aria-label="Acceso por roles"
        className="w-full max-w-4xl grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6"
      >
        {/* Customer Card */}
        <button
          type="button"
          onClick={handleCustomerCardClick}
          className="group flex flex-col items-center justify-center gap-4 min-h-[190px] rounded-3xl bg-white border border-neutral-200 hover:border-blue-600 hover:shadow-xl active:scale-[0.98] p-6 transition-all cursor-pointer shadow-sm text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors shadow-xs">
            <Flame className="w-8 h-8 fill-amber-400 text-amber-400 group-hover:text-amber-300 group-hover:fill-amber-300" />
          </div>
          <div>
            <span className="font-display text-xl font-extrabold text-neutral-900 block">
              Soy Cliente
            </span>
            <span className="text-xs text-neutral-500 mt-1 block">
              Pedir gas a domicilio (Pipa o Cilindro)
            </span>
          </div>
        </button>

        {/* Driver / Fleet Card */}
        <button
          type="button"
          onClick={handleDriverCardClick}
          className="group flex flex-col items-center justify-center gap-4 min-h-[190px] rounded-3xl bg-gradient-to-br from-neutral-900 to-neutral-800 hover:shadow-xl active:scale-[0.98] p-6 transition-all cursor-pointer shadow-sm text-center text-white"
        >
          <div className="w-16 h-16 rounded-2xl bg-white/10 text-white flex items-center justify-center group-hover:bg-blue-600 transition-colors shadow-xs">
            <Truck className="w-8 h-8 text-amber-300" />
          </div>
          <div>
            <span className="font-display text-xl font-extrabold text-white block">
              Soy Chofer / Operador
            </span>
            <span className="text-xs text-neutral-400 mt-1 block">
              Atender pedidos de pipa o camioneta
            </span>
          </div>
        </button>
      </section>

      {/* Customer Quick Access Modal */}
      {modalRole === 'customer' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCustomerSubmit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-neutral-200 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-display font-bold text-neutral-900">
                  Pedir Gas a Domicilio
                </h2>
                <p className="text-xs text-neutral-500">
                  Ingresa tus datos para registrar tus entregas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRole(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-neutral-100 text-neutral-600 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Tu Nombre Completo
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Ej. María González"
                  maxLength={80}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-neutral-300 bg-white text-neutral-900 text-base focus:outline-none focus:border-blue-600"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Teléfono de Contacto / WhatsApp
                </label>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="Ej. 656 123 4567"
                  maxLength={25}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-neutral-300 bg-white text-neutral-900 text-base font-mono focus:outline-none focus:border-blue-600"
                />
              </div>

              {cError && (
                <p role="alert" className="text-xs font-bold text-red-600">
                  {cError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full min-h-[52px] rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-display font-bold text-base shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
            >
              Continuar al Mapa
            </button>
          </form>
        </div>
      )}

      {/* Driver Login Modal */}
      {modalRole === 'driver' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleDriverSubmit(e)}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-neutral-200 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-display font-bold text-neutral-900">
                  Acceso para Operadores
                </h2>
                <p className="text-xs text-neutral-500">
                  Ingresa tu usuario y clave de unidad
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRole(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-neutral-100 text-neutral-600 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Usuario de Chofer o Administrador
                </label>
                <div className="relative">
                  <input
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={dUsername}
                    onChange={(e) => setDUsername(e.target.value)}
                    placeholder="Ej. gas-1, gas-2, admin, haroldo90..."
                    maxLength={40}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-neutral-300 bg-white text-neutral-900 text-base font-mono focus:outline-none focus:border-blue-600"
                    autoFocus
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none">
                    <User className="w-4 h-4" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Contraseña / Clave
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={dPassword}
                    onChange={(e) => setDPassword(e.target.value)}
                    placeholder="Ingresa tu clave"
                    maxLength={50}
                    className="w-full min-h-[48px] px-4 pr-11 rounded-xl border border-neutral-300 bg-white text-neutral-900 text-base font-mono focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-black cursor-pointer transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5 text-neutral-600" />
                    ) : (
                      <Eye className="w-5 h-5 text-neutral-500" />
                    )}
                  </button>
                </div>
              </div>

              {dError && (
                <p role="alert" className="text-xs font-bold text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200">
                  {dError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[52px] rounded-2xl bg-neutral-900 hover:bg-black text-white font-display font-bold text-base shadow-lg transition-all cursor-pointer"
            >
              {submitting ? 'Verificando...' : 'Iniciar Turno'}
            </button>

            <p className="text-[11px] text-neutral-500 text-center">
              Usuarios de prueba: <span className="font-mono font-semibold text-black">gas-1</span>,{' '}
              <span className="font-mono font-semibold text-black">gas-2</span>,{' '}
              <span className="font-mono font-semibold text-black">admin</span> o{' '}
              <span className="font-mono font-semibold text-black">haroldo90</span>
            </p>
          </form>
        </div>
      )}
    </main>
  );
};
