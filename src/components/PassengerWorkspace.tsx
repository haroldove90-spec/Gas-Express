import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  Fuel,
  History,
  Info,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  RotateCcw,
  Truck,
  User,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { NotificationsView } from './NotificationsView';
import { NotificationToast } from './NotificationToast';
import { PlaceSearchInput } from './PlaceSearchInput';
import { PWAInstallButton } from './PWAInstallButton';
import type { RouteMetrics } from './RouteLayer';
import { TaxiLiveMap } from './TaxiLiveMap';
import { useGeolocation } from '../hooks/useGeolocation';
import type { AppNotification, SoundType } from '../lib/notifications';
import type {
  CylinderCapacity,
  DispatchState,
  EstacionarioOrderMode,
  GasOrder,
  PaymentMethod,
  PlaceLocation,
  ServiceType,
  TankLocation,
  CustomerProfile,
} from '../types';
import { TANK_LOCATION_LABELS } from '../types';

interface PassengerWorkspaceProps {
  profile: CustomerProfile;
  state: DispatchState;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  toastNotification: AppNotification | null;
  onDismissToast: () => void;
  onMarkAllNotificationsRead: () => void;
  onClearNotifications: () => void;
  onUpdateProfile: (profile: CustomerProfile) => void;
  onCreateRide: (order: Partial<GasOrder>) => Promise<GasOrder | void>;
  onCancelRide: (orderId: string) => Promise<void>;
  onPushNotification: (
    title: string,
    message: string,
    soundType?: SoundType,
    targetRole?: 'customer' | 'driver' | 'admin' | 'passenger' | 'all'
  ) => void;
  onConfirmPayment?: (
    orderId: string,
    suppliedLiters?: number,
    finalTotal?: number
  ) => void;
  onLogout: () => void;
}

function formatServiceSummary(order: GasOrder): string {
  if (order.serviceType === 'estacionario') {
    if (order.orderMode === 'full_tank') {
      return order.suppliedLiters
        ? `Tanque Lleno (${order.suppliedLiters} L surtidos)`
        : 'Tanque Lleno (hasta 85%)';
    }
    if (order.orderMode === 'amount') {
      return `$${order.requestedAmount || order.estimatedTotal} MXN (~${
        order.suppliedLiters || order.estimatedLiters || '—'
      } L)`;
    }
    return `${order.suppliedLiters || order.requestedLiters || order.estimatedLiters || 50} Litros`;
  }
  return `${order.cylinderQuantity || 1}x Cilindro ${(order.cylinderType || '30kg').toUpperCase()}`;
}

export const PassengerWorkspace: React.FC<PassengerWorkspaceProps> = ({
  profile,
  state,
  notifications,
  unreadNotificationsCount,
  toastNotification,
  onDismissToast,
  onMarkAllNotificationsRead,
  onClearNotifications,
  onUpdateProfile,
  onCreateRide,
  onCancelRide,
  onLogout,
}) => {
  // Mobile tab switcher (on lg: desktop, left panel + right map show simultaneously)
  const [mobileView, setMobileView] = useState<'order' | 'map' | 'history'>('order');
  const [desktopShowHistory, setDesktopShowHistory] = useState(false);

  // Service configuration
  const [serviceType, setServiceType] = useState<ServiceType>('estacionario');
  const [estacionarioMode, setEstacionarioMode] = useState<EstacionarioOrderMode>('amount');
  const [estacionarioAmount, setEstacionarioAmount] = useState<number>(500);
  const [estacionarioLiters, setEstacionarioLiters] = useState<number>(50);

  const [cylinderType, setCylinderType] = useState<CylinderCapacity>('30kg');
  const [cylinderQuantity, setCylinderQuantity] = useState<number>(1);

  // Delivery location & references (pre-loaded from saved profile if available)
  const [deliveryPlace, setDeliveryPlace] = useState<PlaceLocation | null>(() =>
    profile.defaultAddress && profile.defaultLocation
      ? {
          address: profile.defaultAddress,
          lat: profile.defaultLocation.lat,
          lng: profile.defaultLocation.lng,
        }
      : null
  );
  const [deliveryText, setDeliveryText] = useState(profile.defaultAddress || '');
  const [streetReferences, setStreetReferences] = useState(profile.defaultReferences || '');
  const [tankLocation, setTankLocation] = useState<TankLocation>('azotea_1');

  // Payment & Billing
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [cashChangeFor, setCashChangeFor] = useState<string>('');
  const [requiresInvoice, setRequiresInvoice] = useState(false);
  const [invoiceRfc, setInvoiceRfc] = useState('');
  const [invoiceRazonSocial, setInvoiceRazonSocial] = useState('');
  const [invoiceEmail, setInvoiceEmail] = useState('');

  // UI Modals, Inline Feedback & Route ETA
  const [formError, setFormError] = useState('');
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [dismissedReceiptOrderId, setDismissedReceiptOrderId] = useState<string | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);

  const [isPickingOnMap, setIsPickingOnMap] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [locating, setLocating] = useState(false);

  // Map Camera
  const [mapCenter, setMapCenter] = useState(
    profile.defaultLocation || { lat: 27.6784, lng: -105.1714 }
  );
  const [focusTarget, setFocusTarget] = useState<PlaceLocation | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);

  // Profile editing
  const [editName, setEditName] = useState(profile.name);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [profileSaved, setProfileSaved] = useState(false);

  // GPS Location Hook
  const { position: gpsFix, requestNow: requestGpsNow } = useGeolocation({
    enabled: true,
  });

  const settings = state.settings;

  // Orders for this customer
  const myOrders = useMemo(() => {
    const list = state.orders || state.rides || [];
    return list
      .filter((o) => o.customerId === profile.id)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [state.orders, state.rides, profile.id]);

  const activeOrder = useMemo(() => {
    return myOrders.find((o) =>
      ['pending', 'assigned', 'en_route', 'arrived', 'supplying'].includes(o.status)
    );
  }, [myOrders]);

  const pastOrders = useMemo(() => {
    return myOrders.filter((o) => o.status === 'completed' || o.status === 'cancelled');
  }, [myOrders]);

  // Show digital receipt card when the latest order completed recently (< 30 min) and hasn't been dismissed
  const recentCompletedReceipt = useMemo(() => {
    if (activeOrder) return null;
    const latest = pastOrders.find((o) => o.status === 'completed');
    if (!latest) return null;
    if (latest.id === dismissedReceiptOrderId) return null;
    const completedTime = latest.completedAt || latest.createdAt;
    if (Date.now() - completedTime > 30 * 60 * 1000) return null;
    return latest;
  }, [activeOrder, pastOrders, dismissedReceiptOrderId]);

  const assignedUnit = useMemo(() => {
    if (!activeOrder?.assignedUnitNumber) return null;
    return state.units.find((u) => u.unitNumber === activeOrder.assignedUnitNumber) ?? null;
  }, [activeOrder, state.units]);

  // Clear stale route metrics when active order changes or finishes
  useEffect(() => {
    if (!activeOrder || activeOrder.status === 'pending') {
      setRouteMetrics(null);
    }
  }, [activeOrder]);

  // Compute live price estimate
  const computedTotal = useMemo(() => {
    if (serviceType === 'estacionario') {
      if (estacionarioMode === 'amount') {
        return Math.max(Math.round(settings.minLiterOrder * settings.pricePerLiter), estacionarioAmount);
      }
      if (estacionarioMode === 'liters') {
        return Math.round(estacionarioLiters * settings.pricePerLiter);
      }
      return Math.round(100 * settings.pricePerLiter);
    }
    let unitPrice = settings.cylinderPrice30kg;
    if (cylinderType === '10kg') unitPrice = settings.cylinderPrice10kg;
    else if (cylinderType === '20kg') unitPrice = settings.cylinderPrice20kg;
    else if (cylinderType === '45kg') unitPrice = settings.cylinderPrice45kg;
    return unitPrice * cylinderQuantity;
  }, [
    serviceType,
    estacionarioMode,
    estacionarioAmount,
    estacionarioLiters,
    cylinderType,
    cylinderQuantity,
    settings,
  ]);

  const computedLiters = useMemo(() => {
    if (serviceType !== 'estacionario') return null;
    if (estacionarioMode === 'amount') {
      return (estacionarioAmount / settings.pricePerLiter).toFixed(1);
    }
    if (estacionarioMode === 'liters') {
      return estacionarioLiters.toString();
    }
    return 'Tanque lleno';
  }, [serviceType, estacionarioMode, estacionarioAmount, estacionarioLiters, settings.pricePerLiter]);

  // Auto-reverse geocode GPS coords on first fix only if customer has no saved address
  const autoLocatedRef = useRef(false);
  useEffect(() => {
    if (gpsFix && !autoLocatedRef.current && !deliveryPlace) {
      autoLocatedRef.current = true;
      setMapCenter({ lat: gpsFix.lat, lng: gpsFix.lng });
      void fetch(`/api/reverse-geocode?lat=${gpsFix.lat}&lng=${gpsFix.lng}`)
        .then((r) => r.json())
        .then((data) => {
          if (data.address) {
            setDeliveryPlace({
              address: data.address,
              lat: gpsFix.lat,
              lng: gpsFix.lng,
            });
            setDeliveryText(data.address);
          }
        })
        .catch(() => {});
    }
  }, [gpsFix, deliveryPlace]);

  // Handle map click when "En mapa" mode is active
  const handleMapClick = useCallback(async (point: { lat: number; lng: number }) => {
    setMapCenter(point);
    setFocusTarget({ address: 'Ubicación seleccionada', lat: point.lat, lng: point.lng });
    setFocusNonce((n) => n + 1);
    setIsPickingOnMap(false);
    setLocating(true);
    setFormError('');

    try {
      const res = await fetch(`/api/reverse-geocode?lat=${point.lat}&lng=${point.lng}`);
      const data = await res.json();
      const address = data.address || `Ubicación (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`;
      setDeliveryPlace({ address, lat: point.lat, lng: point.lng });
      setDeliveryText(address);
      setMobileView('order');
    } catch {
      const address = `Ubicación (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`;
      setDeliveryPlace({ address, lat: point.lat, lng: point.lng });
      setDeliveryText(address);
      setMobileView('order');
    } finally {
      setLocating(false);
    }
  }, []);

  const handleUseCurrentLocation = useCallback(() => {
    requestGpsNow();
    setFormError('');
    if (gpsFix) {
      setMapCenter({ lat: gpsFix.lat, lng: gpsFix.lng });
      setFocusTarget({ address: 'Mi ubicación actual', lat: gpsFix.lat, lng: gpsFix.lng });
      setFocusNonce((n) => n + 1);
      setLocating(true);
      fetch(`/api/reverse-geocode?lat=${gpsFix.lat}&lng=${gpsFix.lng}`)
        .then((r) => r.json())
        .then((data) => {
          const address =
            data.address || `Mi ubicación (${gpsFix.lat.toFixed(5)}, ${gpsFix.lng.toFixed(5)})`;
          setDeliveryPlace({ address, lat: gpsFix.lat, lng: gpsFix.lng });
          setDeliveryText(address);
        })
        .finally(() => setLocating(false));
    }
  }, [gpsFix, requestGpsNow]);

  // Repeat a past order with 1 click
  const handleRepeatOrder = (order: GasOrder) => {
    setServiceType(order.serviceType);
    if (order.serviceType === 'estacionario') {
      setEstacionarioMode(order.orderMode || 'amount');
      if (order.requestedAmount) setEstacionarioAmount(order.requestedAmount);
      if (order.requestedLiters) setEstacionarioLiters(order.requestedLiters);
    } else {
      setCylinderType(order.cylinderType || '30kg');
      setCylinderQuantity(order.cylinderQuantity || 1);
    }
    setDeliveryPlace(order.deliveryLocation);
    setDeliveryText(order.deliveryLocation.address);
    setStreetReferences(order.streetReferences || '');
    setTankLocation(order.tankLocation || 'azotea_1');
    setPaymentMethod(order.paymentMethod || 'efectivo');
    setMapCenter({ lat: order.deliveryLocation.lat, lng: order.deliveryLocation.lng });
    setFocusTarget(order.deliveryLocation);
    setFocusNonce((n) => n + 1);
    setDesktopShowHistory(false);
    setMobileView('order');
    setFormError('');
  };

  // Submit Order
  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!deliveryPlace) {
      setFormError('Por favor selecciona o marca tu dirección de entrega en el mapa.');
      return;
    }
    if (requiresInvoice && (!invoiceRfc.trim() || !invoiceEmail.trim())) {
      setFormError('Para facturación CFDI ingresa al menos tu RFC y correo electrónico.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Save address & references to customer profile for faster future orders
      onUpdateProfile({
        ...profile,
        defaultAddress: deliveryPlace.address,
        defaultLocation: { lat: deliveryPlace.lat, lng: deliveryPlace.lng },
        defaultReferences: streetReferences,
      });

      await onCreateRide({
        customerId: profile.id,
        customerName: profile.name,
        customerPhone: profile.phone,
        deliveryLocation: deliveryPlace,
        streetReferences,
        tankLocation,
        serviceType,
        orderMode: serviceType === 'estacionario' ? estacionarioMode : undefined,
        requestedAmount:
          serviceType === 'estacionario' && estacionarioMode === 'amount'
            ? estacionarioAmount
            : undefined,
        requestedLiters:
          serviceType === 'estacionario' && estacionarioMode === 'liters'
            ? estacionarioLiters
            : undefined,
        cylinderType: serviceType === 'cilindro' ? cylinderType : undefined,
        cylinderQuantity: serviceType === 'cilindro' ? cylinderQuantity : undefined,
        paymentMethod,
        cashChangeFor:
          paymentMethod === 'efectivo' && cashChangeFor ? Number(cashChangeFor) : undefined,
        requiresInvoice,
        invoiceData: requiresInvoice
          ? {
              rfc: invoiceRfc.trim().toUpperCase(),
              razonSocial: invoiceRazonSocial.trim(),
              email: invoiceEmail.trim(),
            }
          : undefined,
        estimatedTotal: computedTotal,
      });
      setDesktopShowHistory(false);
      setMobileView('order');
    } catch {
      setFormError('No se pudo enviar el pedido. Verifica tu conexión e intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCancelOrder = async () => {
    if (!activeOrder) return;
    setCancelling(true);
    try {
      await onCancelRide(activeOrder.id);
      setShowCancelConfirm(false);
    } finally {
      setCancelling(false);
    }
  };

  // Centralized WhatsApp URL builders (no individual driver WhatsApp)
  const centralWhatsAppPhone = settings.dispatchWhatsApp.replace(/\D/g, '');
  const hasAddressForWhatsApp = Boolean(deliveryPlace || deliveryText.trim());

  const centralSupportWhatsAppUrl = useMemo(() => {
    const activeInfo = activeOrder
      ? ` (Pedido #${activeOrder.id.slice(-6)} · ${activeOrder.deliveryLocation.address})`
      : '';
    const text = encodeURIComponent(
      `Hola ${settings.companyName}, soy ${profile.name}. Requiero apoyo con mi servicio de gas a domicilio${activeInfo}.`
    );
    return `https://wa.me/${centralWhatsAppPhone}?text=${text}`;
  }, [centralWhatsAppPhone, settings.companyName, profile.name, activeOrder]);

  const centralDirectOrderWhatsAppUrl = useMemo(() => {
    const serviceDesc =
      serviceType === 'estacionario'
        ? estacionarioMode === 'amount'
          ? `Tanque Estacionario (Pipa) - $${estacionarioAmount} MXN (~${computedLiters} L)`
          : estacionarioMode === 'liters'
          ? `Tanque Estacionario (Pipa) - ${estacionarioLiters} Litros`
          : 'Tanque Estacionario (Pipa) - Tanque Lleno (hasta 85%)'
        : `${cylinderQuantity}x Cilindro Portátil de ${cylinderType.toUpperCase()}`;

    const lines = [
      `Hola *${settings.companyName}*, quiero solicitar gas a domicilio:`,
      `• *Cliente:* ${profile.name} (${profile.phone})`,
      `• *Servicio:* ${serviceDesc}`,
      `• *Total Estimado:* ${
        serviceType === 'estacionario' && estacionarioMode === 'full_tank'
          ? 'Según litros surtidos'
          : `$${computedTotal} MXN`
      }`,
      `• *Dirección:* ${deliveryPlace?.address || deliveryText || 'Por confirmar'}`,
      ...(deliveryPlace
        ? [`• *Ubicación Maps:* https://maps.google.com/?q=${deliveryPlace.lat},${deliveryPlace.lng}`]
        : []),
      ...(streetReferences ? [`• *Referencias:* ${streetReferences}`] : []),
      `• *Ubicación del tanque:* ${TANK_LOCATION_LABELS[tankLocation]}`,
      `• *Forma de pago:* ${paymentMethod}${
        paymentMethod === 'efectivo' && cashChangeFor ? ` (Cambio de $${cashChangeFor})` : ''
      }`,
      ...(requiresInvoice && invoiceRfc
        ? [`• *Requiere Factura:* RFC ${invoiceRfc} · ${invoiceRazonSocial} · ${invoiceEmail}`]
        : []),
    ];

    return `https://wa.me/${centralWhatsAppPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
  }, [
    centralWhatsAppPhone,
    settings.companyName,
    profile.name,
    profile.phone,
    serviceType,
    estacionarioMode,
    estacionarioAmount,
    estacionarioLiters,
    computedLiters,
    cylinderQuantity,
    cylinderType,
    computedTotal,
    deliveryPlace,
    deliveryText,
    streetReferences,
    tankLocation,
    paymentMethod,
    cashChangeFor,
    requiresInvoice,
    invoiceRfc,
    invoiceRazonSocial,
    invoiceEmail,
  ]);

  const showHistoryContent = mobileView === 'history' || desktopShowHistory;

  return (
    <div className="flex flex-col lg:flex-row h-screen w-screen overflow-hidden bg-neutral-100">
      {/* Toast Notification */}
      {toastNotification && (
        <NotificationToast notification={toastNotification} onDismiss={onDismissToast} />
      )}

      {/* LEFT PANEL: Order Form, Active Tracker & History (hidden on mobile when Map tab is selected) */}
      <div
        className={`${
          mobileView === 'map' ? 'hidden lg:flex' : 'flex'
        } flex-col w-full lg:w-[480px] xl:w-[520px] h-full pb-[64px] lg:pb-0 bg-white border-r border-neutral-200 z-10 shadow-xl overflow-y-auto`}
      >
        {/* Header Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-white border-b border-neutral-100 shadow-xs">
          <BrandLogo />

          <div className="flex items-center gap-1.5">
            {/* Price Pill */}
            <button
              type="button"
              onClick={() => setShowPriceModal(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold hover:bg-blue-100 transition-colors cursor-pointer"
              title="Ver tabla de precios oficiales"
            >
              <Fuel className="w-3.5 h-3.5 text-blue-600" />
              <span>${settings.pricePerLiter}/L</span>
            </button>

            {/* Desktop History Toggle */}
            <button
              type="button"
              onClick={() => setDesktopShowHistory((v) => !v)}
              className={`hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                desktopShowHistory
                  ? 'bg-blue-600 text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-black'
              }`}
              title="Mis pedidos anteriores"
            >
              <History className="w-4 h-4" />
              <span>Pedidos</span>
            </button>

            {/* PWA Install Button for Customers */}
            <PWAInstallButton variant="compact" />

            {/* Notifications */}
            <button
              type="button"
              onClick={() => setShowNotifications(true)}
              className="relative p-2 rounded-xl text-neutral-600 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
              aria-label="Notificaciones"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white" />
              )}
            </button>

            {/* Profile */}
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="p-2 rounded-xl text-neutral-600 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
              title="Mi perfil"
            >
              <User className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Official Weekly Price Alert Bar */}
        <div className="px-4 py-2 bg-gradient-to-r from-blue-700 to-blue-800 text-white text-xs flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5 truncate">
            <span className="px-1.5 py-0.5 rounded bg-blue-500/40 font-bold uppercase text-[10px]">
              CRE
            </span>
            <span className="truncate">{settings.weeklyPriceNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowPriceModal(true)}
            className="underline font-semibold shrink-0 ml-2 hover:text-cyan-200 cursor-pointer"
          >
            Precios
          </button>
        </div>

        {/* MAIN BODY */}
        <div className="flex-1 p-4 sm:p-5">
          {showHistoryContent ? (
            /* CUSTOMER ORDER HISTORY + REPEAT ORDER */
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                <div>
                  <h2 className="font-display font-bold text-lg text-neutral-900">Mis Pedidos</h2>
                  <p className="text-xs text-neutral-500">
                    Historial de entregas y recargas recientes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDesktopShowHistory(false);
                    setMobileView('order');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-xs font-bold text-neutral-800 cursor-pointer"
                >
                  Nuevo Pedido
                </button>
              </div>

              {pastOrders.length === 0 ? (
                <div className="p-8 rounded-2xl bg-neutral-50 border border-neutral-200 text-center space-y-2">
                  <History className="w-9 h-9 text-neutral-400 mx-auto" />
                  <p className="text-sm font-bold text-neutral-800">Aún no tienes pedidos anteriores</p>
                  <p className="text-xs text-neutral-500">
                    Tus servicios completados aparecerán aquí para repetirlos con un toque.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pastOrders.map((order) => (
                    <div
                      key={order.id}
                      className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            order.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          {order.status === 'completed' ? 'Completado' : 'Cancelado'}
                        </span>
                        <span className="text-[11px] text-neutral-400 font-mono">
                          {new Date(order.completedAt || order.createdAt).toLocaleDateString('es-MX', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="font-display font-bold text-sm text-neutral-900">
                          {formatServiceSummary(order)}
                        </div>
                        <div className="font-display font-extrabold text-blue-700 text-sm">
                          ${order.finalTotal || order.estimatedTotal} MXN
                        </div>
                      </div>

                      <div className="text-xs text-neutral-500 flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{order.deliveryLocation.address}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRepeatOrder(order)}
                        className="w-full min-h-[40px] rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Repetir este pedido</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeOrder ? (
            /* ACTIVE ORDER TRACKER */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600 text-white text-xs font-bold shadow-xs">
                    <Flame className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                    {activeOrder.status === 'pending'
                      ? 'Buscando unidad...'
                      : activeOrder.status === 'en_route'
                      ? 'Unidad en camino'
                      : activeOrder.status === 'arrived'
                      ? '¡Repartidor afuera!'
                      : activeOrder.status === 'supplying'
                      ? 'Suministrando gas...'
                      : 'Pedido en curso'}
                  </span>
                  <span className="text-xs text-neutral-500 font-mono">
                    ID: {activeOrder.id.slice(-6)}
                  </span>
                </div>

                <h2 className="text-lg font-display font-bold text-neutral-900 leading-snug">
                  {activeOrder.status === 'pending' && 'Asignando la unidad más cercana a tu zona...'}
                  {activeOrder.status === 'en_route' && 'Tu gas va en camino a tu domicilio'}
                  {activeOrder.status === 'arrived' && 'El repartidor está esperando afuera'}
                  {activeOrder.status === 'supplying' && 'Despachando gas a tu tanque'}
                </h2>

                {/* Live ETA Pill when unit is en_route */}
                {activeOrder.status === 'en_route' && routeMetrics && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-blue-200 text-xs font-bold text-blue-800 shadow-2xs">
                    <Navigation className="w-3.5 h-3.5 text-blue-600" />
                    <span>
                      Llegada aprox: ~{routeMetrics.durationMin} min ({routeMetrics.distanceKm} km)
                    </span>
                  </div>
                )}

                {/* Progress Steps */}
                <div className="grid grid-cols-4 gap-1.5 mt-3 pt-3 border-t border-blue-200/60 text-center">
                  {[
                    { label: 'Solicitado', done: true },
                    {
                      label: 'En camino',
                      done: ['en_route', 'arrived', 'supplying'].includes(activeOrder.status),
                    },
                    {
                      label: 'En domicilio',
                      done: ['arrived', 'supplying'].includes(activeOrder.status),
                    },
                    {
                      label: 'Surtido',
                      done: activeOrder.status === 'supplying',
                    },
                  ].map((s, idx) => (
                    <div key={idx} className="flex flex-col items-center">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold mb-1 ${
                          s.done ? 'bg-blue-600 text-white shadow-xs' : 'bg-neutral-200 text-neutral-500'
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${
                          s.done ? 'text-blue-900' : 'text-neutral-400'
                        }`}
                      >
                        {s.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Mobile quick link to open live map */}
              <button
                type="button"
                onClick={() => setMobileView('map')}
                className="lg:hidden w-full min-h-[44px] rounded-xl bg-neutral-900 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <MapIcon className="w-4 h-4 text-cyan-300" />
                <span>Ver ubicación de la unidad en el mapa</span>
              </button>

              {/* Assigned Driver & Unit Card */}
              {assignedUnit ? (
                <div className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-neutral-900 text-white flex items-center justify-center shadow-md shrink-0">
                      {assignedUnit.type === 'pipa' ? (
                        <Fuel className="w-6 h-6 text-cyan-400" />
                      ) : (
                        <Truck className="w-6 h-6 text-amber-400" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                        {assignedUnit.type === 'pipa'
                          ? 'Pipa Estacionario'
                          : assignedUnit.type === 'mixto'
                          ? 'Unidad Mixta'
                          : 'Camioneta Cilindros'}
                      </div>
                      <h3 className="font-display font-bold text-neutral-900 text-base">
                        Unidad #{assignedUnit.unitNumber} · {assignedUnit.driverName || 'Operador'}
                      </h3>
                      <div className="text-xs font-mono text-neutral-600">
                        Placas: {assignedUnit.plate}
                      </div>
                    </div>
                  </div>

                  {/* Direct Phone Call only (no individual driver WhatsApp) */}
                  <div className="pt-2 border-t border-neutral-100">
                    <a
                      href={`tel:${assignedUnit.driverPhone}`}
                      className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Phone className="w-4 h-4 text-blue-600" />
                      <span>Llamar a la Unidad #{assignedUnit.unitNumber}</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 text-center space-y-2">
                  <Clock className="w-8 h-8 text-blue-600 mx-auto animate-spin" />
                  <p className="text-sm font-semibold text-neutral-800">
                    Notificando a las unidades en ruta...
                  </p>
                  <p className="text-xs text-neutral-500">
                    La pipa o camioneta más cercana aceptará tu pedido en unos momentos.
                  </p>
                </div>
              )}

              {/* Order Details Summary */}
              <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2 text-xs">
                <div className="font-bold text-neutral-900 text-sm mb-1">Detalles del Servicio</div>
                <div className="flex justify-between py-1 border-b border-neutral-200/60">
                  <span className="text-neutral-500">Tipo de Servicio:</span>
                  <span className="font-bold text-neutral-800">
                    {activeOrder.serviceType === 'estacionario'
                      ? 'Tanque Estacionario'
                      : 'Cilindro Portátil'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-200/60">
                  <span className="text-neutral-500">Suministro solicitado:</span>
                  <span className="font-bold text-blue-700">{formatServiceSummary(activeOrder)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-200/60">
                  <span className="text-neutral-500">Ubicación del Tanque:</span>
                  <span className="font-semibold text-neutral-800">
                    {TANK_LOCATION_LABELS[activeOrder.tankLocation] || 'Azotea'}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-200/60 gap-2">
                  <span className="text-neutral-500 shrink-0">Dirección:</span>
                  <span className="font-semibold text-neutral-800 text-right truncate">
                    {activeOrder.deliveryLocation.address}
                  </span>
                </div>
                {activeOrder.streetReferences && (
                  <div className="flex justify-between py-1 border-b border-neutral-200/60 gap-2">
                    <span className="text-neutral-500 shrink-0">Referencias:</span>
                    <span className="font-medium text-neutral-700 text-right">
                      {activeOrder.streetReferences}
                    </span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-neutral-200/60">
                  <span className="text-neutral-500">Método de Pago:</span>
                  <span className="font-semibold text-neutral-800 capitalize">
                    {activeOrder.paymentMethod}{' '}
                    {activeOrder.cashChangeFor ? `(Cambio de $${activeOrder.cashChangeFor})` : ''}
                  </span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-bold text-neutral-900">
                  <span>
                    {activeOrder.orderMode === 'full_tank' ? 'Total:' : 'Total Estimado:'}
                  </span>
                  <span className="text-blue-700 text-base">
                    {activeOrder.orderMode === 'full_tank'
                      ? 'Según medidor'
                      : `$${activeOrder.estimatedTotal} MXN`}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-2">
                {activeOrder.status !== 'supplying' && (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => setShowCancelConfirm(true)}
                    className="w-full min-h-[44px] rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Cancelar este pedido
                  </button>
                )}
                {centralWhatsAppPhone && (
                  <a
                    href={centralSupportWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition-colors cursor-pointer shadow-xs"
                  >
                    <MessageCircle className="w-4 h-4 text-white" />
                    <span>WhatsApp Central de Gas</span>
                  </a>
                )}
              </div>
            </div>
          ) : (
            /* NEW GAS ORDER FORM + OPTIONAL DIGITAL RECEIPT */
            <form onSubmit={handleCreateOrder} className="space-y-5">
              {/* Digital Receipt Banner for recently completed service */}
              {recentCompletedReceipt && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div>
                        <div className="text-xs font-extrabold text-emerald-900">
                          ¡Último servicio completado!
                        </div>
                        <div className="text-[11px] text-emerald-700">
                          Unidad #{recentCompletedReceipt.assignedUnitNumber || '—'} ·{' '}
                          {recentCompletedReceipt.driverName || 'Operador'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedReceiptOrderId(recentCompletedReceipt.id)}
                      className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      aria-label="Cerrar comprobante"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/80 border border-emerald-200/70 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-neutral-600">Suministro:</span>
                      <span className="font-bold text-neutral-900">
                        {formatServiceSummary(recentCompletedReceipt)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-600">Total cobrado:</span>
                      <span className="font-display font-extrabold text-emerald-700">
                        ${recentCompletedReceipt.finalTotal || recentCompletedReceipt.estimatedTotal}{' '}
                        MXN
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-600">Pago:</span>
                      <span className="font-semibold text-neutral-800 capitalize">
                        {recentCompletedReceipt.paymentMethod}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Inline Form Error Banner */}
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormError('')}
                    className="p-0.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Product Selector Tabs */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
                  1. Selecciona tu tipo de servicio
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-neutral-100 border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => setServiceType('estacionario')}
                    className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      serviceType === 'estacionario'
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'text-neutral-600 hover:text-black hover:bg-white/50'
                    }`}
                  >
                    <Flame className="w-4 h-4 text-amber-300 fill-amber-300" />
                    <span>Estacionario (Pipa)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setServiceType('cilindro')}
                    className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      serviceType === 'cilindro'
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'text-neutral-600 hover:text-black hover:bg-white/50'
                    }`}
                  >
                    <Truck className="w-4 h-4 text-amber-300" />
                    <span>Cilindro Portátil</span>
                  </button>
                </div>
              </div>

              {/* Service Sub-Options */}
              {serviceType === 'estacionario' ? (
                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-800">
                      ¿Cómo deseas pedir tu gas?
                    </span>
                    <span className="text-xs font-semibold text-blue-700 font-mono">
                      Oficial: ${settings.pricePerLiter}/L
                    </span>
                  </div>

                  {/* Mode Chips */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { key: 'amount', label: 'Por Dinero ($)' },
                      { key: 'liters', label: 'Por Litros (L)' },
                      { key: 'full_tank', label: 'Tanque Lleno' },
                    ].map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setEstacionarioMode(m.key as EstacionarioOrderMode)}
                        className={`min-h-[40px] px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          estacionarioMode === m.key
                            ? 'bg-white border-blue-600 text-blue-700 shadow-xs ring-2 ring-blue-500/20'
                            : 'bg-white/60 border-neutral-200 text-neutral-600 hover:bg-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {estacionarioMode === 'amount' && (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[300, 500, 1000, 1500].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setEstacionarioAmount(amt)}
                            className={`min-h-[38px] rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              estacionarioAmount === amt
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-300'
                            }`}
                          >
                            ${amt}
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-sm font-bold text-neutral-400">
                          $
                        </span>
                        <input
                          type="number"
                          min={Math.round(settings.minLiterOrder * settings.pricePerLiter)}
                          step={50}
                          value={estacionarioAmount}
                          onChange={(e) => setEstacionarioAmount(Math.max(100, Number(e.target.value)))}
                          placeholder="Otro monto en pesos"
                          className="w-full min-h-[44px] pl-7 pr-3 rounded-xl bg-white border border-neutral-200 text-sm font-bold text-neutral-900 focus:outline-none focus:border-blue-600"
                        />
                      </div>
                      <div className="text-xs text-blue-700 font-semibold flex items-center gap-1">
                        <Info className="w-3.5 h-3.5" />
                        <span>
                          Equivale a aproximadamente <strong>{computedLiters} Litros</strong>
                        </span>
                      </div>
                    </div>
                  )}

                  {estacionarioMode === 'liters' && (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[30, 50, 100, 200].map((lts) => (
                          <button
                            key={lts}
                            type="button"
                            onClick={() => setEstacionarioLiters(lts)}
                            className={`min-h-[38px] rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              estacionarioLiters === lts
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-300'
                            }`}
                          >
                            {lts} L
                          </button>
                        ))}
                      </div>
                      <input
                        type="number"
                        min={settings.minLiterOrder}
                        step={5}
                        value={estacionarioLiters}
                        onChange={(e) =>
                          setEstacionarioLiters(Math.max(settings.minLiterOrder, Number(e.target.value)))
                        }
                        placeholder="Cantidad de litros"
                        className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-neutral-200 text-sm font-bold text-neutral-900 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  )}

                  {estacionarioMode === 'full_tank' && (
                    <div className="p-3 rounded-xl bg-blue-100/60 text-blue-900 text-xs leading-relaxed">
                      La pipa despachará hasta el 85% de capacidad de seguridad de tu tanque
                      estacionario y al terminar te cobrará exactamente los litros marcados en el
                      medidor.
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-800">
                      Selecciona el peso del cilindro
                    </span>
                    <span className="text-xs font-semibold text-blue-700">Precios oficiales</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { type: '10kg', label: '10 Kilogramos', price: settings.cylinderPrice10kg },
                      { type: '20kg', label: '20 Kilogramos', price: settings.cylinderPrice20kg },
                      {
                        type: '30kg',
                        label: '30 Kilogramos',
                        price: settings.cylinderPrice30kg,
                        popular: true,
                      },
                      { type: '45kg', label: '45 Kilogramos', price: settings.cylinderPrice45kg },
                    ].map((c) => (
                      <button
                        key={c.type}
                        type="button"
                        onClick={() => setCylinderType(c.type as CylinderCapacity)}
                        className={`p-3 rounded-xl text-left border transition-all cursor-pointer relative ${
                          cylinderType === c.type
                            ? 'bg-white border-blue-600 shadow-sm ring-2 ring-blue-500/20'
                            : 'bg-white/70 border-neutral-200 hover:bg-white'
                        }`}
                      >
                        {c.popular && (
                          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                            Más común
                          </span>
                        )}
                        <div className="font-display font-bold text-neutral-900 text-sm">
                          {c.type.toUpperCase()}
                        </div>
                        <div className="text-xs text-neutral-500">{c.label}</div>
                        <div className="text-sm font-extrabold text-blue-700 mt-1">
                          ${c.price} MXN
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-neutral-200/60">
                    <span className="text-xs font-bold text-neutral-800">
                      Cantidad de cilindros:
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setCylinderQuantity((q) => Math.max(1, q - 1))}
                        className="w-8 h-8 rounded-lg bg-white border border-neutral-200 text-neutral-700 font-bold hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <span className="font-display font-extrabold text-base text-neutral-900 w-6 text-center">
                        {cylinderQuantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCylinderQuantity((q) => Math.min(10, q + 1))}
                        className="w-8 h-8 rounded-lg bg-white border border-neutral-200 text-neutral-700 font-bold hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Delivery Address & References */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500">
                  2. Dirección de Entrega y Acceso
                </label>

                <PlaceSearchInput
                  id="delivery-address"
                  label="Dirección de tu casa o negocio"
                  placeholder="Calle, número, colonia, ciudad..."
                  value={deliveryText}
                  onChangeText={(val) => {
                    setDeliveryText(val);
                    if (deliveryPlace) setDeliveryPlace(null);
                  }}
                  onSelectPlace={(place) => {
                    setDeliveryPlace(place);
                    setDeliveryText(place.address);
                    setMapCenter({ lat: place.lat, lng: place.lng });
                    setFocusTarget(place);
                    setFocusNonce((n) => n + 1);
                    setFormError('');
                  }}
                  onUseCurrentLocation={handleUseCurrentLocation}
                  locating={locating}
                  onPickOnMap={() => {
                    const next = !isPickingOnMap;
                    setIsPickingOnMap(next);
                    if (next) setMobileView('map');
                  }}
                  isPickingOnMap={isPickingOnMap}
                  biasCenter={mapCenter}
                  dotColor="black"
                />

                <div>
                  <label
                    htmlFor="street-refs"
                    className="block text-xs font-semibold text-neutral-700 mb-1"
                  >
                    Referencias de la fachada / Entrecalles (opcional)
                  </label>
                  <input
                    id="street-refs"
                    type="text"
                    value={streetReferences}
                    onChange={(e) => setStreetReferences(e.target.value)}
                    placeholder="Ej. Casa blanca con portón café, entre Hidalgo y Zaragoza"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 border border-transparent focus:bg-white focus:border-blue-600 text-sm text-neutral-900 placeholder:text-neutral-500 transition-colors focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tank-loc"
                    className="block text-xs font-semibold text-neutral-700 mb-1"
                  >
                    ¿Dónde se encuentra tu tanque? (Para calcular la manguera o carga)
                  </label>
                  <select
                    id="tank-loc"
                    value={tankLocation}
                    onChange={(e) => setTankLocation(e.target.value as TankLocation)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 border border-transparent focus:bg-white focus:border-blue-600 text-sm text-neutral-900 transition-colors focus:outline-none cursor-pointer"
                  >
                    <option value="planta_baja">Planta baja / A nivel de banqueta</option>
                    <option value="azotea_1">Azotea 1er Nivel (1 piso arriba)</option>
                    <option value="azotea_2">Azotea 2do Nivel (2 pisos arriba)</option>
                    <option value="azotea_3_mas">Azotea 3er Nivel o superior</option>
                    <option value="patio">Patio trasero / Pasillo de servicio</option>
                  </select>
                </div>
              </div>

              {/* Payment Method & Invoicing */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500">
                  3. Forma de Pago y Facturación
                </label>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'efectivo', label: 'Efectivo', icon: '💵' },
                    { key: 'tarjeta', label: 'Tarjeta (Terminal)', icon: '💳' },
                    { key: 'transferencia', label: 'Transferencia', icon: '📱' },
                  ].map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setPaymentMethod(m.key as PaymentMethod)}
                      className={`min-h-[44px] p-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        paymentMethod === m.key
                          ? 'bg-white border-blue-600 text-blue-700 shadow-xs ring-2 ring-blue-500/20'
                          : 'bg-white/60 border-neutral-200 text-neutral-600 hover:bg-white'
                      }`}
                    >
                      <span className="text-base">{m.icon}</span>
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>

                {paymentMethod === 'efectivo' && (
                  <div>
                    <label
                      htmlFor="cash-change"
                      className="block text-xs font-semibold text-neutral-700 mb-1"
                    >
                      ¿Pagas con billete grande? (Opcional, para llevar cambio)
                    </label>
                    <input
                      id="cash-change"
                      type="number"
                      value={cashChangeFor}
                      onChange={(e) => setCashChangeFor(e.target.value)}
                      placeholder="Ej. 1000"
                      className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 border border-transparent focus:bg-white focus:border-blue-600 text-sm text-neutral-900 placeholder:text-neutral-500 transition-colors focus:outline-none"
                    />
                  </div>
                )}

                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="inv-check"
                      className="flex items-center gap-2 text-xs font-bold text-neutral-800 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-blue-600" />
                      <span>¿Requieres Factura Fiscal (CFDI)?</span>
                    </label>
                    <input
                      id="inv-check"
                      type="checkbox"
                      checked={requiresInvoice}
                      onChange={(e) => setRequiresInvoice(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </div>

                  {requiresInvoice && (
                    <div className="space-y-2 pt-2 border-t border-neutral-200">
                      <input
                        type="text"
                        value={invoiceRfc}
                        onChange={(e) => setInvoiceRfc(e.target.value.toUpperCase())}
                        placeholder="RFC (ej. GOMC850212AB1)"
                        className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-neutral-200 text-xs font-mono uppercase focus:outline-none focus:border-blue-600"
                      />
                      <input
                        type="text"
                        value={invoiceRazonSocial}
                        onChange={(e) => setInvoiceRazonSocial(e.target.value)}
                        placeholder="Razón Social o Nombre Fiscal"
                        className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-neutral-200 text-xs focus:outline-none focus:border-blue-600"
                      />
                      <input
                        type="email"
                        value={invoiceEmail}
                        onChange={(e) => setInvoiceEmail(e.target.value)}
                        placeholder="Correo para envío de XML y PDF"
                        className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-neutral-200 text-xs focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Total & Submit Buttons */}
              <div className="sticky bottom-0 pt-3 pb-2 bg-white border-t border-neutral-100 space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <div className="text-xs text-neutral-500 font-semibold">
                      {serviceType === 'estacionario' && estacionarioMode === 'full_tank'
                        ? 'Cobro al finalizar'
                        : 'Total a pagar estimado'}
                    </div>
                    <div className="text-xl font-display font-extrabold text-blue-700">
                      {serviceType === 'estacionario' && estacionarioMode === 'full_tank'
                        ? 'Según medidor'
                        : `$${computedTotal} MXN`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-neutral-500">Unidades en zona</div>
                    <div className="text-xs font-bold text-emerald-600 flex items-center gap-1 justify-end">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                      <span>
                        {state.units.filter((u) => u.status === 'available').length} disponibles
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !deliveryPlace}
                  className="w-full min-h-[52px] rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50 text-white font-display font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Flame className="w-5 h-5 text-amber-300 fill-amber-300" />
                  <span>
                    {isSubmitting
                      ? 'Procesando pedido...'
                      : serviceType === 'estacionario' && estacionarioMode === 'full_tank'
                      ? 'Pedir Tanque Lleno Ahora'
                      : `Pedir Gas Ahora • $${computedTotal} MXN`}
                  </span>
                </button>

                {centralWhatsAppPhone && (
                  hasAddressForWhatsApp ? (
                    <a
                      href={centralDirectOrderWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-display font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Pedir Directo por WhatsApp Central</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setFormError(
                          'Escribe o selecciona primero tu dirección para enviar tu pedido por WhatsApp Central.'
                        )
                      }
                      className="w-full min-h-[46px] rounded-2xl bg-emerald-600/80 hover:bg-emerald-600 text-white font-display font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Pedir Directo por WhatsApp Central</span>
                    </button>
                  )
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* RIGHT PANEL: Full interactive Live Map (full-screen on mobile when Map tab active) */}
      <div
        className={`${
          mobileView === 'map' ? 'flex' : 'hidden lg:flex'
        } flex-1 relative h-full pb-[60px] lg:pb-0 w-full`}
      >
        <TaxiLiveMap
          center={mapCenter}
          focusTarget={focusTarget}
          focusNonce={focusNonce}
          userLocation={gpsFix ? { lat: gpsFix.lat, lng: gpsFix.lng } : null}
          deliveryLocation={activeOrder ? activeOrder.deliveryLocation : deliveryPlace}
          units={state.units}
          highlightedUnitNumber={activeOrder?.assignedUnitNumber}
          routeOrigin={
            activeOrder && assignedUnit?.location
              ? { lat: assignedUnit.location.lat, lng: assignedUnit.location.lng }
              : null
          }
          routeDestination={activeOrder ? activeOrder.deliveryLocation : null}
          routeStrokeColor="#2563EB"
          onRouteCalculated={setRouteMetrics}
          onMapClick={isPickingOnMap ? handleMapClick : undefined}
          pickingHint={
            isPickingOnMap
              ? 'Toca en el mapa exactamente dónde está tu casa o negocio'
              : null
          }
          onRecenter={() => {
            if (gpsFix) {
              setMapCenter({ lat: gpsFix.lat, lng: gpsFix.lng });
              setFocusTarget({ address: 'Mi ubicación', lat: gpsFix.lat, lng: gpsFix.lng });
              setFocusNonce((n) => n + 1);
            }
          }}
        />
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav
        aria-label="Navegación móvil cliente"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-neutral-200 shadow-xl pb-safe"
      >
        <div className="grid grid-cols-3 h-[60px]">
          <button
            type="button"
            onClick={() => setMobileView('order')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              mobileView === 'order' ? 'text-blue-600' : 'text-neutral-500'
            }`}
          >
            <div className="relative">
              <Flame className="w-5 h-5" />
              {activeOrder && (
                <span className="absolute -top-1 -right-2 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              )}
            </div>
            <span>{activeOrder ? 'Mi Pedido' : 'Pedir Gas'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileView('map')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              mobileView === 'map' ? 'text-blue-600' : 'text-neutral-500'
            }`}
          >
            <MapIcon className="w-5 h-5" />
            <span>Mapa en Vivo</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileView('history')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              mobileView === 'history' ? 'text-blue-600' : 'text-neutral-500'
            }`}
          >
            <History className="w-5 h-5" />
            <span>Historial</span>
          </button>
        </div>
      </nav>

      {/* CANCEL CONFIRMATION MODAL (replaces window.confirm) */}
      {showCancelConfirm && activeOrder && (
        <div
          onClick={() => setShowCancelConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display font-bold text-neutral-900 text-lg">
              ¿Cancelar pedido de gas?
            </h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Si cancelas este pedido, se notificará inmediatamente a la central y a la unidad
              asignada.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCancelConfirm(false)}
                className="min-h-[44px] rounded-xl border border-neutral-200 text-neutral-700 font-bold text-xs hover:bg-neutral-50 cursor-pointer"
              >
                Mantener Pedido
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleConfirmCancelOrder()}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
              >
                {cancelling ? 'Cancelando...' : 'Sí, Cancelar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL PRICE MODAL */}
      {showPriceModal && (
        <div
          onClick={() => setShowPriceModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="presentation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <Fuel className="w-5 h-5 text-blue-600" />
                <h3 className="font-display font-bold text-neutral-900 text-lg">
                  Precios Oficiales de Gas LP
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPriceModal(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-neutral-500">
              {settings.weeklyPriceNotice}. Actualizados y regulados periódicamente.
            </p>

            <div className="space-y-2">
              <div className="font-bold text-xs uppercase tracking-wider text-neutral-400">
                Tanque Estacionario (Pipa)
              </div>
              <div className="flex justify-between items-center p-3 rounded-xl bg-blue-50 border border-blue-100">
                <span className="text-sm font-semibold text-blue-950">Precio por Litro</span>
                <span className="font-display font-extrabold text-blue-700 text-base">
                  ${settings.pricePerLiter} MXN
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-xs uppercase tracking-wider text-neutral-400">
                Cilindros Portátiles
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                  <div className="text-neutral-500">Cilindro 10 kg</div>
                  <div className="font-display font-bold text-neutral-900 text-sm mt-0.5">
                    ${settings.cylinderPrice10kg} MXN
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                  <div className="text-neutral-500">Cilindro 20 kg</div>
                  <div className="font-display font-bold text-neutral-900 text-sm mt-0.5">
                    ${settings.cylinderPrice20kg} MXN
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200">
                  <div className="text-blue-900 font-semibold">Cilindro 30 kg (Común)</div>
                  <div className="font-display font-extrabold text-blue-700 text-sm mt-0.5">
                    ${settings.cylinderPrice30kg} MXN
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                  <div className="text-neutral-500">Cilindro 45 kg</div>
                  <div className="font-display font-bold text-neutral-900 text-sm mt-0.5">
                    ${settings.cylinderPrice45kg} MXN
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPriceModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white font-bold text-sm hover:bg-black transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS DRAWER */}
      {showNotifications && (
        <NotificationsView
          notifications={notifications}
          userRole="customer"
          onClose={() => setShowNotifications(false)}
          onMarkAllRead={onMarkAllNotificationsRead}
          onClearAll={onClearNotifications}
        />
      )}

      {/* PROFILE & LOGOUT MODAL (no unprotected admin button!) */}
      {showProfileModal && (
        <div
          onClick={() => setShowProfileModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="presentation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h3 className="font-display font-bold text-neutral-900 text-lg">Mi Perfil</h3>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1">
                  Tu Nombre
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-sm font-semibold text-neutral-900 focus:outline-none focus:border-blue-600 border border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1">
                  Teléfono Móvil
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-sm font-semibold text-neutral-900 focus:outline-none focus:border-blue-600 border border-transparent"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  onUpdateProfile({ ...profile, name: editName, phone: editPhone });
                  setProfileSaved(true);
                  setTimeout(() => setProfileSaved(false), 2000);
                }}
                className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-colors cursor-pointer"
              >
                {profileSaved ? '¡Guardado con éxito!' : 'Guardar Datos'}
              </button>
            </div>

            <div className="pt-3 border-t border-neutral-100 space-y-2">
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl text-red-600 hover:bg-red-50 font-bold text-xs transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Cambiar de Rol / Cerrar Sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
