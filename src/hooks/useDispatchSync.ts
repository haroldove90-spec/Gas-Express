import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  sendSystemNotification,
  type AppNotification,
  type SoundType,
} from '../lib/notifications';
import type {
  CylinderCapacity,
  DispatchState,
  EstacionarioOrderMode,
  GasOrder,
  GasPricingSettings,
  GasUnit,
  InvoiceData,
  OrderStatus,
  PaymentMethod,
  PlaceLocation,
  ServiceType,
  TankLocation,
  UnitStatus,
  UnitType,
  UserRole,
} from '../types';
import { DEFAULT_GAS_SETTINGS, DEFAULT_UNITS } from '../types';

const LOCAL_STATE_KEY = 'gas_dispatch_local_state';
const NOTIFICATIONS_STORAGE_KEY = 'gas_app_notifications';
const SETTINGS_STORAGE_KEY = 'gas_app_settings';

export interface DispatchSyncContext {
  role: UserRole | null;
  customerId?: string | null;
  driverUnitNumber?: number | null;
  driverUnitType?: UnitType | null;
  isAdmin?: boolean;
}

interface SupabaseGasUnitRow {
  unit_number: number;
  id?: string | null;
  type?: string | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  plate?: string | null;
  capacity_description?: string | null;
  status?: string | null;
  lat?: number | null;
  lng?: number | null;
  heading?: number | null;
  accuracy?: number | null;
  active_order_id?: string | null;
  available_since?: string | null;
  updated_at?: string | null;
}

interface SupabaseGasOrderRow {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_lat: number;
  delivery_lng: number;
  street_references?: string | null;
  tank_location?: string | null;
  service_type: string;
  order_mode?: string | null;
  requested_liters?: number | null;
  requested_amount?: number | null;
  estimated_liters?: number | null;
  cylinder_type?: string | null;
  cylinder_quantity?: number | null;
  payment_method?: string | null;
  cash_change_for?: number | null;
  requires_invoice?: boolean | null;
  invoice_data?: InvoiceData | null;
  estimated_total?: number | null;
  final_total?: number | null;
  supplied_liters?: number | null;
  status?: string | null;
  assigned_unit_number?: number | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  distance_km?: number | null;
  duration_min?: number | null;
  created_at?: string | null;
  assigned_at?: string | null;
  arrived_at?: string | null;
  supplying_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
}

interface SupabaseGasSettingsRow {
  id: string;
  price_per_liter?: number | null;
  min_liter_order?: number | null;
  cylinder_price_10kg?: number | null;
  cylinder_price_20kg?: number | null;
  cylinder_price_30kg?: number | null;
  cylinder_price_45kg?: number | null;
  currency?: string | null;
  dispatch_whatsapp?: string | null;
  emergency_phone?: string | null;
  company_name?: string | null;
  weekly_price_notice?: string | null;
  updated_at?: string | null;
}

function approxMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isUnitCompatibleWithService(unitType: UnitType | null | undefined, serviceType: ServiceType): boolean {
  if (!unitType || unitType === 'mixto') return true;
  if (unitType === 'pipa') return serviceType === 'estacionario';
  if (unitType === 'camioneta_cilindros') return serviceType === 'cilindro';
  return true;
}

function mapSupabaseUnit(row: SupabaseGasUnitRow): GasUnit {
  const updatedAtMs = row.updated_at ? new Date(row.updated_at).getTime() : Date.now();
  const unitType: UnitType =
    row.type === 'pipa' || row.type === 'camioneta_cilindros' || row.type === 'mixto'
      ? row.type
      : 'pipa';
  const unitStatus: UnitStatus =
    row.status === 'available' || row.status === 'busy' || row.status === 'offline'
      ? row.status
      : 'offline';

  return {
    id: row.id || `unit-${row.unit_number}`,
    unitNumber: row.unit_number,
    type: unitType,
    driverName: row.driver_name || '',
    driverPhone: row.driver_phone || '',
    plate: row.plate || `GAS-${row.unit_number}`,
    capacityDescription: row.capacity_description || '',
    status: unitStatus,
    location:
      typeof row.lat === 'number' && typeof row.lng === 'number'
        ? {
            lat: row.lat,
            lng: row.lng,
            heading: row.heading ?? null,
            accuracy: row.accuracy ?? null,
            updatedAt: updatedAtMs,
          }
        : null,
    activeOrderId: row.active_order_id || null,
    availableSince: row.available_since ? new Date(row.available_since).getTime() : null,
    updatedAt: updatedAtMs,
  };
}

function mapSupabaseOrder(row: SupabaseGasOrderRow): GasOrder {
  const serviceType: ServiceType = row.service_type === 'cilindro' ? 'cilindro' : 'estacionario';
  return {
    id: row.id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    deliveryLocation: {
      address: row.delivery_address,
      lat: Number(row.delivery_lat),
      lng: Number(row.delivery_lng),
    },
    streetReferences: row.street_references || '',
    tankLocation: (row.tank_location as TankLocation) || 'azotea_1',
    serviceType,
    orderMode: (row.order_mode as EstacionarioOrderMode) || undefined,
    requestedLiters: row.requested_liters != null ? Number(row.requested_liters) : undefined,
    requestedAmount: row.requested_amount != null ? Number(row.requested_amount) : undefined,
    estimatedLiters: row.estimated_liters != null ? Number(row.estimated_liters) : undefined,
    cylinderType: (row.cylinder_type as CylinderCapacity) || undefined,
    cylinderQuantity: row.cylinder_quantity != null ? Number(row.cylinder_quantity) : undefined,
    paymentMethod: (row.payment_method as PaymentMethod) || 'efectivo',
    cashChangeFor: row.cash_change_for != null ? Number(row.cash_change_for) : undefined,
    requiresInvoice: Boolean(row.requires_invoice),
    invoiceData: row.invoice_data || undefined,
    estimatedTotal: Number(row.estimated_total) || 0,
    finalTotal: row.final_total != null ? Number(row.final_total) : undefined,
    suppliedLiters: row.supplied_liters != null ? Number(row.supplied_liters) : undefined,
    status: (row.status as OrderStatus) || 'pending',
    assignedUnitNumber: row.assigned_unit_number ?? null,
    driverName: row.driver_name || null,
    driverPhone: row.driver_phone || null,
    distanceKm: row.distance_km != null ? Number(row.distance_km) : undefined,
    durationMin: row.duration_min != null ? Number(row.duration_min) : undefined,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    assignedAt: row.assigned_at ? new Date(row.assigned_at).getTime() : null,
    arrivedAt: row.arrived_at ? new Date(row.arrived_at).getTime() : null,
    supplyingAt: row.supplying_at ? new Date(row.supplying_at).getTime() : null,
    completedAt: row.completed_at ? new Date(row.completed_at).getTime() : null,
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at).getTime() : null,
  };
}

function mapSupabaseSettings(row: SupabaseGasSettingsRow): GasPricingSettings {
  return {
    pricePerLiter: Number(row.price_per_liter) || DEFAULT_GAS_SETTINGS.pricePerLiter,
    minLiterOrder: Number(row.min_liter_order) || DEFAULT_GAS_SETTINGS.minLiterOrder,
    cylinderPrice10kg: Number(row.cylinder_price_10kg) || DEFAULT_GAS_SETTINGS.cylinderPrice10kg,
    cylinderPrice20kg: Number(row.cylinder_price_20kg) || DEFAULT_GAS_SETTINGS.cylinderPrice20kg,
    cylinderPrice30kg: Number(row.cylinder_price_30kg) || DEFAULT_GAS_SETTINGS.cylinderPrice30kg,
    cylinderPrice45kg: Number(row.cylinder_price_45kg) || DEFAULT_GAS_SETTINGS.cylinderPrice45kg,
    currency: row.currency || DEFAULT_GAS_SETTINGS.currency,
    dispatchWhatsApp: row.dispatch_whatsapp || DEFAULT_GAS_SETTINGS.dispatchWhatsApp,
    emergencyPhone: row.emergency_phone || DEFAULT_GAS_SETTINGS.emergencyPhone,
    companyName: row.company_name || DEFAULT_GAS_SETTINGS.companyName,
    weeklyPriceNotice: row.weekly_price_notice || DEFAULT_GAS_SETTINGS.weeklyPriceNotice,
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
  };
}

function loadSavedSettings(): GasPricingSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        return {
          ...DEFAULT_GAS_SETTINGS,
          ...parsed,
        };
      }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_GAS_SETTINGS };
}

function loadLocalState(): DispatchState {
  const savedSettings = loadSavedSettings();
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DispatchState>;
      if (Array.isArray(parsed.units) && (Array.isArray(parsed.orders) || Array.isArray(parsed.rides))) {
        const orders = parsed.orders || parsed.rides || [];
        return {
          units: parsed.units,
          orders: orders as GasOrder[],
          rides: orders as GasOrder[],
          settings: parsed.settings ? { ...savedSettings, ...parsed.settings } : savedSettings,
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    units: JSON.parse(JSON.stringify(DEFAULT_UNITS)) as GasUnit[],
    orders: [],
    rides: [],
    settings: savedSettings,
  };
}

function saveLocalState(next: DispatchState) {
  try {
    localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function loadSavedNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function useDispatchSync(syncContext?: DispatchSyncContext) {
  const [state, setState] = useState<DispatchState>(loadLocalState);
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [notifications, setNotifications] = useState<AppNotification[]>(loadSavedNotifications);
  const [toastNotification, setToastNotification] = useState<AppNotification | null>(null);

  const stateRef = useRef<DispatchState>(state);
  stateRef.current = state;

  const contextRef = useRef<DispatchSyncContext | undefined>(syncContext);
  contextRef.current = syncContext;

  // Single source of truth flag: once Supabase tables respond cleanly, disable local WS/API overrides
  const supabaseActiveRef = useRef<boolean>(false);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const realtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Deduplicate realtime alerts triggered by our own local mutations
  const recentLocalMutationsRef = useRef<Map<string, number>>(new Map());
  // Throttle GPS writes to Supabase
  const lastGpsWriteRef = useRef<{ ts: number; lat: number; lng: number } | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markLocalMutation = useCallback((key: string) => {
    const now = Date.now();
    recentLocalMutationsRef.current.set(key, now);
    // Prune entries older than 8s
    for (const [k, t] of recentLocalMutationsRef.current.entries()) {
      if (now - t > 8000) recentLocalMutationsRef.current.delete(k);
    }
  }, []);

  const wasRecentLocalMutation = useCallback((key: string) => {
    const t = recentLocalMutationsRef.current.get(key);
    if (!t) return false;
    return Date.now() - t < 8000;
  }, []);

  const triggerNotification = useCallback(
    (
      title: string,
      message: string,
      soundType: SoundType = 'general',
      targetRole: 'customer' | 'driver' | 'admin' | 'passenger' | 'all' = 'all'
    ) => {
      const normalizedRole = (targetRole === 'passenger' ? 'customer' : targetRole) as
        | 'customer'
        | 'driver'
        | 'admin'
        | 'all';
      const newNotification: AppNotification = {
        id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        body: message,
        message,
        type: soundType,
        soundType,
        timestamp: Date.now(),
        read: false,
        role: normalizedRole,
        targetRole: normalizedRole,
      };

      setNotifications((prev) => {
        const next = [newNotification, ...prev].slice(0, 50);
        try {
          localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      setToastNotification(newNotification);
      sendSystemNotification(title, message, soundType);
    },
    []
  );

  const dismissToast = useCallback(() => {
    setToastNotification(null);
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      try {
        localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
    try {
      localStorage.removeItem(NOTIFICATIONS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const commitState = useCallback((updater: (prev: DispatchState) => DispatchState) => {
    setState((prev) => {
      const next = updater(prev);
      next.rides = next.orders;
      stateRef.current = next;
      saveLocalState(next);
      return next;
    });
  }, []);

  // Notify receiving devices when remote Realtime changes arrive
  const handleRemoteOrderEvent = useCallback(
    (eventType: 'INSERT' | 'UPDATE', updated: GasOrder, previous?: GasOrder) => {
      const ctx = contextRef.current;
      if (!ctx?.role) return;

      const mutKey = `${updated.id}:${updated.status}`;
      if (wasRecentLocalMutation(mutKey)) return;

      const isCustomerRole = ctx.role === 'customer' || ctx.role === 'passenger';
      const isDriverRole = ctx.role === 'driver';

      // 1. Driver / Admin notified on brand new pending order (or order released back to pending)
      if (
        isDriverRole &&
        updated.status === 'pending' &&
        (eventType === 'INSERT' || (previous && previous.status !== 'pending'))
      ) {
        if (ctx.isAdmin || isUnitCompatibleWithService(ctx.driverUnitType, updated.serviceType)) {
          const svc =
            updated.serviceType === 'estacionario'
              ? 'Pipa Estacionario'
              : `${updated.cylinderQuantity || 1}x Cilindro ${updated.cylinderType || '30kg'}`;
          triggerNotification(
            '🔥 Nuevo Pedido de Gas',
            `${updated.customerName} solicita ${svc} en ${updated.deliveryLocation.address}.`,
            'new_request',
            'driver'
          );
        }
        return;
      }

      // 2. Driver notified if customer or admin cancelled their assigned order
      if (
        isDriverRole &&
        previous &&
        previous.status !== 'cancelled' &&
        updated.status === 'cancelled' &&
        (previous.assignedUnitNumber === ctx.driverUnitNumber ||
          updated.assignedUnitNumber === ctx.driverUnitNumber)
      ) {
        triggerNotification(
          '❌ Pedido Cancelado',
          `El pedido de ${updated.customerName} fue cancelado.`,
          'trip_cancelled',
          'driver'
        );
        return;
      }

      // 3. Customer notified on status transitions for their own order
      if (
        isCustomerRole &&
        ctx.customerId &&
        updated.customerId === ctx.customerId &&
        previous &&
        previous.status !== updated.status
      ) {
        if (updated.status === 'en_route') {
          triggerNotification(
            '🚛 ¡Unidad de Gas en Camino!',
            `La unidad #${updated.assignedUnitNumber || ''} (${
              updated.driverName || 'Operador'
            }) va hacia tu domicilio.`,
            'driver_assigned',
            'customer'
          );
        } else if (updated.status === 'arrived') {
          triggerNotification(
            '📍 ¡La unidad de gas está afuera!',
            'El repartidor llegó a tu domicilio. Por favor acércate a la puerta.',
            'driver_arrived',
            'customer'
          );
        } else if (updated.status === 'supplying') {
          triggerNotification(
            '⛽ Suministrando Gas',
            'El surtido o entrega de tu gas está en proceso.',
            'supplying',
            'customer'
          );
        } else if (updated.status === 'completed') {
          triggerNotification(
            '✅ ¡Servicio Completado!',
            `Suministro finalizado por $${updated.finalTotal || updated.estimatedTotal} MXN. ¡Gracias por tu preferencia!`,
            'trip_completed',
            'customer'
          );
        } else if (updated.status === 'cancelled') {
          triggerNotification(
            '❌ Pedido Cancelado',
            'Tu pedido de gas ha sido cancelado.',
            'trip_cancelled',
            'customer'
          );
        } else if (updated.status === 'pending' && previous.status !== 'pending') {
          triggerNotification(
            '🔄 Reasignando Unidad',
            'Estamos asignando otra unidad cercana a tu domicilio.',
            'general',
            'customer'
          );
        }
      }
    },
    [triggerNotification, wasRecentLocalMutation]
  );

  // Fetch initial state from Supabase first; fallback to local server only if Supabase tables unavailable
  const fetchState = useCallback(async () => {
    let loadedFromSupabase = false;

    if (isSupabaseConfigured) {
      try {
        const [unitsRes, ordersRes, settingsRes] = await Promise.all([
          supabase.from('gas_units').select('*').order('unit_number', { ascending: true }),
          supabase
            .from('gas_orders')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(150),
          supabase.from('gas_settings').select('*').eq('id', 'default').maybeSingle(),
        ]);

        if (!unitsRes.error && !ordersRes.error) {
          loadedFromSupabase = true;
          supabaseActiveRef.current = true;
          setIsConnected(true);

          const mappedUnits = (unitsRes.data || []).map((row) =>
            mapSupabaseUnit(row as SupabaseGasUnitRow)
          );
          const mappedOrders = (ordersRes.data || []).map((row) =>
            mapSupabaseOrder(row as SupabaseGasOrderRow)
          );
          const mappedSettings =
            !settingsRes.error && settingsRes.data
              ? mapSupabaseSettings(settingsRes.data as SupabaseGasSettingsRow)
              : null;

          if (mappedSettings) {
            try {
              localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(mappedSettings));
            } catch {
              // ignore
            }
          }

          commitState((prev) => ({
            units: mappedUnits.length > 0 ? mappedUnits : prev.units,
            orders: mappedOrders,
            rides: mappedOrders,
            settings: mappedSettings || prev.settings,
          }));
        }
      } catch {
        // Fallback to local API if SQL tables aren't created yet
      }
    }

    if (!loadedFromSupabase && !supabaseActiveRef.current) {
      try {
        const res = await fetch('/api/state');
        if (res.ok) {
          const data = (await res.json()) as DispatchState;
          if (data && Array.isArray(data.units)) {
            commitState((prev) => ({
              units: data.units,
              orders: data.orders || data.rides || prev.orders,
              rides: data.orders || data.rides || prev.orders,
              settings: data.settings || prev.settings,
            }));
          }
        }
      } catch {
        // fallback to local state
      }
    }
  }, [commitState]);

  // Initial load + fallback WebSocket (ignored whenever Supabase is active)
  useEffect(() => {
    let unmounted = false;

    void fetchState().then(() => {
      // Only open local WS if Supabase is NOT active
      if (unmounted || supabaseActiveRef.current) return;

      function connectWs() {
        if (unmounted || supabaseActiveRef.current) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;

        try {
          const ws = new WebSocket(wsUrl);
          socketRef.current = ws;

          ws.onopen = () => {
            if (unmounted) return;
            setIsConnected(true);
          };

          ws.onmessage = (event) => {
            if (unmounted || supabaseActiveRef.current) return;
            try {
              const data = JSON.parse(event.data);
              if ((data.type === 'sync' || data.type === 'init') && data.state) {
                const incomingOrders: GasOrder[] =
                  data.state.orders || data.state.rides || stateRef.current.orders;
                if (data.type === 'sync') {
                  for (const ord of incomingOrders) {
                    const prev = stateRef.current.orders.find((o) => o.id === ord.id);
                    if (!prev) {
                      handleRemoteOrderEvent('INSERT', ord);
                    } else if (prev.status !== ord.status) {
                      handleRemoteOrderEvent('UPDATE', ord, prev);
                    }
                  }
                }
                commitState((prev) => ({
                  units: data.state.units || prev.units,
                  orders: incomingOrders,
                  rides: incomingOrders,
                  settings: data.state.settings || prev.settings,
                }));
              }
            } catch {
              // ignore
            }
          };

          ws.onclose = () => {
            if (unmounted || supabaseActiveRef.current) return;
            reconnectTimeoutRef.current = setTimeout(connectWs, 4000);
          };

          ws.onerror = () => {
            ws.close();
          };
        } catch {
          reconnectTimeoutRef.current = setTimeout(connectWs, 4000);
        }
      }

      connectWs();
    });

    return () => {
      unmounted = true;
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (socketRef.current) socketRef.current.close();
    };
  }, [commitState, fetchState, handleRemoteOrderEvent]);

  // Supabase Realtime Postgres Changes subscription
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    try {
      const channel = supabase
        .channel('gas_express_realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'gas_units' },
          (payload) => {
            supabaseActiveRef.current = true;
            if (payload.eventType === 'DELETE') {
              const oldRow = payload.old as { unit_number?: number };
              if (oldRow?.unit_number) {
                commitState((prev) => ({
                  ...prev,
                  units: prev.units.filter((u) => u.unitNumber !== oldRow.unit_number),
                }));
              }
            } else if (payload.new) {
              const updated = mapSupabaseUnit(payload.new as SupabaseGasUnitRow);
              commitState((prev) => {
                const exists = prev.units.some((u) => u.unitNumber === updated.unitNumber);
                const units = exists
                  ? prev.units.map((u) => (u.unitNumber === updated.unitNumber ? updated : u))
                  : [...prev.units, updated].sort((a, b) => a.unitNumber - b.unitNumber);
                return { ...prev, units };
              });
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'gas_orders' },
          (payload) => {
            supabaseActiveRef.current = true;
            if (payload.eventType === 'DELETE') {
              const oldRow = payload.old as { id?: string };
              if (oldRow?.id) {
                commitState((prev) => {
                  const orders = prev.orders.filter((o) => o.id !== oldRow.id);
                  return { ...prev, orders, rides: orders };
                });
              }
            } else if (payload.new) {
              const updated = mapSupabaseOrder(payload.new as SupabaseGasOrderRow);
              const previous = stateRef.current.orders.find((o) => o.id === updated.id);
              const evtType = payload.eventType === 'INSERT' ? 'INSERT' : 'UPDATE';

              commitState((prev) => {
                const exists = prev.orders.some((o) => o.id === updated.id);
                const orders = exists
                  ? prev.orders.map((o) => (o.id === updated.id ? updated : o))
                  : [updated, ...prev.orders];
                return { ...prev, orders, rides: orders };
              });

              handleRemoteOrderEvent(evtType, updated, previous);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'gas_settings' },
          (payload) => {
            supabaseActiveRef.current = true;
            if (payload.new) {
              const updated = mapSupabaseSettings(payload.new as SupabaseGasSettingsRow);
              try {
                localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
              } catch {
                // ignore
              }
              commitState((prev) => ({ ...prev, settings: updated }));
            }
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setIsConnected(true);
            // Close local fallback socket if Supabase Realtime is live
            if (socketRef.current) {
              socketRef.current.close();
              socketRef.current = null;
            }
          }
        });

      realtimeChannelRef.current = channel;

      return () => {
        void supabase.removeChannel(channel);
      };
    } catch {
      // ignore
    }
  }, [commitState, handleRemoteOrderEvent]);

  // --- ACTIONS ---

  // Register or restore driver session without clobbering active/busy state or unit metadata
  const registerDriverSession = useCallback(
    async (
      unitNumber: number,
      driverName: string,
      driverPhone: string,
      requestedStatus: UnitStatus = 'available',
      plate?: string,
      type: UnitType = 'pipa'
    ) => {
      const nowIso = new Date().toISOString();
      const existingUnit = stateRef.current.units.find((u) => u.unitNumber === unitNumber);
      const effectiveStatus: UnitStatus = existingUnit?.activeOrderId ? 'busy' : requestedStatus;

      commitState((prev) => {
        const exists = prev.units.some((u) => u.unitNumber === unitNumber);
        if (!exists) {
          const newUnit: GasUnit = {
            id: `unit-${unitNumber}`,
            unitNumber,
            type,
            driverName,
            driverPhone,
            plate: plate || `GAS-${unitNumber}`,
            capacityDescription:
              type === 'pipa'
                ? 'Pipa Estacionario'
                : type === 'mixto'
                ? 'Unidad Mixta'
                : 'Camioneta Cilindros',
            status: effectiveStatus,
            location: null,
            activeOrderId: null,
            availableSince: effectiveStatus === 'available' ? Date.now() : null,
            updatedAt: Date.now(),
          };
          return {
            ...prev,
            units: [...prev.units, newUnit].sort((a, b) => a.unitNumber - b.unitNumber),
          };
        }
        const units = prev.units.map((u) =>
          u.unitNumber === unitNumber
            ? {
                ...u,
                driverName: driverName || u.driverName,
                driverPhone: driverPhone || u.driverPhone,
                plate: plate || u.plate,
                status: u.activeOrderId ? ('busy' as UnitStatus) : requestedStatus,
                availableSince:
                  !u.activeOrderId && requestedStatus === 'available'
                    ? u.availableSince || Date.now()
                    : u.availableSince,
                updatedAt: Date.now(),
              }
            : u
        );
        return { ...prev, units };
      });

      if (isSupabaseConfigured) {
        try {
          const { data: dbUnit } = await supabase
            .from('gas_units')
            .select('unit_number, active_order_id, status')
            .eq('unit_number', unitNumber)
            .maybeSingle();

          if (dbUnit) {
            const safeStatus: UnitStatus = dbUnit.active_order_id ? 'busy' : requestedStatus;
            await supabase
              .from('gas_units')
              .update({
                driver_name: driverName,
                driver_phone: driverPhone,
                ...(plate ? { plate } : {}),
                status: safeStatus,
                ...(safeStatus === 'available' ? { available_since: nowIso } : {}),
                updated_at: nowIso,
              })
              .eq('unit_number', unitNumber);
          } else {
            await supabase.from('gas_units').insert({
              unit_number: unitNumber,
              id: `unit-${unitNumber}`,
              type,
              driver_name: driverName,
              driver_phone: driverPhone,
              plate: plate || `GAS-${unitNumber}`,
              capacity_description:
                type === 'pipa'
                  ? 'Pipa Estacionario'
                  : type === 'mixto'
                  ? 'Unidad Mixta'
                  : 'Camioneta Cilindros',
              status: effectiveStatus,
              available_since: effectiveStatus === 'available' ? nowIso : null,
              updated_at: nowIso,
            });
          }
          supabaseActiveRef.current = true;
          return;
        } catch {
          // fallback below
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/units/${unitNumber}/session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ driverName, driverPhone, status: effectiveStatus, plate, type }),
          });
        } catch {
          // local state already updated
        }
      }
    },
    [commitState]
  );

  // Update driver profile info
  const updateDriverProfile = useCallback(
    async (unitNumber: number, name: string, phone: string, plate?: string) => {
      commitState((prev) => {
        const units = prev.units.map((u) =>
          u.unitNumber === unitNumber
            ? { ...u, driverName: name, driverPhone: phone, plate: plate || u.plate, updatedAt: Date.now() }
            : u
        );
        return { ...prev, units };
      });

      if (isSupabaseConfigured) {
        try {
          await Promise.all([
            supabase
              .from('gas_units')
              .update({
                driver_name: name,
                driver_phone: phone,
                ...(plate ? { plate } : {}),
                updated_at: new Date().toISOString(),
              })
              .eq('unit_number', unitNumber),
            supabase
              .from('driver_accounts')
              .update({
                full_name: name,
                phone,
                ...(plate ? { plate } : {}),
                updated_at: new Date().toISOString(),
              })
              .eq('unit_number', unitNumber)
              .eq('role', 'driver'),
          ]);
          return;
        } catch {
          // fallback below
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/units/${unitNumber}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ driverName: name, driverPhone: phone, plate }),
          });
        } catch {
          // ignore
        }
      }
    },
    [commitState]
  );

  // Set unit availability status
  const setUnitStatus = useCallback(
    async (unitNumber: number, status: UnitStatus) => {
      const nowIso = new Date().toISOString();
      commitState((prev) => {
        const units = prev.units.map((u) =>
          u.unitNumber === unitNumber
            ? {
                ...u,
                status,
                availableSince: status === 'available' ? Date.now() : null,
                updatedAt: Date.now(),
              }
            : u
        );
        return { ...prev, units };
      });

      if (isSupabaseConfigured) {
        try {
          await supabase
            .from('gas_units')
            .update({
              status,
              available_since: status === 'available' ? nowIso : null,
              updated_at: nowIso,
            })
            .eq('unit_number', unitNumber);
          return;
        } catch {
          // fallback below
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/units/${unitNumber}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status }),
          });
        } catch {
          // ignore
        }
      }
    },
    [commitState]
  );

  // Send driver GPS location (throttled to protect DB quota and mobile battery)
  const sendDriverLocation = useCallback(
    async (
      unitNumber: number,
      lat: number,
      lng: number,
      heading?: number | null,
      accuracy?: number | null
    ) => {
      const now = Date.now();
      const location = {
        lat,
        lng,
        heading: heading ?? null,
        accuracy: accuracy ?? null,
        updatedAt: now,
      };

      commitState((prev) => {
        const units = prev.units.map((u) =>
          u.unitNumber === unitNumber ? { ...u, location, updatedAt: now } : u
        );
        return { ...prev, units };
      });

      const lastWrite = lastGpsWriteRef.current;
      const shouldPersist =
        !lastWrite ||
        now - lastWrite.ts >= 6000 ||
        approxMeters(lastWrite.lat, lastWrite.lng, lat, lng) >= 25;

      if (!shouldPersist) return;
      lastGpsWriteRef.current = { ts: now, lat, lng };

      if (isSupabaseConfigured && supabaseActiveRef.current) {
        try {
          await supabase
            .from('gas_units')
            .update({
              lat,
              lng,
              heading: heading ?? null,
              accuracy: accuracy ?? null,
              updated_at: new Date(now).toISOString(),
            })
            .eq('unit_number', unitNumber);
          return;
        } catch {
          // ignore
        }
      }

      if (!supabaseActiveRef.current) {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
          socketRef.current.send(
            JSON.stringify({
              type: 'location_update',
              unitNumber,
              location,
            })
          );
        }
        try {
          await fetch(`/api/units/${unitNumber}/location`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat, lng, heading, accuracy }),
          });
        } catch {
          // ignore
        }
      }
    },
    [commitState]
  );

  // Customer creates order
  const createOrder = useCallback(
    async (
      orderData: Partial<GasOrder> & {
        passengerId?: string;
        passengerName?: string;
        passengerPhone?: string;
        origin?: PlaceLocation;
        destination?: PlaceLocation;
        estimatedFare?: number;
      }
    ) => {
      const customerId = orderData.customerId || orderData.passengerId || `cust_${Date.now()}`;
      const customerName = orderData.customerName || orderData.passengerName || 'Cliente';
      const customerPhone = orderData.customerPhone || orderData.passengerPhone || '';
      const deliveryLocation =
        orderData.deliveryLocation || orderData.destination || orderData.origin!;

      const pricePerLiter = stateRef.current.settings.pricePerLiter;
      const estimatedLiters =
        orderData.serviceType === 'estacionario'
          ? orderData.orderMode === 'amount' && orderData.requestedAmount
            ? Math.round((orderData.requestedAmount / pricePerLiter) * 10) / 10
            : orderData.orderMode === 'full_tank'
            ? undefined
            : orderData.requestedLiters || 50
          : undefined;

      const newOrder: GasOrder = {
        id: `gas_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        customerId,
        customerName,
        customerPhone,
        deliveryLocation,
        streetReferences: orderData.streetReferences || '',
        tankLocation: orderData.tankLocation || 'azotea_1',
        serviceType: orderData.serviceType || 'estacionario',
        orderMode: orderData.orderMode,
        requestedLiters: orderData.requestedLiters,
        requestedAmount: orderData.requestedAmount,
        estimatedLiters: orderData.estimatedLiters ?? estimatedLiters,
        cylinderType: orderData.cylinderType,
        cylinderQuantity: orderData.cylinderQuantity,
        paymentMethod: orderData.paymentMethod || 'efectivo',
        cashChangeFor: orderData.cashChangeFor,
        requiresInvoice: Boolean(orderData.requiresInvoice),
        invoiceData: orderData.invoiceData,
        estimatedTotal: orderData.estimatedTotal || orderData.estimatedFare || 500,
        finalTotal: orderData.estimatedTotal || orderData.estimatedFare || 500,
        status: 'pending',
        assignedUnitNumber: null,
        driverName: null,
        driverPhone: null,
        distanceKm: orderData.distanceKm,
        durationMin: orderData.durationMin,
        createdAt: Date.now(),
        assignedAt: null,
        arrivedAt: null,
        supplyingAt: null,
        completedAt: null,
        cancelledAt: null,
      };

      markLocalMutation(`${newOrder.id}:pending`);

      commitState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders.filter((o) => o.id !== newOrder.id)],
        rides: [newOrder, ...prev.orders.filter((o) => o.id !== newOrder.id)],
      }));

      triggerNotification(
        '🔥 Pedido de Gas Enviado',
        `Tu solicitud (${
          newOrder.serviceType === 'estacionario'
            ? 'Pipa Estacionario'
            : `${newOrder.cylinderQuantity || 1}x Cilindro ${newOrder.cylinderType || '30kg'}`
        }) ya está buscando unidad cercana.`,
        'driver_assigned',
        'customer'
      );

      if (isSupabaseConfigured) {
        try {
          const { error } = await supabase.from('gas_orders').insert({
            id: newOrder.id,
            customer_id: newOrder.customerId,
            customer_name: newOrder.customerName,
            customer_phone: newOrder.customerPhone,
            delivery_address: newOrder.deliveryLocation.address,
            delivery_lat: newOrder.deliveryLocation.lat,
            delivery_lng: newOrder.deliveryLocation.lng,
            street_references: newOrder.streetReferences,
            tank_location: newOrder.tankLocation,
            service_type: newOrder.serviceType,
            order_mode: newOrder.orderMode || null,
            requested_liters: newOrder.requestedLiters ?? null,
            requested_amount: newOrder.requestedAmount ?? null,
            estimated_liters: newOrder.estimatedLiters ?? null,
            cylinder_type: newOrder.cylinderType || null,
            cylinder_quantity: newOrder.cylinderQuantity ?? null,
            payment_method: newOrder.paymentMethod,
            cash_change_for: newOrder.cashChangeFor ?? null,
            requires_invoice: newOrder.requiresInvoice,
            invoice_data: newOrder.invoiceData || null,
            estimated_total: newOrder.estimatedTotal,
            final_total: newOrder.finalTotal ?? null,
            status: newOrder.status,
            created_at: new Date(newOrder.createdAt).toISOString(),
          });
          if (!error) {
            supabaseActiveRef.current = true;
            return newOrder;
          }
        } catch {
          // fallback below
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          const res = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newOrder),
          });
          if (res.ok) {
            const body = await res.json();
            if (body.order) return body.order as GasOrder;
          }
        } catch {
          // local state saved
        }
      }

      return newOrder;
    },
    [commitState, markLocalMutation, triggerNotification]
  );

  // Driver accepts order (with concurrency guard so two drivers cannot take the same order)
  const acceptOrder = useCallback(
    async (orderId: string, unitNumber: number, driverName: string, driverPhone: string) => {
      const existingOrder = stateRef.current.orders.find((o) => o.id === orderId);
      if (existingOrder && existingOrder.status !== 'pending') {
        throw new Error('Este pedido ya fue tomado por otra unidad o cancelado.');
      }

      const nowIso = new Date().toISOString();
      markLocalMutation(`${orderId}:en_route`);

      if (isSupabaseConfigured && supabaseActiveRef.current) {
        const { data: claimedOrder, error } = await supabase
          .from('gas_orders')
          .update({
            status: 'en_route',
            assigned_unit_number: unitNumber,
            driver_name: driverName,
            driver_phone: driverPhone,
            assigned_at: nowIso,
          })
          .eq('id', orderId)
          .eq('status', 'pending')
          .select('*')
          .maybeSingle();

        if (error) {
          throw new Error('No se pudo aceptar el pedido. Intenta de nuevo.');
        }
        if (!claimedOrder) {
          void fetchState();
          throw new Error('Este pedido ya fue tomado por otra unidad o cancelado.');
        }

        await supabase
          .from('gas_units')
          .update({
            status: 'busy',
            active_order_id: orderId,
            updated_at: nowIso,
          })
          .eq('unit_number', unitNumber);
      }

      commitState((prev) => {
        const orders = prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'en_route' as OrderStatus,
                assignedUnitNumber: unitNumber,
                driverName,
                driverPhone,
                assignedAt: Date.now(),
              }
            : o
        );
        const units = prev.units.map((u) =>
          u.unitNumber === unitNumber
            ? { ...u, status: 'busy' as UnitStatus, activeOrderId: orderId, updatedAt: Date.now() }
            : u
        );
        return { ...prev, orders, rides: orders, units };
      });

      triggerNotification(
        '🚛 Servicio Aceptado',
        `Has tomado el pedido #${orderId.slice(-6)}. Dirígete al domicilio del cliente.`,
        'driver_assigned',
        'driver'
      );

      if (!supabaseActiveRef.current) {
        const res = await fetch(`/api/orders/${orderId}/accept`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ unitNumber, driverName, driverPhone }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          void fetchState();
          throw new Error(body.error || 'No se pudo aceptar el pedido.');
        }
      }
    },
    [commitState, fetchState, markLocalMutation, triggerNotification]
  );

  // Driver marks arrived
  const markArrived = useCallback(
    async (orderId: string) => {
      const nowIso = new Date().toISOString();
      markLocalMutation(`${orderId}:arrived`);

      commitState((prev) => {
        const orders = prev.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'arrived' as OrderStatus, arrivedAt: Date.now() } : o
        );
        return { ...prev, orders, rides: orders };
      });

      if (isSupabaseConfigured && supabaseActiveRef.current) {
        try {
          await supabase
            .from('gas_orders')
            .update({ status: 'arrived', arrived_at: nowIso })
            .eq('id', orderId);
          return;
        } catch {
          // ignore
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/orders/${orderId}/arrive`, { method: 'POST' });
        } catch {
          // ignore
        }
      }
    },
    [commitState, markLocalMutation]
  );

  // Driver marks supplying gas
  const markSupplying = useCallback(
    async (orderId: string) => {
      const nowIso = new Date().toISOString();
      markLocalMutation(`${orderId}:supplying`);

      commitState((prev) => {
        const orders = prev.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'supplying' as OrderStatus, supplyingAt: Date.now() } : o
        );
        return { ...prev, orders, rides: orders };
      });

      if (isSupabaseConfigured && supabaseActiveRef.current) {
        try {
          await supabase
            .from('gas_orders')
            .update({ status: 'supplying', supplying_at: nowIso })
            .eq('id', orderId);
          return;
        } catch {
          // ignore
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/orders/${orderId}/supply`, { method: 'POST' });
        } catch {
          // ignore
        }
      }
    },
    [commitState, markLocalMutation]
  );

  // Driver completes order with real liters and final amount (reads assignedUnit synchronously!)
  const completeOrder = useCallback(
    async (orderId: string, suppliedLiters?: number, finalTotal?: number) => {
      const nowIso = new Date().toISOString();
      const existingOrder = stateRef.current.orders.find((o) => o.id === orderId);
      const assignedUnit = existingOrder?.assignedUnitNumber ?? null;

      markLocalMutation(`${orderId}:completed`);

      commitState((prev) => {
        const orders = prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'completed' as OrderStatus,
                suppliedLiters: suppliedLiters ?? o.suppliedLiters,
                finalTotal: finalTotal ?? o.finalTotal,
                completedAt: Date.now(),
              }
            : o
        );

        const units = prev.units.map((u) =>
          assignedUnit !== null && u.unitNumber === assignedUnit
            ? { ...u, status: 'available' as UnitStatus, activeOrderId: null, updatedAt: Date.now() }
            : u
        );

        return { ...prev, orders, rides: orders, units };
      });

      triggerNotification(
        '✅ Servicio Completado',
        `Cobro registrado${finalTotal ? ` por $${finalTotal} MXN` : ''}. Tu unidad está disponible nuevamente.`,
        'trip_completed',
        'driver'
      );

      if (isSupabaseConfigured && supabaseActiveRef.current) {
        try {
          const ops: PromiseLike<unknown>[] = [
            supabase
              .from('gas_orders')
              .update({
                status: 'completed',
                ...(suppliedLiters !== undefined ? { supplied_liters: suppliedLiters } : {}),
                ...(finalTotal !== undefined ? { final_total: finalTotal } : {}),
                completed_at: nowIso,
              })
              .eq('id', orderId),
          ];
          if (assignedUnit !== null) {
            ops.push(
              supabase
                .from('gas_units')
                .update({
                  status: 'available',
                  active_order_id: null,
                  available_since: nowIso,
                  updated_at: nowIso,
                })
                .eq('unit_number', assignedUnit)
            );
          }
          await Promise.all(ops);
          return;
        } catch {
          // ignore
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/orders/${orderId}/complete`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ suppliedLiters, finalTotal }),
          });
        } catch {
          // ignore
        }
      }
    },
    [commitState, markLocalMutation, triggerNotification]
  );

  // Driver or Admin releases an assigned order back to pending so another unit can take it
  const releaseOrder = useCallback(
    async (orderId: string) => {
      const nowIso = new Date().toISOString();
      const existingOrder = stateRef.current.orders.find((o) => o.id === orderId);
      const assignedUnit = existingOrder?.assignedUnitNumber ?? null;

      markLocalMutation(`${orderId}:pending`);

      commitState((prev) => {
        const orders = prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'pending' as OrderStatus,
                assignedUnitNumber: null,
                driverName: null,
                driverPhone: null,
                assignedAt: null,
                arrivedAt: null,
                supplyingAt: null,
              }
            : o
        );
        const units = prev.units.map((u) =>
          assignedUnit !== null && u.unitNumber === assignedUnit
            ? { ...u, status: 'available' as UnitStatus, activeOrderId: null, updatedAt: Date.now() }
            : u
        );
        return { ...prev, orders, rides: orders, units };
      });

      triggerNotification(
        '🔄 Pedido Liberado',
        `El pedido #${orderId.slice(-6)} volvió a la cola para que otra unidad lo atienda.`,
        'general',
        'driver'
      );

      if (isSupabaseConfigured && supabaseActiveRef.current) {
        try {
          const ops: PromiseLike<unknown>[] = [
            supabase
              .from('gas_orders')
              .update({
                status: 'pending',
                assigned_unit_number: null,
                driver_name: null,
                driver_phone: null,
                assigned_at: null,
                arrived_at: null,
                supplying_at: null,
              })
              .eq('id', orderId),
          ];
          if (assignedUnit !== null) {
            ops.push(
              supabase
                .from('gas_units')
                .update({
                  status: 'available',
                  active_order_id: null,
                  available_since: nowIso,
                  updated_at: nowIso,
                })
                .eq('unit_number', assignedUnit)
            );
          }
          await Promise.all(ops);
          return;
        } catch {
          // ignore
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/orders/${orderId}/release`, { method: 'POST' });
        } catch {
          // ignore
        }
      }
    },
    [commitState, markLocalMutation, triggerNotification]
  );

  // Customer, Driver, or Admin cancels order (reads assignedUnit synchronously!)
  const cancelOrder = useCallback(
    async (orderId: string) => {
      const nowIso = new Date().toISOString();
      const existingOrder = stateRef.current.orders.find((o) => o.id === orderId);
      const assignedUnit = existingOrder?.assignedUnitNumber ?? null;

      markLocalMutation(`${orderId}:cancelled`);

      commitState((prev) => {
        const orders = prev.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'cancelled' as OrderStatus, cancelledAt: Date.now() } : o
        );

        const units = prev.units.map((u) =>
          assignedUnit !== null && u.unitNumber === assignedUnit
            ? { ...u, status: 'available' as UnitStatus, activeOrderId: null, updatedAt: Date.now() }
            : u
        );

        return { ...prev, orders, rides: orders, units };
      });

      triggerNotification(
        '❌ Pedido Cancelado',
        `El pedido #${orderId.slice(-6)} ha sido cancelado.`,
        'trip_cancelled',
        'all'
      );

      if (isSupabaseConfigured && supabaseActiveRef.current) {
        try {
          const ops: PromiseLike<unknown>[] = [
            supabase
              .from('gas_orders')
              .update({ status: 'cancelled', cancelled_at: nowIso })
              .eq('id', orderId),
          ];
          if (assignedUnit !== null) {
            ops.push(
              supabase
                .from('gas_units')
                .update({
                  status: 'available',
                  active_order_id: null,
                  available_since: nowIso,
                  updated_at: nowIso,
                })
                .eq('unit_number', assignedUnit)
            );
          }
          await Promise.all(ops);
          return;
        } catch {
          // ignore
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
        } catch {
          // ignore
        }
      }
    },
    [commitState, markLocalMutation, triggerNotification]
  );

  // --- ADMIN SETTINGS & FLEET ---

  const updateGasSettings = useCallback(
    async (newSettings: Partial<GasPricingSettings>) => {
      const updated: GasPricingSettings = {
        ...stateRef.current.settings,
        ...newSettings,
        updatedAt: Date.now(),
      };

      commitState((prev) => ({ ...prev, settings: updated }));
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }

      if (isSupabaseConfigured) {
        try {
          await supabase.from('gas_settings').upsert(
            {
              id: 'default',
              price_per_liter: updated.pricePerLiter,
              min_liter_order: updated.minLiterOrder,
              cylinder_price_10kg: updated.cylinderPrice10kg,
              cylinder_price_20kg: updated.cylinderPrice20kg,
              cylinder_price_30kg: updated.cylinderPrice30kg,
              cylinder_price_45kg: updated.cylinderPrice45kg,
              currency: updated.currency,
              dispatch_whatsapp: updated.dispatchWhatsApp,
              emergency_phone: updated.emergencyPhone,
              company_name: updated.companyName,
              weekly_price_notice: updated.weeklyPriceNotice,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          );
          supabaseActiveRef.current = true;
        } catch {
          // ignore
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updated),
          });
        } catch {
          // ignore
        }
      }

      triggerNotification(
        '🏷️ Precios de Gas Actualizados',
        `Nuevos precios oficiales en vigor: Litro $${updated.pricePerLiter} | Cilindro 30kg $${updated.cylinderPrice30kg}`,
        'general',
        'all'
      );

      return updated;
    },
    [commitState, triggerNotification]
  );

  // Admin adds a new unit to the fleet + creates its driver_accounts credentials in Supabase
  const addFleetUnit = useCallback(
    async (unitData: {
      unitNumber: number;
      type: UnitType;
      driverName: string;
      driverPhone: string;
      plate: string;
      capacityDescription?: string;
      username?: string;
      password?: string;
    }) => {
      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const newUnit: GasUnit = {
        id: `unit-${unitData.unitNumber}`,
        unitNumber: unitData.unitNumber,
        type: unitData.type,
        driverName: unitData.driverName,
        driverPhone: unitData.driverPhone,
        plate: unitData.plate,
        capacityDescription:
          unitData.capacityDescription ||
          (unitData.type === 'pipa'
            ? 'Pipa Estacionario'
            : unitData.type === 'mixto'
            ? 'Unidad Mixta'
            : 'Camioneta Cilindros'),
        status: 'available',
        location: { lat: 27.6784, lng: -105.1714, updatedAt: now },
        activeOrderId: null,
        availableSince: now,
        updatedAt: now,
      };

      commitState((prev) => ({
        ...prev,
        units: [...prev.units.filter((u) => u.unitNumber !== newUnit.unitNumber), newUnit].sort(
          (a, b) => a.unitNumber - b.unitNumber
        ),
      }));

      if (isSupabaseConfigured) {
        try {
          await supabase.from('gas_units').upsert(
            {
              unit_number: newUnit.unitNumber,
              id: newUnit.id,
              type: newUnit.type,
              driver_name: newUnit.driverName,
              driver_phone: newUnit.driverPhone,
              plate: newUnit.plate,
              capacity_description: newUnit.capacityDescription || '',
              status: newUnit.status,
              lat: newUnit.location?.lat ?? null,
              lng: newUnit.location?.lng ?? null,
              available_since: nowIso,
              updated_at: nowIso,
            },
            { onConflict: 'unit_number' }
          );

          const accountUsername = (unitData.username || `gas-${newUnit.unitNumber}`)
            .trim()
            .toLowerCase();
          const accountPassword = (unitData.password || 'Chevropar#1970').trim();

          await supabase.from('driver_accounts').upsert(
            {
              username: accountUsername,
              password: accountPassword,
              unit_number: newUnit.unitNumber,
              type: newUnit.type,
              full_name: newUnit.driverName,
              phone: newUnit.driverPhone,
              plate: newUnit.plate,
              role: 'driver',
              updated_at: nowIso,
            },
            { onConflict: 'username' }
          );

          supabaseActiveRef.current = true;
          return newUnit;
        } catch {
          // fallback below
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch('/api/units', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(unitData),
          });
        } catch {
          // ignore
        }
      }

      return newUnit;
    },
    [commitState]
  );

  // Admin edits a fleet unit + syncs driver_accounts metadata (and optional new password)
  const editFleetUnit = useCallback(
    async (unitNumber: number, data: Partial<GasUnit> & { newPassword?: string }) => {
      const nowIso = new Date().toISOString();
      const { newPassword, ...unitPatch } = data;

      commitState((prev) => {
        const units = prev.units.map((u) =>
          u.unitNumber === unitNumber ? { ...u, ...unitPatch, updatedAt: Date.now() } : u
        );
        return { ...prev, units };
      });

      if (isSupabaseConfigured) {
        try {
          const patch: Record<string, unknown> = { updated_at: nowIso };
          if (unitPatch.driverName !== undefined) patch.driver_name = unitPatch.driverName;
          if (unitPatch.driverPhone !== undefined) patch.driver_phone = unitPatch.driverPhone;
          if (unitPatch.plate !== undefined) patch.plate = unitPatch.plate;
          if (unitPatch.type !== undefined) patch.type = unitPatch.type;
          if (unitPatch.capacityDescription !== undefined) {
            patch.capacity_description = unitPatch.capacityDescription;
          }
          if (unitPatch.status !== undefined) patch.status = unitPatch.status;

          const accountPatch: Record<string, unknown> = { updated_at: nowIso };
          if (unitPatch.driverName !== undefined) accountPatch.full_name = unitPatch.driverName;
          if (unitPatch.driverPhone !== undefined) accountPatch.phone = unitPatch.driverPhone;
          if (unitPatch.plate !== undefined) accountPatch.plate = unitPatch.plate;
          if (unitPatch.type !== undefined) accountPatch.type = unitPatch.type;
          if (newPassword && newPassword.trim()) accountPatch.password = newPassword.trim();

          await Promise.all([
            supabase.from('gas_units').update(patch).eq('unit_number', unitNumber),
            supabase
              .from('driver_accounts')
              .update(accountPatch)
              .eq('unit_number', unitNumber)
              .eq('role', 'driver'),
          ]);
          return;
        } catch {
          // fallback below
        }
      }

      if (!supabaseActiveRef.current) {
        try {
          await fetch(`/api/units/${unitNumber}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(unitPatch),
          });
        } catch {
          // ignore
        }
      }
    },
    [commitState]
  );

  // Admin deletes a fleet unit (prevents deleting units with an active order)
  const deleteFleetUnit = useCallback(
    async (unitNumber: number) => {
      const targetUnit = stateRef.current.units.find((u) => u.unitNumber === unitNumber);
      if (targetUnit?.activeOrderId) {
        throw new Error('No puedes eliminar una unidad con un pedido activo en curso.');
      }

      commitState((prev) => ({
        ...prev,
        units: prev.units.filter((u) => u.unitNumber !== unitNumber),
      }));

      if (isSupabaseConfigured) {
        try {
          await supabase.from('gas_units').delete().eq('unit_number', unitNumber);
          return;
        } catch {
          // fallback below
        }
      }

      if (!supabaseActiveRef.current) {
        const res = await fetch(`/api/units/${unitNumber}`, { method: 'DELETE' });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'No se pudo eliminar la unidad.');
        }
      }
    },
    [commitState]
  );

  return {
    state,
    isConnected,
    notifications,
    unreadCount,
    toastNotification,
    dismissToast,
    markAllAsRead,
    clearNotifications,
    refresh: fetchState,
    registerDriverSession,
    updateDriverProfile,
    setUnitStatus,
    sendDriverLocation,

    // Gas Orders
    createOrder,
    acceptOrder,
    markArrived,
    markSupplying,
    completeOrder,
    releaseOrder,
    cancelOrder,

    // Fleet & Price Administration
    updateGasSettings,
    addFleetUnit,
    editFleetUnit,
    deleteFleetUnit,

    // Compatibility aliases
    createRide: createOrder,
    acceptRide: acceptOrder,
    updateRideStatus: async (
      orderId: string,
      unitNumberOrStatus: number | OrderStatus,
      statusMaybe?: OrderStatus
    ) => {
      const status: OrderStatus =
        typeof unitNumberOrStatus === 'string'
          ? unitNumberOrStatus
          : statusMaybe || 'completed';
      if (status === 'arrived') await markArrived(orderId);
      else if (status === 'supplying') await markSupplying(orderId);
      else if (status === 'completed') await completeOrder(orderId);
      else if (status === 'cancelled') await cancelOrder(orderId);
    },
    cancelRide: cancelOrder,
    rejectRide: async () => {},
    updateAppSettings: updateGasSettings,
    confirmRidePayment: completeOrder,
    pushNotification: triggerNotification,
  };
}
