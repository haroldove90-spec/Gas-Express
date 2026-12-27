import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { BrandLogo } from './components/BrandLogo';
import { DriverWorkspace } from './components/DriverWorkspace';
import { PassengerWorkspace } from './components/PassengerWorkspace';
import { RoleSelectorScreen } from './components/RoleSelectorScreen';
import { useDispatchSync } from './hooks/useDispatchSync';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type { DriverProfile, CustomerProfile, UserRole } from './types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

const CUSTOMER_STORAGE_KEY = 'gas_express_customer_profile';
const DRIVER_STORAGE_KEY = 'gas_express_driver_profile';
const ACTIVE_ROLE_KEY = 'gas_express_active_role';

function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function isDriverAdmin(profile: DriverProfile | null): boolean {
  if (!profile) return false;
  if (profile.role === 'admin') return true;
  const u = (profile.username || '').trim().toLowerCase();
  return u === 'admin' || u === 'haroldo90';
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(
    () =>
      loadJson<CustomerProfile>(CUSTOMER_STORAGE_KEY) ||
      loadJson<CustomerProfile>('taxis_unidos_passenger_profile')
  );
  const [driverProfile, setDriverProfile] = useState<DriverProfile | null>(() => {
    const p =
      loadJson<DriverProfile>(DRIVER_STORAGE_KEY) ||
      loadJson<DriverProfile>('taxis_unidos_driver_profile');
    if (p) {
      return {
        ...p,
        phone: p.phone && p.phone.trim() ? p.phone : '5216567926915',
        role: p.role || (isDriverAdmin(p) ? 'admin' : 'driver'),
      };
    }
    return p;
  });
  const [activeRole, setActiveRole] = useState<UserRole | null>(() => {
    const saved =
      localStorage.getItem(ACTIVE_ROLE_KEY) || localStorage.getItem('taxis_unidos_active_role');
    if (
      (saved === 'passenger' || saved === 'customer') &&
      (loadJson(CUSTOMER_STORAGE_KEY) || loadJson('taxis_unidos_passenger_profile'))
    ) {
      return 'customer';
    }
    if (
      saved === 'driver' &&
      (loadJson(DRIVER_STORAGE_KEY) || loadJson('taxis_unidos_driver_profile'))
    ) {
      return 'driver';
    }
    return null;
  });

  const dispatch = useDispatchSync({
    role: activeRole,
    customerId: customerProfile?.id ?? null,
    driverUnitNumber: driverProfile?.unitNumber ?? null,
    driverUnitType: driverProfile?.type ?? null,
    isAdmin: isDriverAdmin(driverProfile),
  });

  // Splash screen settles cleanly in 900ms
  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), 900);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

  // Listen for Google Maps Platform Demo Key quota exceeded events
  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Re-register driver session safely on mount if restored from localStorage (preserves busy state)
  useEffect(() => {
    if (activeRole === 'driver' && driverProfile && !isDriverAdmin(driverProfile)) {
      void dispatch
        .registerDriverSession(
          driverProfile.unitNumber,
          driverProfile.name,
          driverProfile.phone,
          'available',
          driverProfile.plate,
          driverProfile.type
        )
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnterCustomer = (profile: CustomerProfile) => {
    localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(profile));
    localStorage.setItem(ACTIVE_ROLE_KEY, 'customer');
    setCustomerProfile(profile);
    setActiveRole('customer');
  };

  const handleUpdateCustomer = (profile: CustomerProfile) => {
    localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(profile));
    setCustomerProfile(profile);
  };

  const handleEnterDriver = async (profile: DriverProfile) => {
    const normalizedProfile: DriverProfile = {
      ...profile,
      role: profile.role || (isDriverAdmin(profile) ? 'admin' : 'driver'),
    };
    if (!isDriverAdmin(normalizedProfile)) {
      await dispatch.registerDriverSession(
        normalizedProfile.unitNumber,
        normalizedProfile.name,
        normalizedProfile.phone,
        'available',
        normalizedProfile.plate,
        normalizedProfile.type
      );
    }
    localStorage.setItem(DRIVER_STORAGE_KEY, JSON.stringify(normalizedProfile));
    localStorage.setItem(ACTIVE_ROLE_KEY, 'driver');
    setDriverProfile(normalizedProfile);
    setActiveRole('driver');
  };

  const handleUpdateDriver = async (profile: DriverProfile) => {
    await dispatch.updateDriverProfile(
      profile.unitNumber,
      profile.name,
      profile.phone,
      profile.plate
    );
    localStorage.setItem(DRIVER_STORAGE_KEY, JSON.stringify(profile));
    setDriverProfile(profile);
  };

  const handleLogout = () => {
    if (activeRole === 'driver' && driverProfile && !isDriverAdmin(driverProfile)) {
      const unit = dispatch.state.units.find((u) => u.unitNumber === driverProfile.unitNumber);
      if (unit && !unit.activeOrderId) {
        void dispatch.setUnitStatus(driverProfile.unitNumber, 'offline').catch(() => {});
      }
    }
    localStorage.removeItem(ACTIVE_ROLE_KEY);
    setActiveRole(null);
  };

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      language="es"
      region="MX"
      libraries={['places', 'routes', 'marker']}
    >
      {/* Google Maps Platform Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-black px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
          Sin conexión a internet — Mostrando datos en caché.
        </div>
      )}

      {/* Splash Screen */}
      {showSplash && (
        <div
          onClick={() => setShowSplash(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-white cursor-pointer"
          role="presentation"
        >
          <div className="animate-splash px-8">
            <BrandLogo className="scale-150" />
          </div>
        </div>
      )}

      {/* Main Role Views */}
      {(activeRole === 'customer' || activeRole === 'passenger') && customerProfile ? (
        <PassengerWorkspace
          profile={customerProfile}
          state={dispatch.state}
          notifications={dispatch.notifications}
          unreadNotificationsCount={dispatch.unreadCount}
          toastNotification={dispatch.toastNotification}
          onDismissToast={dispatch.dismissToast}
          onMarkAllNotificationsRead={dispatch.markAllAsRead}
          onClearNotifications={dispatch.clearNotifications}
          onUpdateProfile={handleUpdateCustomer}
          onCreateRide={dispatch.createOrder}
          onCancelRide={dispatch.cancelOrder}
          onPushNotification={dispatch.pushNotification}
          onConfirmPayment={dispatch.confirmRidePayment}
          onLogout={handleLogout}
        />
      ) : activeRole === 'driver' && driverProfile ? (
        <DriverWorkspace
          profile={driverProfile}
          state={dispatch.state}
          notifications={dispatch.notifications}
          unreadNotificationsCount={dispatch.unreadCount}
          toastNotification={dispatch.toastNotification}
          onDismissToast={dispatch.dismissToast}
          onMarkAllNotificationsRead={dispatch.markAllAsRead}
          onClearNotifications={dispatch.clearNotifications}
          onUpdateProfile={handleUpdateDriver}
          onUpdateAppSettings={dispatch.updateGasSettings}
          onSetUnitStatus={dispatch.setUnitStatus}
          onSendLocation={dispatch.sendDriverLocation}
          onAcceptRide={dispatch.acceptRide}
          onRejectRide={dispatch.rejectRide}
          onUpdateRideStatus={dispatch.updateRideStatus}
          onCompleteOrder={dispatch.completeOrder}
          onReleaseOrder={dispatch.releaseOrder}
          onCancelOrder={dispatch.cancelOrder}
          onAddUnit={dispatch.addFleetUnit}
          onEditUnit={dispatch.editFleetUnit}
          onDeleteUnit={dispatch.deleteFleetUnit}
          onLogout={handleLogout}
        />
      ) : (
        <RoleSelectorScreen
          units={dispatch.state.units}
          savedPassenger={customerProfile}
          savedDriver={driverProfile}
          onEnterPassenger={handleEnterCustomer}
          onEnterDriver={handleEnterDriver}
        />
      )}
    </APIProvider>
  );
}
