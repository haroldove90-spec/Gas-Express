export type UserRole = 'customer' | 'driver' | 'admin' | 'passenger';

export type ServiceType = 'estacionario' | 'cilindro';

export type CylinderCapacity = '10kg' | '20kg' | '30kg' | '45kg';

export type EstacionarioOrderMode = 'liters' | 'amount' | 'full_tank';

export type TankLocation =
  | 'planta_baja'
  | 'azotea_1'
  | 'azotea_2'
  | 'azotea_3_mas'
  | 'patio';

export type PaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia';

export type UnitType = 'pipa' | 'camioneta_cilindros' | 'mixto';

export type UnitStatus = 'offline' | 'available' | 'busy';

export type OrderStatus =
  | 'pending'
  | 'assigned'
  | 'en_route'
  | 'arrived'
  | 'supplying'
  | 'completed'
  | 'cancelled';

// Backwards compatibility alias
export type RideStatus = OrderStatus | 'searching' | 'in_progress';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface PlaceLocation extends GeoPoint {
  address: string;
}

export interface DriverLocation extends GeoPoint {
  heading?: number | null;
  accuracy?: number | null;
  updatedAt: number;
}

export interface GasUnit {
  id: string;
  unitNumber: number;
  type: UnitType;
  driverName: string;
  driverPhone: string;
  plate: string;
  capacityDescription?: string;
  status: UnitStatus;
  location: DriverLocation | null;
  activeOrderId: string | null;
  availableSince: number | null;
  updatedAt: number;
}

// Backwards compatibility alias
export type TaxiUnit = GasUnit & {
  activeRideId?: string | null;
};

export interface InvoiceData {
  rfc: string;
  razonSocial: string;
  email: string;
}

export interface GasOrder {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deliveryLocation: PlaceLocation;
  streetReferences: string;
  tankLocation: TankLocation;

  serviceType: ServiceType;

  // Estacionario / Pipa
  orderMode?: EstacionarioOrderMode;
  requestedLiters?: number;
  requestedAmount?: number;
  estimatedLiters?: number;

  // Cilindros
  cylinderType?: CylinderCapacity;
  cylinderQuantity?: number;

  paymentMethod: PaymentMethod;
  cashChangeFor?: number;
  requiresInvoice: boolean;
  invoiceData?: InvoiceData;

  estimatedTotal: number;
  finalTotal?: number;
  suppliedLiters?: number;

  status: OrderStatus;
  assignedUnitNumber: number | null;
  driverName: string | null;
  driverPhone: string | null;

  distanceKm?: number;
  durationMin?: number;

  createdAt: number;
  assignedAt: number | null;
  arrivedAt: number | null;
  supplyingAt: number | null;
  completedAt: number | null;
  cancelledAt: number | null;
}

// Backwards compatibility alias
export type Ride = GasOrder & {
  passengerId?: string;
  passengerName?: string;
  passengerPhone?: string;
  origin?: PlaceLocation;
  destination?: PlaceLocation;
  estimatedFare?: number;
  rejectedByUnits?: number[];
  startedAt?: number | null;
};

export interface GasPricingSettings {
  // Precio oficial por litro (estacionario)
  pricePerLiter: number;
  minLiterOrder: number;

  // Precios oficiales por cilindro
  cylinderPrice10kg: number;
  cylinderPrice20kg: number;
  cylinderPrice30kg: number;
  cylinderPrice45kg: number;

  currency: string;
  dispatchWhatsApp: string;
  emergencyPhone: string;
  companyName: string;
  weeklyPriceNotice: string;
  updatedAt: number;
}

// Backwards compatibility alias
export type AppFareSettings = GasPricingSettings & {
  baseFare?: number;
  perKm?: number;
  perMin?: number;
  minFare?: number;
  nightFareEnabled?: boolean;
  nightStartHour?: number;
  nightEndHour?: number;
  nightMultiplier?: number;
  peakMultiplier?: number;
};

export interface DispatchState {
  units: GasUnit[];
  orders: GasOrder[];
  // Backwards compatibility alias
  rides: GasOrder[];
  settings: GasPricingSettings;
}

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  defaultAddress?: string;
  defaultLocation?: GeoPoint;
  defaultReferences?: string;
}

// Backwards compatibility alias
export type PassengerProfile = CustomerProfile;

export interface DriverProfile {
  unitNumber: number;
  type: UnitType;
  username: string;
  name: string;
  phone: string;
  plate?: string;
  role?: 'driver' | 'admin';
}

export const DEFAULT_GAS_SETTINGS: GasPricingSettings = {
  pricePerLiter: 10.85,
  minLiterOrder: 20,
  cylinderPrice10kg: 215,
  cylinderPrice20kg: 430,
  cylinderPrice30kg: 645,
  cylinderPrice45kg: 965,
  currency: 'MXN',
  dispatchWhatsApp: '5216567926915',
  emergencyPhone: '911',
  companyName: 'Gas a Domicilio Express',
  weeklyPriceNotice: 'Precios oficiales regulados vigentes para esta semana',
  updatedAt: Date.now(),
};

export const DEFAULT_FARE_SETTINGS = DEFAULT_GAS_SETTINGS;

export const DEFAULT_UNITS: GasUnit[] = [
  {
    id: 'unit-1',
    unitNumber: 1,
    type: 'pipa',
    driverName: 'Carlos Mendoza',
    driverPhone: '5216567926915',
    plate: 'CH-4821-B',
    capacityDescription: 'Pipa 3,500 L (Estacionario)',
    status: 'available',
    location: { lat: 27.6784, lng: -105.1714, updatedAt: Date.now() },
    activeOrderId: null,
    availableSince: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'unit-2',
    unitNumber: 2,
    type: 'camioneta_cilindros',
    driverName: 'Javier Ramírez',
    driverPhone: '5216567926915',
    plate: 'CH-9134-C',
    capacityDescription: 'Camioneta 35 Cilindros',
    status: 'available',
    location: { lat: 27.6741, lng: -105.1685, updatedAt: Date.now() },
    activeOrderId: null,
    availableSince: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'unit-3',
    unitNumber: 3,
    type: 'pipa',
    driverName: 'Roberto Soto',
    driverPhone: '5216567926915',
    plate: 'CH-5512-A',
    capacityDescription: 'Pipa 4,000 L (Estacionario)',
    status: 'available',
    location: { lat: 27.682, lng: -105.178, updatedAt: Date.now() },
    activeOrderId: null,
    availableSince: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'unit-4',
    unitNumber: 4,
    type: 'camioneta_cilindros',
    driverName: 'Manuel Fuentes',
    driverPhone: '5216567926915',
    plate: 'CH-3042-D',
    capacityDescription: 'Camioneta 40 Cilindros',
    status: 'available',
    location: { lat: 27.6705, lng: -105.1755, updatedAt: Date.now() },
    activeOrderId: null,
    availableSince: Date.now(),
    updatedAt: Date.now(),
  },
];

export const TANK_LOCATION_LABELS: Record<TankLocation, string> = {
  planta_baja: 'Planta baja / A nivel de calle',
  azotea_1: 'Azotea 1er Nivel (1er piso)',
  azotea_2: 'Azotea 2do Nivel (2do piso)',
  azotea_3_mas: 'Azotea 3er Nivel o superior',
  patio: 'Patio trasero / Pasillo de servicio',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Buscando unidad cercana...',
  assigned: 'Unidad de gas asignada',
  en_route: 'Camioneta / Pipa en camino',
  arrived: '¡La unidad está en tu domicilio!',
  supplying: 'Suministrando gas...',
  completed: 'Servicio completado y pagado',
  cancelled: 'Pedido cancelado',
};

export const RIDE_STATUS_LABELS: Record<string, string> = {
  ...ORDER_STATUS_LABELS,
  searching: 'Buscando unidad cercana...',
  in_progress: 'Suministrando gas...',
};

export const ORDER_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Solicitado' },
  { key: 'en_route', label: 'En camino' },
  { key: 'arrived', label: 'En domicilio' },
  { key: 'supplying', label: 'Surtido' },
  { key: 'completed', label: 'Completado' },
];

export const RIDE_STEPS = ORDER_STEPS as unknown as { key: RideStatus; label: string }[];
