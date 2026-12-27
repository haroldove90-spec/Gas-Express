import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  DispatchState,
  GasOrder,
  GasPricingSettings,
  GasUnit,
  OrderStatus,
  ServiceType,
  TankLocation,
  UnitStatus,
  UnitType,
} from './src/types';
import { DEFAULT_GAS_SETTINGS, DEFAULT_UNITS } from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'gas-dispatch-state.json');

function createInitialState(): DispatchState {
  return {
    units: JSON.parse(JSON.stringify(DEFAULT_UNITS)) as GasUnit[],
    orders: [],
    rides: [],
    settings: { ...DEFAULT_GAS_SETTINGS },
  };
}

function loadState(): DispatchState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DispatchState>;
      if (Array.isArray(parsed.units) && (Array.isArray(parsed.orders) || Array.isArray(parsed.rides))) {
        const orders = parsed.orders || parsed.rides || [];
        return {
          units: parsed.units,
          orders: orders as GasOrder[],
          rides: orders as GasOrder[],
          settings: { ...DEFAULT_GAS_SETTINGS, ...(parsed.settings || {}) },
        };
      }
    }
  } catch (err) {
    console.warn('Could not load saved state, initializing fresh state:', err);
  }
  return createInitialState();
}

let state: DispatchState = loadState();
let persistTimer: NodeJS.Timeout | null = null;

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist dispatch state:', err);
    }
  }, 400);
}

function isValidCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'geolocation=*');
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
  });

  function broadcastState() {
    // Keep rides alias synced
    state.rides = state.orders;
    const payload = JSON.stringify({
      type: 'sync',
      state,
    });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  wss.on('connection', (socket) => {
    state.rides = state.orders;
    socket.send(
      JSON.stringify({
        type: 'init',
        state,
      })
    );

    socket.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString()) as {
          type?: string;
          unitNumber?: number;
          location?: { lat: number; lng: number; heading?: number; accuracy?: number };
          status?: UnitStatus;
        };

        if (msg.type === 'location_update' && typeof msg.unitNumber === 'number' && msg.location) {
          const unit = state.units.find((u) => u.unitNumber === msg.unitNumber);
          if (unit && isValidCoord(msg.location.lat, msg.location.lng)) {
            unit.location = {
              lat: msg.location.lat,
              lng: msg.location.lng,
              heading: msg.location.heading ?? null,
              accuracy: msg.location.accuracy ?? null,
              updatedAt: Date.now(),
            };
            unit.updatedAt = Date.now();
            schedulePersist();
            broadcastState();
          }
        }
      } catch {
        // ignore malformed websocket frames
      }
    });
  });

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      unitsCount: state.units.length,
      ordersCount: state.orders.length,
      timestamp: Date.now(),
    });
  });

  // Current State
  app.get('/api/state', (_req, res) => {
    state.rides = state.orders;
    res.json(state);
  });

  // --- GAS PRICING & SETTINGS ---
  app.get('/api/settings', (_req, res) => {
    res.json(state.settings);
  });

  app.put('/api/settings', (req, res) => {
    const b = req.body ?? {};
    const pricePerLiter = Number(b.pricePerLiter) || state.settings.pricePerLiter;
    const minLiterOrder = Number(b.minLiterOrder) || state.settings.minLiterOrder;
    const cylinderPrice10kg = Number(b.cylinderPrice10kg) || state.settings.cylinderPrice10kg;
    const cylinderPrice20kg = Number(b.cylinderPrice20kg) || state.settings.cylinderPrice20kg;
    const cylinderPrice30kg = Number(b.cylinderPrice30kg) || state.settings.cylinderPrice30kg;
    const cylinderPrice45kg = Number(b.cylinderPrice45kg) || state.settings.cylinderPrice45kg;

    const dispatchWhatsApp = sanitizeText(b.dispatchWhatsApp, 30) || state.settings.dispatchWhatsApp;
    const companyName = sanitizeText(b.companyName, 80) || state.settings.companyName;
    const weeklyPriceNotice = sanitizeText(b.weeklyPriceNotice, 250) || state.settings.weeklyPriceNotice;
    const emergencyPhone = sanitizeText(b.emergencyPhone, 20) || state.settings.emergencyPhone;

    state.settings = {
      ...state.settings,
      pricePerLiter: Math.max(0.1, Math.round(pricePerLiter * 100) / 100),
      minLiterOrder: Math.max(1, Math.round(minLiterOrder)),
      cylinderPrice10kg: Math.max(1, Math.round(cylinderPrice10kg)),
      cylinderPrice20kg: Math.max(1, Math.round(cylinderPrice20kg)),
      cylinderPrice30kg: Math.max(1, Math.round(cylinderPrice30kg)),
      cylinderPrice45kg: Math.max(1, Math.round(cylinderPrice45kg)),
      dispatchWhatsApp,
      companyName,
      weeklyPriceNotice,
      emergencyPhone,
      updatedAt: Date.now(),
    };

    schedulePersist();
    broadcastState();
    res.json({ success: true, settings: state.settings });
  });

  // --- FLEET MANAGEMENT (ADMIN) ---
  app.get('/api/units', (_req, res) => {
    res.json(state.units);
  });

  // Admin creates a new delivery unit (Pipa o Camioneta)
  app.post('/api/units', (req, res) => {
    const { unitNumber, type, driverName, driverPhone, plate, capacityDescription } = req.body ?? {};
    const num = Number(unitNumber);
    if (!Number.isInteger(num) || num <= 0) {
      res.status(400).json({ error: 'El número de unidad debe ser un entero positivo.' });
      return;
    }

    if (state.units.some((u) => u.unitNumber === num)) {
      res.status(409).json({ error: `La unidad número ${num} ya existe.` });
      return;
    }

    const cleanDriver = sanitizeText(driverName, 80);
    const cleanPhone = sanitizeText(driverPhone, 25) || state.settings.dispatchWhatsApp;
    const cleanPlate = sanitizeText(plate, 20) || `GAS-${num}`;
    const cleanCapacity = sanitizeText(capacityDescription, 100);
    const cleanType: UnitType = type === 'pipa' || type === 'camioneta_cilindros' ? type : 'mixto';

    const newUnit: GasUnit = {
      id: `unit_${Date.now()}_${num}`,
      unitNumber: num,
      type: cleanType,
      driverName: cleanDriver,
      driverPhone: cleanPhone,
      plate: cleanPlate,
      capacityDescription: cleanCapacity || (cleanType === 'pipa' ? 'Pipa Estacionario' : 'Camioneta Cilindros'),
      status: 'available',
      location: { lat: 27.6784, lng: -105.1714, updatedAt: Date.now() },
      activeOrderId: null,
      availableSince: Date.now(),
      updatedAt: Date.now(),
    };

    state.units = [...state.units, newUnit].sort((a, b) => a.unitNumber - b.unitNumber);
    schedulePersist();
    broadcastState();
    res.status(201).json({ unit: newUnit, units: state.units });
  });

  // Admin edits a delivery unit
  app.patch('/api/units/:unitNumber', (req, res) => {
    const unitNumber = Number(req.params.unitNumber);
    const unit = state.units.find((u) => u.unitNumber === unitNumber);
    if (!unit) {
      res.status(404).json({ error: 'Unidad no encontrada.' });
      return;
    }

    const b = req.body ?? {};
    if (b.driverName !== undefined) unit.driverName = sanitizeText(b.driverName, 80);
    if (b.driverPhone !== undefined) unit.driverPhone = sanitizeText(b.driverPhone, 25);
    if (b.plate !== undefined) unit.plate = sanitizeText(b.plate, 20);
    if (b.type !== undefined) unit.type = b.type;
    if (b.capacityDescription !== undefined) unit.capacityDescription = sanitizeText(b.capacityDescription, 100);
    if (b.status !== undefined && ['available', 'busy', 'offline'].includes(b.status)) {
      unit.status = b.status;
    }
    unit.updatedAt = Date.now();

    schedulePersist();
    broadcastState();
    res.json({ unit, units: state.units });
  });

  // Admin deletes a delivery unit
  app.delete('/api/units/:unitNumber', (req, res) => {
    const unitNumber = Number(req.params.unitNumber);
    const unit = state.units.find((u) => u.unitNumber === unitNumber);
    if (!unit) {
      res.status(404).json({ error: 'Unidad no encontrada.' });
      return;
    }

    if (unit.activeOrderId) {
      res.status(409).json({ error: 'No puedes eliminar una unidad con un pedido activo en curso.' });
      return;
    }

    state.units = state.units.filter((u) => u.unitNumber !== unitNumber);
    schedulePersist();
    broadcastState();
    res.json({ success: true, units: state.units });
  });

  // Driver registers session / login
  app.post('/api/units/:unitNumber/session', (req, res) => {
    const unitNumber = Number(req.params.unitNumber);
    const driverName = sanitizeText(req.body?.driverName, 80);
    const driverPhone = sanitizeText(req.body?.driverPhone, 25) || state.settings.dispatchWhatsApp;
    const requestedStatus = req.body?.status as UnitStatus | undefined;

    let unit = state.units.find((u) => u.unitNumber === unitNumber);
    if (!unit) {
      // Auto-create unit if not found
      unit = {
        id: `unit_${Date.now()}_${unitNumber}`,
        unitNumber,
        type: req.body?.type || 'pipa',
        driverName: driverName || `Chofer Unidad ${unitNumber}`,
        driverPhone,
        plate: sanitizeText(req.body?.plate, 20) || `GAS-${unitNumber}`,
        capacityDescription: 'Unidad de servicio',
        status: 'available',
        location: null,
        activeOrderId: null,
        availableSince: Date.now(),
        updatedAt: Date.now(),
      };
      state.units.push(unit);
      state.units.sort((a, b) => a.unitNumber - b.unitNumber);
    } else {
      if (driverName) unit.driverName = driverName;
      if (driverPhone) unit.driverPhone = driverPhone;
      if (req.body?.plate) unit.plate = sanitizeText(req.body.plate, 20);
      if (requestedStatus === 'available' || requestedStatus === 'busy' || requestedStatus === 'offline') {
        unit.status = unit.activeOrderId ? 'busy' : requestedStatus;
      } else if (unit.status === 'offline') {
        unit.status = unit.activeOrderId ? 'busy' : 'available';
      }
      unit.updatedAt = Date.now();
    }

    schedulePersist();
    broadcastState();
    res.json({ unit, state });
  });

  // Update driver status
  app.patch('/api/units/:unitNumber/status', (req, res) => {
    const unitNumber = Number(req.params.unitNumber);
    const nextStatus = req.body?.status;
    if (!['available', 'busy', 'offline'].includes(nextStatus)) {
      res.status(400).json({ error: 'Estado de unidad inválido.' });
      return;
    }

    const unit = state.units.find((u) => u.unitNumber === unitNumber);
    if (!unit) {
      res.status(404).json({ error: 'Unidad no encontrada.' });
      return;
    }

    if (unit.activeOrderId && nextStatus === 'available') {
      res.status(409).json({ error: 'Finaliza el servicio activo antes de cambiar a Disponible.' });
      return;
    }

    unit.status = nextStatus;
    unit.updatedAt = Date.now();
    schedulePersist();
    broadcastState();
    res.json({ unit });
  });

  // Update driver GPS location
  app.patch('/api/units/:unitNumber/location', (req, res) => {
    const unitNumber = Number(req.params.unitNumber);
    const { lat, lng, heading, accuracy } = req.body ?? {};

    if (!isValidCoord(lat, lng)) {
      res.status(400).json({ error: 'Coordenadas GPS inválidas.' });
      return;
    }

    const unit = state.units.find((u) => u.unitNumber === unitNumber);
    if (!unit) {
      res.status(404).json({ error: 'Unidad no encontrada.' });
      return;
    }

    unit.location = {
      lat,
      lng,
      heading: typeof heading === 'number' && Number.isFinite(heading) ? heading : null,
      accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : null,
      updatedAt: Date.now(),
    };
    unit.updatedAt = Date.now();

    schedulePersist();
    broadcastState();
    res.json({ ok: true, location: unit.location });
  });

  // --- GAS ORDERS / DELIVERIES ---

  // Helper to calculate estimated price
  function calculateOrderTotal(
    serviceType: ServiceType,
    orderMode?: string,
    requestedLiters?: number,
    requestedAmount?: number,
    cylinderType?: string,
    cylinderQuantity?: number
  ): number {
    const s = state.settings;
    if (serviceType === 'estacionario') {
      if (orderMode === 'amount' && typeof requestedAmount === 'number' && requestedAmount > 0) {
        return Math.round(requestedAmount);
      }
      if (orderMode === 'liters' && typeof requestedLiters === 'number' && requestedLiters > 0) {
        return Math.round(requestedLiters * s.pricePerLiter);
      }
      return Math.round(50 * s.pricePerLiter); // default 50L
    } else {
      const qty = Math.max(1, cylinderQuantity || 1);
      let unitPrice = s.cylinderPrice30kg;
      if (cylinderType === '10kg') unitPrice = s.cylinderPrice10kg;
      else if (cylinderType === '20kg') unitPrice = s.cylinderPrice20kg;
      else if (cylinderType === '45kg') unitPrice = s.cylinderPrice45kg;
      return Math.round(unitPrice * qty);
    }
  }

  // Customer creates a new gas order
  const handleCreateOrder = (req: express.Request, res: express.Response) => {
    const b = req.body ?? {};
    const customerId = sanitizeText(b.customerId || b.passengerId, 64);
    const customerName = sanitizeText(b.customerName || b.passengerName, 80);
    const customerPhone = sanitizeText(b.customerPhone || b.passengerPhone, 25);

    const deliveryAddress = sanitizeText(
      b.deliveryLocation?.address || b.destination?.address || b.origin?.address,
      250
    );
    const deliveryLat = b.deliveryLocation?.lat ?? b.destination?.lat ?? b.origin?.lat;
    const deliveryLng = b.deliveryLocation?.lng ?? b.destination?.lng ?? b.origin?.lng;

    if (!customerId || !customerName || !customerPhone) {
      res.status(400).json({ error: 'Nombre y teléfono de contacto son requeridos.' });
      return;
    }

    if (!deliveryAddress || !isValidCoord(deliveryLat, deliveryLng)) {
      res.status(400).json({ error: 'Dirección de entrega válida es requerida.' });
      return;
    }

    // Check active order
    const existingActive = state.orders.find(
      (o) =>
        o.customerId === customerId &&
        ['pending', 'assigned', 'en_route', 'arrived', 'supplying'].includes(o.status)
    );
    if (existingActive) {
      res.status(409).json({ error: 'Ya tienes un pedido activo en curso.', order: existingActive, ride: existingActive });
      return;
    }

    const serviceType: ServiceType = b.serviceType === 'cilindro' ? 'cilindro' : 'estacionario';
    const estimatedTotal =
      Number(b.estimatedTotal || b.estimatedFare) ||
      calculateOrderTotal(
        serviceType,
        b.orderMode,
        b.requestedLiters,
        b.requestedAmount,
        b.cylinderType,
        b.cylinderQuantity
      );

    const suppliedId = sanitizeText(b.id, 64);
    const order: GasOrder = {
      id: suppliedId || `gas_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      customerId,
      customerName,
      customerPhone,
      deliveryLocation: {
        address: deliveryAddress,
        lat: deliveryLat,
        lng: deliveryLng,
      },
      streetReferences: sanitizeText(b.streetReferences, 200),
      tankLocation: (b.tankLocation as TankLocation) || 'azotea_1',
      serviceType,
      orderMode: b.orderMode || (serviceType === 'estacionario' ? 'liters' : undefined),
      requestedLiters: typeof b.requestedLiters === 'number' ? b.requestedLiters : undefined,
      requestedAmount: typeof b.requestedAmount === 'number' ? b.requestedAmount : undefined,
      estimatedLiters:
        serviceType === 'estacionario'
          ? b.orderMode === 'amount' && b.requestedAmount
            ? Math.round(b.requestedAmount / state.settings.pricePerLiter)
            : b.requestedLiters || 50
          : undefined,
      cylinderType: serviceType === 'cilindro' ? b.cylinderType || '30kg' : undefined,
      cylinderQuantity: serviceType === 'cilindro' ? Math.max(1, b.cylinderQuantity || 1) : undefined,
      paymentMethod: b.paymentMethod || 'efectivo',
      cashChangeFor: typeof b.cashChangeFor === 'number' ? b.cashChangeFor : undefined,
      requiresInvoice: Boolean(b.requiresInvoice),
      invoiceData: b.requiresInvoice && b.invoiceData ? {
        rfc: sanitizeText(b.invoiceData.rfc, 15),
        razonSocial: sanitizeText(b.invoiceData.razonSocial, 100),
        email: sanitizeText(b.invoiceData.email, 80),
      } : undefined,
      estimatedTotal,
      finalTotal: estimatedTotal,
      suppliedLiters: undefined,
      status: 'pending',
      assignedUnitNumber: null,
      driverName: null,
      driverPhone: null,
      distanceKm: typeof b.distanceKm === 'number' ? b.distanceKm : undefined,
      durationMin: typeof b.durationMin === 'number' ? b.durationMin : undefined,
      createdAt: Date.now(),
      assignedAt: null,
      arrivedAt: null,
      supplyingAt: null,
      completedAt: null,
      cancelledAt: null,
    };

    state.orders = [order, ...state.orders.filter((o) => o.id !== order.id)].slice(0, 150);
    state.rides = state.orders;
    schedulePersist();
    broadcastState();
    res.status(201).json({ order, ride: order });
  };

  app.post('/api/orders', handleCreateOrder);
  app.post('/api/rides', handleCreateOrder); // backward-compatible alias

  // Driver or Admin releases an order back to pending queue
  app.post('/api/orders/:orderId/release', (req, res) => {
    const orderId = req.params.orderId;
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }
    const prevUnit = order.assignedUnitNumber;
    order.status = 'pending';
    order.assignedUnitNumber = null;
    order.driverName = null;
    order.driverPhone = null;
    order.assignedAt = null;
    order.arrivedAt = null;
    order.supplyingAt = null;

    if (prevUnit) {
      const unit = state.units.find((u) => u.unitNumber === prevUnit);
      if (unit && unit.activeOrderId === order.id) {
        unit.activeOrderId = null;
        unit.status = 'available';
        unit.updatedAt = Date.now();
      }
    }

    state.rides = state.orders;
    schedulePersist();
    broadcastState();
    res.json({ order, ride: order });
  });

  // Driver accepts order
  const handleAcceptOrder = (req: express.Request, res: express.Response) => {
    const orderId = req.params.orderId || req.params.rideId;
    const unitNumber = Number(req.body?.unitNumber);
    const driverName = sanitizeText(req.body?.driverName, 80);
    const driverPhone = sanitizeText(req.body?.driverPhone, 25) || state.settings.dispatchWhatsApp;

    const order = state.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    if (order.status !== 'pending') {
      res.status(409).json({ error: 'Este pedido ya fue tomado por otra unidad o cancelado.' });
      return;
    }

    const unit = state.units.find((u) => u.unitNumber === unitNumber);
    if (!unit) {
      res.status(404).json({ error: 'Unidad no encontrada.' });
      return;
    }

    if (unit.activeOrderId && unit.activeOrderId !== order.id) {
      res.status(409).json({ error: 'Tu unidad ya tiene un servicio activo en curso.' });
      return;
    }

    order.status = 'en_route';
    order.assignedUnitNumber = unitNumber;
    order.driverName = driverName || unit.driverName;
    order.driverPhone = driverPhone || unit.driverPhone;
    order.assignedAt = Date.now();

    unit.driverName = order.driverName;
    unit.driverPhone = order.driverPhone;
    unit.status = 'busy';
    unit.activeOrderId = order.id;
    unit.updatedAt = Date.now();

    state.rides = state.orders;
    schedulePersist();
    broadcastState();
    res.json({ order, ride: order, unit });
  };

  app.post('/api/orders/:orderId/accept', handleAcceptOrder);
  app.post('/api/rides/:rideId/accept', handleAcceptOrder);

  // Driver marks arrived at delivery address
  const handleArrivedOrder = (req: express.Request, res: express.Response) => {
    const orderId = req.params.orderId || req.params.rideId;
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    order.status = 'arrived';
    order.arrivedAt = Date.now();

    state.rides = state.orders;
    schedulePersist();
    broadcastState();
    res.json({ order, ride: order });
  };

  app.post('/api/orders/:orderId/arrive', handleArrivedOrder);
  app.post('/api/rides/:rideId/arrive', handleArrivedOrder);

  // Driver begins supplying gas (laying hose / checking tank)
  const handleSupplyOrder = (req: express.Request, res: express.Response) => {
    const orderId = req.params.orderId || req.params.rideId;
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    order.status = 'supplying';
    order.supplyingAt = Date.now();

    state.rides = state.orders;
    schedulePersist();
    broadcastState();
    res.json({ order, ride: order });
  };

  app.post('/api/orders/:orderId/supply', handleSupplyOrder);
  app.post('/api/rides/:rideId/start', handleSupplyOrder);

  // Driver completes order with actual supplied liters and final payment
  const handleCompleteOrder = (req: express.Request, res: express.Response) => {
    const orderId = req.params.orderId || req.params.rideId;
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    const suppliedLiters = Number(req.body?.suppliedLiters);
    const finalTotal = Number(req.body?.finalTotal);

    if (suppliedLiters > 0) {
      order.suppliedLiters = suppliedLiters;
    }
    if (finalTotal > 0) {
      order.finalTotal = finalTotal;
    } else if (suppliedLiters > 0 && order.serviceType === 'estacionario') {
      order.finalTotal = Math.round(suppliedLiters * state.settings.pricePerLiter);
    }

    order.status = 'completed';
    order.completedAt = Date.now();

    if (order.assignedUnitNumber) {
      const unit = state.units.find((u) => u.unitNumber === order.assignedUnitNumber);
      if (unit && unit.activeOrderId === order.id) {
        unit.activeOrderId = null;
        unit.status = 'available';
        unit.updatedAt = Date.now();
      }
    }

    state.rides = state.orders;
    schedulePersist();
    broadcastState();
    res.json({ order, ride: order });
  };

  app.post('/api/orders/:orderId/complete', handleCompleteOrder);
  app.post('/api/rides/:rideId/complete', handleCompleteOrder);

  // Customer or Driver cancels order
  const handleCancelOrder = (req: express.Request, res: express.Response) => {
    const orderId = req.params.orderId || req.params.rideId;
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    if (['completed', 'cancelled'].includes(order.status)) {
      res.status(409).json({ error: 'El pedido ya fue finalizado o cancelado previamente.' });
      return;
    }

    const prevUnit = order.assignedUnitNumber;
    order.status = 'cancelled';
    order.cancelledAt = Date.now();

    if (prevUnit) {
      const unit = state.units.find((u) => u.unitNumber === prevUnit);
      if (unit && unit.activeOrderId === order.id) {
        unit.activeOrderId = null;
        unit.status = 'available';
        unit.updatedAt = Date.now();
      }
    }

    state.rides = state.orders;
    schedulePersist();
    broadcastState();
    res.json({ order, ride: order });
  };

  app.post('/api/orders/:orderId/cancel', handleCancelOrder);
  app.post('/api/rides/:rideId/cancel', handleCancelOrder);

  // Server-side Reverse Geocoding proxy
  app.get('/api/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (!isValidCoord(lat, lng)) {
      res.status(400).json({ error: 'Coordenadas inválidas.' });
      return;
    }

    const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      res.json({
        address: `Domicilio de entrega (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      });
      return;
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng', `${lat},${lng}`);
      url.searchParams.set('language', 'es');
      url.searchParams.set('key', apiKey);

      const response = await fetch(url.toString());
      if (response.status === 429) {
        res.status(429).json({
          error: 'OVER_QUERY_LIMIT',
          address: `Domicilio de entrega (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        });
        return;
      }

      const data = (await response.json()) as {
        status?: string;
        results?: { formatted_address?: string }[];
      };

      if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
        res.status(429).json({
          error: 'OVER_QUERY_LIMIT',
          address: `Domicilio de entrega (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
        });
        return;
      }

      const formatted = data.results?.[0]?.formatted_address;
      res.json({
        address: formatted || `Domicilio de entrega (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      });
    } catch {
      res.json({
        address: `Domicilio de entrega (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      });
    }
  });

  // IP fallback
  app.get('/api/ip-location', (_req, res) => {
    res.json({
      lat: 27.6784,
      lng: -105.1714,
      accuracy: 3000,
    });
  });

  // Vite development middleware or production static
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Gas Express Dispatch server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
