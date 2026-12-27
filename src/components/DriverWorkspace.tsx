import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  DollarSign,
  Droplet,
  FileText,
  Flame,
  Fuel,
  History,
  Inbox,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Power,
  RotateCw,
  Sliders,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import { AppShell, type NavItem } from './AppShell';
import { DEFAULT_MAP_CENTER, TaxiLiveMap } from './TaxiLiveMap';
import { NotificationsView } from './NotificationsView';
import { NotificationToast } from './NotificationToast';
import { AdminFareSettingsView } from './AdminFareSettingsView';
import { useGeolocation } from '../hooks/useGeolocation';
import type { AppNotification } from '../lib/notifications';
import {
  TANK_LOCATION_LABELS,
  type DispatchState,
  type DriverProfile,
  type GasOrder,
  type GasPricingSettings,
  type OrderStatus,
  type UnitStatus,
} from '../types';

interface DriverWorkspaceProps {
  profile: DriverProfile;
  state: DispatchState;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  toastNotification: AppNotification | null;
  onDismissToast: () => void;
  onMarkAllNotificationsRead: () => void;
  onClearNotifications: () => void;
  onUpdateProfile: (next: DriverProfile) => Promise<void>;
  onUpdateAppSettings?: (patch: Partial<GasPricingSettings>) => Promise<GasPricingSettings>;
  onSetUnitStatus: (unitNumber: number, status: UnitStatus) => Promise<void>;
  onSendLocation: (
    unitNumber: number,
    lat: number,
    lng: number,
    heading?: number | null,
    accuracy?: number | null
  ) => Promise<void>;
  onAcceptRide: (
    orderId: string,
    unitNumber: number,
    driverName: string,
    driverPhone: string
  ) => Promise<any>;
  onRejectRide?: (orderId: string, unitNumber: number) => Promise<void>;
  onUpdateRideStatus: (
    orderId: string,
    unitNumber: number,
    status: OrderStatus
  ) => Promise<any>;
  onCompleteOrder?: (
    orderId: string,
    suppliedLiters?: number,
    finalTotal?: number
  ) => Promise<void>;
  onAddUnit?: (unitData: {
    unitNumber: number;
    type: 'pipa' | 'camioneta_cilindros' | 'mixto';
    driverName: string;
    driverPhone: string;
    plate: string;
    capacityDescription?: string;
  }) => Promise<any>;
  onEditUnit?: (unitNumber: number, data: any) => Promise<void>;
  onDeleteUnit?: (unitNumber: number) => Promise<void>;
  onLogout: () => void;
}

export const DriverWorkspace: React.FC<DriverWorkspaceProps> = ({
  profile,
  state,
  notifications,
  unreadNotificationsCount,
  toastNotification,
  onDismissToast,
  onMarkAllNotificationsRead,
  onClearNotifications,
  onUpdateProfile,
  onUpdateAppSettings,
  onSetUnitStatus,
  onSendLocation,
  onAcceptRide,
  onUpdateRideStatus,
  onCompleteOrder,
  onAddUnit,
  onEditUnit,
  onDeleteUnit,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<
    'panel' | 'requests' | 'notifications' | 'history' | 'profile' | 'admin_settings'
  >('panel');

  const [gpsNotice, setGpsNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Complete Order Modal state
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [suppliedLitersInput, setSuppliedLitersInput] = useState<string>('');
  const [finalTotalInput, setFinalTotalInput] = useState<string>('');

  // Profile Edit state
  const [editName, setEditName] = useState(profile.name);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [editPlate, setEditPlate] = useState(profile.plate || '');
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Find this driver's unit in state
  const myUnit = useMemo(() => {
    return state.units.find((u) => u.unitNumber === profile.unitNumber) ?? null;
  }, [state.units, profile.unitNumber]);

  // Find active order assigned to this unit
  const activeOrder = useMemo(() => {
    const list = state.orders || state.rides || [];
    return list.find(
      (o) =>
        o.assignedUnitNumber === profile.unitNumber &&
        ['assigned', 'en_route', 'arrived', 'supplying'].includes(o.status)
    );
  }, [state.orders, state.rides, profile.unitNumber]);

  // Find pending orders waiting for a unit
  const pendingOrders = useMemo(() => {
    const list = state.orders || state.rides || [];
    return list.filter((o) => o.status === 'pending');
  }, [state.orders, state.rides]);

  // Completed orders by this unit
  const myHistory = useMemo(() => {
    const list = state.orders || state.rides || [];
    return list.filter(
      (o) => o.assignedUnitNumber === profile.unitNumber && o.status === 'completed'
    );
  }, [state.orders, state.rides, profile.unitNumber]);

  // Live GPS tracking
  const handleGpsFix = useCallback(
    (fix: { lat: number; lng: number; heading: number | null; accuracy: number | null }) => {
      if (myUnit && myUnit.status !== 'offline') {
        void onSendLocation(
          profile.unitNumber,
          fix.lat,
          fix.lng,
          fix.heading,
          fix.accuracy
        ).catch(() => {});
      }
    },
    [myUnit, profile.unitNumber, onSendLocation]
  );

  const { position: gpsFix, requestNow: requestGpsNow } = useGeolocation({
    enabled: true,
    onFix: handleGpsFix,
  });

  // Toggle availability
  const handleToggleStatus = async (status: UnitStatus) => {
    if (activeOrder && status === 'available') {
      setActionError('Tienes un servicio activo. Debes completarlo antes de estar disponible.');
      return;
    }
    setActionError('');
    await onSetUnitStatus(profile.unitNumber, status);
  };

  // Accept order
  const handleAcceptOrder = async (order: GasOrder) => {
    setBusyAction(true);
    setActionError('');
    try {
      await onAcceptRide(order.id, profile.unitNumber, profile.name, profile.phone);
      setActiveTab('panel');
    } catch (err: any) {
      setActionError(err.message || 'No se pudo tomar el pedido.');
    } finally {
      setBusyAction(false);
    }
  };

  // Transition order status
  const handleAdvanceStatus = async (nextStatus: OrderStatus) => {
    if (!activeOrder) return;
    setBusyAction(true);
    setActionError('');
    try {
      await onUpdateRideStatus(activeOrder.id, profile.unitNumber, nextStatus);
    } catch (err: any) {
      setActionError(err.message || 'Error al actualizar el estado.');
    } finally {
      setBusyAction(false);
    }
  };

  // Complete Order
  const handleConfirmCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setBusyAction(true);
    try {
      const liters = Number(suppliedLitersInput) || undefined;
      const total = Number(finalTotalInput) || activeOrder.estimatedTotal;

      if (onCompleteOrder) {
        await onCompleteOrder(activeOrder.id, liters, total);
      } else {
        await fetch(`/api/orders/${activeOrder.id}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            suppliedLiters: liters,
            finalTotal: total,
          }),
        });
      }

      setShowCompleteModal(false);
      setSuppliedLitersInput('');
      setFinalTotalInput('');
    } catch {
      setActionError('No se pudo finalizar el servicio. Revisa la conexión.');
    } finally {
      setBusyAction(false);
    }
  };

  const navItems: NavItem[] = [
    {
      id: 'panel',
      label: 'Servicio Activo',
      icon: Truck,
      badge: activeOrder ? 1 : undefined,
    },
    {
      id: 'requests',
      label: 'Pedidos en Espera',
      icon: Inbox,
      badge: pendingOrders.length > 0 ? pendingOrders.length : undefined,
    },
    {
      id: 'history',
      label: 'Historial',
      icon: History,
    },
    {
      id: 'admin_settings',
      label: 'Precios & Flota',
      icon: Sliders,
    },
    {
      id: 'profile',
      label: 'Mi Unidad',
      icon: User,
    },
  ];

  return (
    <AppShell
      role="driver"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as any)}
      unreadCount={unreadNotificationsCount}
      onOpenNotifications={() => setActiveTab('notifications')}
      onLogout={onLogout}
    >
      {/* Toast Notification */}
      {toastNotification && (
        <NotificationToast notification={toastNotification} onDismiss={onDismissToast} />
      )}

      {/* ERROR NOTICE */}
      {actionError && (
        <div className="fixed top-16 left-4 right-4 z-50 max-w-md mx-auto p-3 rounded-xl bg-red-600 text-white text-xs font-bold shadow-xl flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: ACTIVE ORDER / DRIVER DASHBOARD */}
      {activeTab === 'panel' && (
        <div className="flex flex-col lg:flex-row h-full w-full overflow-hidden">
          {/* Controls Column */}
          <div className="w-full lg:w-[480px] xl:w-[500px] h-[50vh] lg:h-full bg-white border-r border-neutral-200 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Unit Status Header */}
            <div className="p-4 rounded-2xl bg-neutral-900 text-white shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center font-display font-extrabold text-sm">
                    U{profile.unitNumber}
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-base leading-tight">
                      {profile.name}
                    </h2>
                    <span className="text-[11px] text-neutral-400">
                      {profile.type === 'pipa' ? 'Pipa Estacionario' : 'Camioneta Cilindros'} · {profile.plate}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-800 text-xs font-semibold">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      myUnit?.status === 'available'
                        ? 'bg-emerald-500 animate-pulse'
                        : myUnit?.status === 'busy'
                        ? 'bg-amber-400'
                        : 'bg-neutral-500'
                    }`}
                  />
                  <span className="capitalize">{myUnit?.status || 'desconectado'}</span>
                </div>
              </div>

              {/* Status Switcher Buttons */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleToggleStatus('available')}
                  className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    myUnit?.status === 'available'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  Disponible
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleStatus('busy')}
                  className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    myUnit?.status === 'busy'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  Ocupado
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleStatus('offline')}
                  className={`min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    myUnit?.status === 'offline'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  Desconectado
                </button>
              </div>
            </div>

            {/* Active Order Card */}
            {activeOrder ? (
              <div className="p-4 rounded-2xl bg-blue-50 border-2 border-blue-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-blue-200/70">
                  <span className="px-2.5 py-1 rounded-full bg-blue-600 text-white text-xs font-extrabold uppercase tracking-wider">
                    {activeOrder.status === 'en_route' && 'En camino al domicilio'}
                    {activeOrder.status === 'arrived' && '¡En el domicilio!'}
                    {activeOrder.status === 'supplying' && 'Surtido en proceso'}
                  </span>
                  <span className="text-xs font-mono font-bold text-neutral-500">
                    ID: {activeOrder.id.slice(-6)}
                  </span>
                </div>

                {/* Customer Info */}
                <div className="space-y-1">
                  <div className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Cliente</div>
                  <div className="font-display font-extrabold text-neutral-900 text-lg">
                    {activeOrder.customerName}
                  </div>
                  <div className="text-xs text-neutral-600 font-mono">{activeOrder.customerPhone}</div>
                </div>

                {/* Direct Phone Call only (WhatsApp is centralized for customer orders) */}
                <div>
                  <a
                    href={`tel:${activeOrder.customerPhone}`}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-white border border-neutral-200 text-neutral-900 text-xs font-bold hover:bg-neutral-50 shadow-xs cursor-pointer"
                  >
                    <Phone className="w-4 h-4 text-blue-600" />
                    <span>Llamar al Cliente</span>
                  </a>
                </div>

                {/* Delivery Location & Tank Accessibility */}
                <div className="p-3 rounded-xl bg-white border border-blue-100 space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-neutral-900">{activeOrder.deliveryLocation.address}</div>
                      {activeOrder.streetReferences && (
                        <div className="text-neutral-600 mt-1">
                          <strong>Referencias:</strong> {activeOrder.streetReferences}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 flex items-center justify-between">
                    <span className="text-neutral-500">Ubicación del tanque:</span>
                    <span className="font-bold text-blue-900 bg-blue-100/70 px-2 py-0.5 rounded-md">
                      {TANK_LOCATION_LABELS[activeOrder.tankLocation] || 'Azotea'}
                    </span>
                  </div>
                </div>

                {/* Service Details & Payment */}
                <div className="p-3 rounded-xl bg-white border border-blue-100 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Servicio solicitado:</span>
                    <span className="font-extrabold text-blue-700 text-sm">
                      {activeOrder.serviceType === 'estacionario'
                        ? activeOrder.orderMode === 'amount'
                          ? `$${activeOrder.requestedAmount} MXN (~${activeOrder.estimatedLiters} L)`
                          : `${activeOrder.requestedLiters} Litros`
                        : `${activeOrder.cylinderQuantity}x Cilindro ${activeOrder.cylinderType}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Método de pago:</span>
                    <span className="font-bold text-neutral-900 capitalize">
                      {activeOrder.paymentMethod}{' '}
                      {activeOrder.cashChangeFor ? `(Cambio de $${activeOrder.cashChangeFor})` : ''}
                    </span>
                  </div>
                  {activeOrder.requiresInvoice && (
                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                      <strong>Requiere Factura:</strong> RFC {activeOrder.invoiceData?.rfc} ·{' '}
                      {activeOrder.invoiceData?.razonSocial}
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-sm font-extrabold border-t border-neutral-100">
                    <span>Total a cobrar:</span>
                    <span className="text-blue-700 text-base">${activeOrder.estimatedTotal} MXN</span>
                  </div>
                </div>

                {/* Primary Action Buttons */}
                <div className="space-y-2 pt-1">
                  {/* Google Maps GPS Navigation */}
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${activeOrder.deliveryLocation.lat},${activeOrder.deliveryLocation.lng}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                  >
                    <Navigation className="w-4 h-4 text-cyan-200" />
                    <span>Navegar al Domicilio (Google Maps GPS)</span>
                  </a>

                  {/* Advance to Arrived */}
                  {activeOrder.status === 'en_route' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleAdvanceStatus('arrived')}
                      className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-all cursor-pointer"
                    >
                      {busyAction ? 'Actualizando...' : '¡Ya llegué al Domicilio!'}
                    </button>
                  )}

                  {/* Advance to Supplying */}
                  {activeOrder.status === 'arrived' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleAdvanceStatus('supplying')}
                      className="w-full min-h-[48px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow-md transition-all cursor-pointer"
                    >
                      {busyAction ? 'Actualizando...' : 'Iniciar Surtido (Tender Manguera)'}
                    </button>
                  )}

                  {/* Finish & Bill */}
                  {activeOrder.status === 'supplying' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSuppliedLitersInput(
                          activeOrder.estimatedLiters ? String(activeOrder.estimatedLiters) : ''
                        );
                        setFinalTotalInput(String(activeOrder.estimatedTotal));
                        setShowCompleteModal(true);
                      }}
                      className="w-full min-h-[50px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-display font-bold text-base shadow-lg transition-all cursor-pointer"
                    >
                      Finalizar Servicio y Cobrar
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* NO ACTIVE ORDER - WAITING SCREEN */
              <div className="p-6 rounded-2xl bg-neutral-50 border border-neutral-200 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center mx-auto">
                  <Flame className="w-6 h-6" />
                </div>
                <h3 className="font-display font-bold text-neutral-900 text-base">
                  No tienes servicio en curso
                </h3>
                <p className="text-xs text-neutral-500 max-w-xs mx-auto">
                  {myUnit?.status === 'available'
                    ? 'Estás en modo Disponible. Los pedidos solicitados en tu zona aparecerán aquí.'
                    : 'Ponte en modo Disponible para recibir solicitudes de gas a domicilio.'}
                </p>

                {pendingOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('requests')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-md hover:bg-blue-700 cursor-pointer"
                  >
                    <span>Hay {pendingOrders.length} pedidos esperando unidad</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right Live Map Column */}
          <div className="flex-1 relative h-[50vh] lg:h-full w-full">
            <TaxiLiveMap
              center={
                gpsFix
                  ? { lat: gpsFix.lat, lng: gpsFix.lng }
                  : activeOrder
                  ? activeOrder.deliveryLocation
                  : DEFAULT_MAP_CENTER
              }
              userLocation={gpsFix ? { lat: gpsFix.lat, lng: gpsFix.lng } : null}
              deliveryLocation={activeOrder ? activeOrder.deliveryLocation : null}
              units={state.units}
              highlightedUnitNumber={profile.unitNumber}
              driverSelfUnitNumber={profile.unitNumber}
              routeOrigin={gpsFix ? { lat: gpsFix.lat, lng: gpsFix.lng } : null}
              routeDestination={activeOrder ? activeOrder.deliveryLocation : null}
              routeStrokeColor="#2563EB"
              onRecenter={() => {
                requestGpsNow();
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 2: PENDING ORDERS QUEUE */}
      {activeTab === 'requests' && (
        <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
            <div>
              <h2 className="font-display font-bold text-xl text-neutral-900">
                Pedidos de Gas en Espera
              </h2>
              <p className="text-xs text-neutral-500">
                Clientes solicitando servicio a domicilio en este momento
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
              {pendingOrders.length} en espera
            </span>
          </div>

          {pendingOrders.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-neutral-200 space-y-2">
              <Inbox className="w-10 h-10 text-neutral-400 mx-auto" />
              <h3 className="font-display font-bold text-neutral-900 text-base">
                No hay pedidos pendientes
              </h3>
              <p className="text-xs text-neutral-500">
                En cuanto un cliente solicite pipa o cilindro, sonará una notificación.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingOrders.map((order) => (
                <div
                  key={order.id}
                  className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm space-y-3 hover:border-blue-300 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">
                      {order.serviceType === 'estacionario' ? (
                        <>
                          <Fuel className="w-3.5 h-3.5" />
                          <span>Pipa Estacionario</span>
                        </>
                      ) : (
                        <>
                          <Truck className="w-3.5 h-3.5" />
                          <span>Cilindro {order.cylinderType}</span>
                        </>
                      )}
                    </span>
                    <span className="font-display font-extrabold text-blue-700 text-base">
                      ${order.estimatedTotal} MXN
                    </span>
                  </div>

                  <div>
                    <h4 className="font-display font-bold text-neutral-900 text-base">
                      {order.customerName}
                    </h4>
                    <div className="text-xs text-neutral-600 flex items-start gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-0.5" />
                      <span>{order.deliveryLocation.address}</span>
                    </div>
                    {order.streetReferences && (
                      <div className="text-xs text-neutral-500 mt-1 pl-4.5">
                        Ref: {order.streetReferences}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs text-neutral-500 pt-2 border-t border-neutral-100">
                    <span>Tanque: {TANK_LOCATION_LABELS[order.tankLocation]}</span>
                    <span>Pago: {order.paymentMethod}</span>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleAcceptOrder(order)}
                    className="w-full min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <Check className="w-4 h-4" />
                    <span>Aceptar este Servicio de Gas</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HISTORY */}
      {activeTab === 'history' && (
        <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-neutral-200">
            <h2 className="font-display font-bold text-xl text-neutral-900">
              Historial de Servicios
            </h2>
            <p className="text-xs text-neutral-500">
              Servicios de gas suministrados y cobrados por tu unidad
            </p>
          </div>

          {myHistory.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-neutral-200 space-y-2">
              <History className="w-10 h-10 text-neutral-400 mx-auto" />
              <p className="text-sm font-semibold text-neutral-700">Aún no tienes servicios completados hoy.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {myHistory.map((order) => (
                <div key={order.id} className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-xs space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-neutral-900">{order.customerName}</span>
                    <span className="font-display font-extrabold text-blue-700 text-sm">
                      ${order.finalTotal || order.estimatedTotal} MXN
                    </span>
                  </div>
                  <div className="text-xs text-neutral-500">{order.deliveryLocation.address}</div>
                  <div className="flex justify-between text-[11px] text-neutral-400 pt-1 border-t border-neutral-100">
                    <span>
                      {order.serviceType === 'estacionario'
                        ? `${order.suppliedLiters || order.estimatedLiters || 50} Litros surtidos`
                        : `${order.cylinderQuantity || 1}x Cilindro ${order.cylinderType}`}
                    </span>
                    <span>{new Date(order.completedAt || order.createdAt).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ADMIN SETTINGS & FLEET (Weekly prices & Fleet management) */}
      {activeTab === 'admin_settings' && (
        <div className="max-w-4xl mx-auto p-4 sm:p-6">
          <AdminFareSettingsView
            state={state}
            onSaveSettings={onUpdateAppSettings || (async () => state.settings as any)}
            onAddUnit={onAddUnit}
            onEditUnit={onEditUnit}
            onDeleteUnit={onDeleteUnit}
            onClose={() => setActiveTab('panel')}
          />
        </div>
      )}

      {/* TAB 5: PROFILE */}
      {activeTab === 'profile' && (
        <div className="max-w-md mx-auto p-4 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-neutral-200">
            <h2 className="font-display font-bold text-xl text-neutral-900">
              Datos de la Unidad #{profile.unitNumber}
            </h2>
            <p className="text-xs text-neutral-500">
              Información del chofer y vehículo
            </p>
          </div>

          <div className="space-y-3 bg-white p-5 rounded-3xl border border-neutral-200 shadow-sm">
            <div>
              <label className="block text-xs font-semibold text-neutral-600 mb-1">Nombre del Chofer</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-sm font-semibold text-neutral-900 focus:outline-none focus:border-black border border-transparent"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-600 mb-1">Teléfono</label>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-sm font-semibold text-neutral-900 focus:outline-none focus:border-black border border-transparent"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-600 mb-1">Placas del Vehículo</label>
              <input
                type="text"
                value={editPlate}
                onChange={(e) => setEditPlate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-sm font-semibold text-neutral-900 focus:outline-none focus:border-black border border-transparent"
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                await onUpdateProfile({
                  ...profile,
                  name: editName,
                  phone: editPhone,
                  plate: editPlate,
                });
                setProfileSuccess(true);
                setTimeout(() => setProfileSuccess(false), 2000);
              }}
              className="w-full min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-colors cursor-pointer"
            >
              {profileSuccess ? '¡Datos actualizados!' : 'Guardar Cambios'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 6: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="max-w-2xl mx-auto p-4 sm:p-6">
          <NotificationsView
            notifications={notifications}
            onClose={() => setActiveTab('panel')}
            onMarkAllRead={onMarkAllNotificationsRead}
            onClearAll={onClearNotifications}
          />
        </div>
      )}

      {/* COMPLETE ORDER MODAL */}
      {showCompleteModal && activeOrder && (
        <div
          onClick={() => setShowCompleteModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="presentation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <h3 className="font-display font-bold text-neutral-900 text-lg">
                Cobro y Cierre de Servicio
              </h3>
              <button
                type="button"
                onClick={() => setShowCompleteModal(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCompletion} className="space-y-4">
              {activeOrder.serviceType === 'estacionario' && (
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1">
                    Litros reales despachados según el medidor de la pipa
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={suppliedLitersInput}
                    onChange={(e) => {
                      const lts = Number(e.target.value);
                      setSuppliedLitersInput(e.target.value);
                      if (lts > 0) {
                        setFinalTotalInput(String(Math.round(lts * state.settings.pricePerLiter)));
                      }
                    }}
                    placeholder="Litros surtidos"
                    className="w-full min-h-[46px] px-3 rounded-xl bg-neutral-100 text-base font-bold text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-neutral-700 mb-1">
                  Monto final cobrado al cliente ($ MXN)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={finalTotalInput}
                  onChange={(e) => setFinalTotalInput(e.target.value)}
                  placeholder="Total en pesos"
                  className="w-full min-h-[46px] px-3 rounded-xl bg-neutral-100 text-base font-bold text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-blue-50 text-blue-900 text-xs">
                Método de pago seleccionado por el cliente:{' '}
                <strong className="capitalize">{activeOrder.paymentMethod}</strong>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCompleteModal(false)}
                  className="min-h-[44px] rounded-xl border border-neutral-200 text-neutral-700 font-bold text-xs hover:bg-neutral-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  {busyAction ? 'Guardando...' : 'Confirmar Cobro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
};
