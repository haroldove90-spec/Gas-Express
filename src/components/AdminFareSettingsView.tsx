import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit2,
  FileText,
  Flame,
  Fuel,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  DispatchState,
  GasOrder,
  GasPricingSettings,
  GasUnit,
  UnitType,
} from '../types';
import { DEFAULT_GAS_SETTINGS, ORDER_STATUS_LABELS } from '../types';

interface AdminFareSettingsViewProps {
  state?: DispatchState;
  settings?: GasPricingSettings;
  onSave?: (patch: Partial<GasPricingSettings>) => Promise<void>;
  onSaveSettings?: (patch: Partial<GasPricingSettings>) => Promise<GasPricingSettings>;
  onAddUnit?: (unitData: {
    unitNumber: number;
    type: UnitType;
    driverName: string;
    driverPhone: string;
    plate: string;
    capacityDescription?: string;
    username?: string;
    password?: string;
  }) => Promise<unknown>;
  onEditUnit?: (
    unitNumber: number,
    data: Partial<GasUnit> & { newPassword?: string }
  ) => Promise<void>;
  onDeleteUnit?: (unitNumber: number) => Promise<void>;
  onReleaseOrder?: (orderId: string) => Promise<void>;
  onCancelOrder?: (orderId: string) => Promise<void>;
  onClose?: () => void;
}

function formatAdminSupply(order: GasOrder): string {
  if (order.serviceType === 'estacionario') {
    if (order.orderMode === 'full_tank') {
      return order.suppliedLiters
        ? `Tanque Lleno (${order.suppliedLiters} L)`
        : 'Tanque Lleno';
    }
    if (order.orderMode === 'amount') {
      return `$${order.requestedAmount || order.estimatedTotal} (~${
        order.suppliedLiters || order.estimatedLiters || '—'
      } L)`;
    }
    return `${order.suppliedLiters || order.requestedLiters || order.estimatedLiters || 50} L`;
  }
  return `${order.cylinderQuantity || 1}x Cilindro ${(order.cylinderType || '30kg').toUpperCase()}`;
}

export const AdminFareSettingsView: React.FC<AdminFareSettingsViewProps> = ({
  state,
  settings: propSettings,
  onSave,
  onSaveSettings,
  onAddUnit,
  onEditUnit,
  onDeleteUnit,
  onReleaseOrder,
  onCancelOrder,
  onClose,
}) => {
  const currentSettings = propSettings || state?.settings || DEFAULT_GAS_SETTINGS;

  // Pricing Form State
  const [pricePerLiter, setPricePerLiter] = useState<number>(currentSettings.pricePerLiter);
  const [minLiterOrder, setMinLiterOrder] = useState<number>(currentSettings.minLiterOrder);
  const [cylinderPrice10kg, setCylinderPrice10kg] = useState<number>(
    currentSettings.cylinderPrice10kg
  );
  const [cylinderPrice20kg, setCylinderPrice20kg] = useState<number>(
    currentSettings.cylinderPrice20kg
  );
  const [cylinderPrice30kg, setCylinderPrice30kg] = useState<number>(
    currentSettings.cylinderPrice30kg
  );
  const [cylinderPrice45kg, setCylinderPrice45kg] = useState<number>(
    currentSettings.cylinderPrice45kg
  );
  const [weeklyPriceNotice, setWeeklyPriceNotice] = useState<string>(
    currentSettings.weeklyPriceNotice || 'Precios oficiales regulados vigentes para esta semana'
  );
  const [dispatchWhatsApp, setDispatchWhatsApp] = useState<string>(
    currentSettings.dispatchWhatsApp
  );
  const [companyName, setCompanyName] = useState<string>(
    currentSettings.companyName || 'Gas a Domicilio Express'
  );

  // Sync form whenever remote settings update from Supabase
  useEffect(() => {
    setPricePerLiter(currentSettings.pricePerLiter);
    setMinLiterOrder(currentSettings.minLiterOrder);
    setCylinderPrice10kg(currentSettings.cylinderPrice10kg);
    setCylinderPrice20kg(currentSettings.cylinderPrice20kg);
    setCylinderPrice30kg(currentSettings.cylinderPrice30kg);
    setCylinderPrice45kg(currentSettings.cylinderPrice45kg);
    setWeeklyPriceNotice(
      currentSettings.weeklyPriceNotice || 'Precios oficiales regulados vigentes para esta semana'
    );
    setDispatchWhatsApp(currentSettings.dispatchWhatsApp);
    setCompanyName(currentSettings.companyName || 'Gas a Domicilio Express');
  }, [
    currentSettings.updatedAt,
    currentSettings.pricePerLiter,
    currentSettings.minLiterOrder,
    currentSettings.cylinderPrice10kg,
    currentSettings.cylinderPrice20kg,
    currentSettings.cylinderPrice30kg,
    currentSettings.cylinderPrice45kg,
    currentSettings.weeklyPriceNotice,
    currentSettings.dispatchWhatsApp,
    currentSettings.companyName,
  ]);

  // Saving & UI feedback
  const [savingPrices, setSavingPrices] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fleetError, setFleetError] = useState('');
  const [fleetSuccess, setFleetSuccess] = useState('');

  // Active section tab
  const [activeTab, setActiveTab] = useState<'prices' | 'fleet' | 'orders'>('prices');
  const [ordersFilter, setOrdersFilter] = useState<'active' | 'completed' | 'invoices' | 'all'>(
    'active'
  );
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  // Fleet Management State
  const units = state?.units || [];
  const allOrders = state?.orders || state?.rides || [];
  const [showAddUnitModal, setShowAddUnitModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState<(GasUnit & { newPassword?: string }) | null>(null);
  const [unitToDelete, setUnitToDelete] = useState<GasUnit | null>(null);

  // New Unit Form fields
  const [unitNumberInput, setUnitNumberInput] = useState<string>('');
  const [unitTypeInput, setUnitTypeInput] = useState<UnitType>('pipa');
  const [driverNameInput, setDriverNameInput] = useState<string>('');
  const [driverPhoneInput, setDriverPhoneInput] = useState<string>('');
  const [plateInput, setPlateInput] = useState<string>('');
  const [capacityInput, setCapacityInput] = useState<string>('');
  const [usernameInput, setUsernameInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('Chevropar#1970');
  const [fleetActionLoading, setFleetActionLoading] = useState(false);

  // Admin Orders Metrics
  const orderStats = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayTs = todayStart.getTime();

    let activeCount = 0;
    let completedToday = 0;
    let revenueToday = 0;
    let invoicesCount = 0;

    for (const o of allOrders) {
      if (['pending', 'assigned', 'en_route', 'arrived', 'supplying'].includes(o.status)) {
        activeCount++;
      }
      if (o.status === 'completed' && (o.completedAt || o.createdAt) >= todayTs) {
        completedToday++;
        revenueToday += o.finalTotal || o.estimatedTotal || 0;
      }
      if (o.requiresInvoice) {
        invoicesCount++;
      }
    }

    return { activeCount, completedToday, revenueToday, invoicesCount };
  }, [allOrders]);

  const filteredOrders = useMemo(() => {
    const sorted = [...allOrders].sort((a, b) => b.createdAt - a.createdAt);
    if (ordersFilter === 'active') {
      return sorted.filter((o) =>
        ['pending', 'assigned', 'en_route', 'arrived', 'supplying'].includes(o.status)
      );
    }
    if (ordersFilter === 'completed') {
      return sorted.filter((o) => o.status === 'completed');
    }
    if (ordersFilter === 'invoices') {
      return sorted.filter((o) => o.requiresInvoice);
    }
    return sorted;
  }, [allOrders, ordersFilter]);

  // Save weekly gas prices
  const handleSavePrices = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrices(true);
    setErrorMsg('');
    try {
      const patch: Partial<GasPricingSettings> = {
        pricePerLiter: Math.max(0.1, Number(pricePerLiter)),
        minLiterOrder: Math.max(1, Number(minLiterOrder)),
        cylinderPrice10kg: Math.max(1, Number(cylinderPrice10kg)),
        cylinderPrice20kg: Math.max(1, Number(cylinderPrice20kg)),
        cylinderPrice30kg: Math.max(1, Number(cylinderPrice30kg)),
        cylinderPrice45kg: Math.max(1, Number(cylinderPrice45kg)),
        weeklyPriceNotice,
        dispatchWhatsApp: dispatchWhatsApp.replace(/[^\d]/g, ''),
        companyName,
      };

      if (onSaveSettings) {
        await onSaveSettings(patch);
      } else if (onSave) {
        await onSave(patch);
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch {
      setErrorMsg('No se pudieron guardar los precios. Intenta de nuevo.');
    } finally {
      setSavingPrices(false);
    }
  };

  // Add new fleet unit + operator credentials
  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFleetError('');
    const num = Number(unitNumberInput);
    if (!num || num <= 0) {
      setFleetError('Ingresa un número de unidad válido.');
      return;
    }
    if (units.some((u) => u.unitNumber === num)) {
      setFleetError(`La unidad número ${num} ya existe.`);
      return;
    }

    setFleetActionLoading(true);
    try {
      const cleanUser = (usernameInput || `gas-${num}`).trim().toLowerCase();
      const payload = {
        unitNumber: num,
        type: unitTypeInput,
        driverName: driverNameInput.trim() || `Operador Unidad ${num}`,
        driverPhone: driverPhoneInput.trim() || dispatchWhatsApp,
        plate: plateInput.trim().toUpperCase() || `GAS-${num}`,
        capacityDescription:
          capacityInput.trim() ||
          (unitTypeInput === 'pipa'
            ? 'Pipa Estacionario'
            : unitTypeInput === 'mixto'
            ? 'Unidad Mixta'
            : 'Camioneta Cilindros'),
        username: cleanUser,
        password: passwordInput.trim() || 'Chevropar#1970',
      };

      if (onAddUnit) {
        await onAddUnit(payload);
      }

      setShowAddUnitModal(false);
      setUnitNumberInput('');
      setDriverNameInput('');
      setDriverPhoneInput('');
      setPlateInput('');
      setCapacityInput('');
      setUsernameInput('');
      setPasswordInput('Chevropar#1970');
      setFleetSuccess(`Unidad #${num} creada (usuario de acceso: ${cleanUser}).`);
      setTimeout(() => setFleetSuccess(''), 4000);
    } catch (err: unknown) {
      setFleetError(err instanceof Error ? err.message : 'Error al registrar la unidad.');
    } finally {
      setFleetActionLoading(false);
    }
  };

  // Edit existing fleet unit
  const handleEditUnitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    setFleetError('');
    setFleetActionLoading(true);
    try {
      const patch = {
        driverName: editingUnit.driverName,
        driverPhone: editingUnit.driverPhone,
        plate: editingUnit.plate,
        type: editingUnit.type,
        capacityDescription: editingUnit.capacityDescription,
        ...(editingUnit.newPassword?.trim() ? { newPassword: editingUnit.newPassword.trim() } : {}),
      };

      if (onEditUnit) {
        await onEditUnit(editingUnit.unitNumber, patch);
      }
      setEditingUnit(null);
      setFleetSuccess(`Unidad #${editingUnit.unitNumber} actualizada correctamente.`);
      setTimeout(() => setFleetSuccess(''), 3000);
    } catch {
      setFleetError('Error al actualizar la unidad.');
    } finally {
      setFleetActionLoading(false);
    }
  };

  // Confirm delete fleet unit (no window.confirm)
  const handleConfirmDeleteUnit = async () => {
    if (!unitToDelete) return;
    setFleetError('');
    setFleetActionLoading(true);
    try {
      if (onDeleteUnit) {
        await onDeleteUnit(unitToDelete.unitNumber);
      }
      setUnitToDelete(null);
    } catch (err: unknown) {
      setFleetError(err instanceof Error ? err.message : 'No se pudo eliminar la unidad.');
      setUnitToDelete(null);
    } finally {
      setFleetActionLoading(false);
    }
  };

  const handleCopyInvoice = (order: GasOrder) => {
    if (!order.invoiceData) return;
    const text = `Pedido #${order.id.slice(-6)} | Total: $${
      order.finalTotal || order.estimatedTotal
    } MXN | RFC: ${order.invoiceData.rfc} | Razón Social: ${
      order.invoiceData.razonSocial
    } | Email: ${order.invoiceData.email}`;
    void navigator.clipboard?.writeText(text);
    setCopiedOrderId(order.id);
    setTimeout(() => setCopiedOrderId(null), 2000);
  };

  return (
    <div className="bg-white rounded-3xl border border-neutral-200 shadow-xl overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between p-5 border-b border-neutral-100 bg-neutral-900 text-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
            <Flame className="w-6 h-6 text-amber-300 fill-amber-300" />
          </div>
          <div>
            <h2 className="font-display font-extrabold text-lg text-white">
              Panel Administrativo de Gas
            </h2>
            <p className="text-xs text-neutral-400">
              Precios Oficiales Semanales, Flota de Reparto, Pedidos en Vivo y Facturación
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto border-b border-neutral-200 bg-neutral-50 px-5 pt-3 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('prices')}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'prices'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          <Fuel className="w-4 h-4" />
          <span>Precios Semanales</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('fleet')}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'fleet'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Flota ({units.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'orders'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Pedidos & Facturas ({orderStats.activeCount} activos)</span>
        </button>
      </div>

      {/* TAB 1: WEEKLY GAS PRICING */}
      {activeTab === 'prices' && (
        <form onSubmit={handleSavePrices} className="p-6 space-y-6">
          {saveSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>¡Precios actualizados y publicados en toda la aplicación con éxito!</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Tanque Estacionario */}
          <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-4">
            <div className="flex items-center gap-2">
              <Fuel className="w-5 h-5 text-blue-600" />
              <h3 className="font-display font-bold text-neutral-900 text-base">
                1. Tanque Estacionario (Pipas de Gas)
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Precio Oficial por Litro ($ MXN / Litro)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-sm font-bold text-neutral-400">
                    $
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={pricePerLiter}
                    onChange={(e) => setPricePerLiter(Number(e.target.value))}
                    className="w-full min-h-[44px] pl-7 pr-3 rounded-xl bg-white border border-neutral-200 text-base font-extrabold text-blue-700 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Regulado por la CRE (Comisión Reguladora de Energía).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Pedido mínimo de litros (Litros)
                </label>
                <input
                  type="number"
                  min="5"
                  step="5"
                  required
                  value={minLiterOrder}
                  onChange={(e) => setMinLiterOrder(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-neutral-200 text-sm font-bold text-neutral-800 focus:outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Mínimo que despachan las pipas a domicilio.
                </p>
              </div>
            </div>
          </div>

          {/* Cilindros Portátiles */}
          <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-4">
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-blue-600" />
              <h3 className="font-display font-bold text-neutral-900 text-base">
                2. Cilindros Portátiles (Precios Oficiales por Capacidad)
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Cilindro 10 kg', val: cylinderPrice10kg, set: setCylinderPrice10kg },
                { label: 'Cilindro 20 kg', val: cylinderPrice20kg, set: setCylinderPrice20kg },
                {
                  label: 'Cilindro 30 kg',
                  val: cylinderPrice30kg,
                  set: setCylinderPrice30kg,
                  highlight: true,
                },
                { label: 'Cilindro 45 kg', val: cylinderPrice45kg, set: setCylinderPrice45kg },
              ].map((c) => (
                <div
                  key={c.label}
                  className={`p-3 rounded-xl border space-y-1 ${
                    c.highlight
                      ? 'bg-blue-50/70 border-blue-200'
                      : 'bg-white border-neutral-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <label
                      className={`block text-xs font-bold ${
                        c.highlight ? 'text-blue-900' : 'text-neutral-700'
                      }`}
                    >
                      {c.label}
                    </label>
                    {c.highlight && (
                      <span className="text-[10px] bg-blue-200 text-blue-800 px-1 rounded font-bold">
                        Común
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className="absolute left-2.5 top-2 text-xs font-bold text-neutral-400">
                      $
                    </span>
                    <input
                      type="number"
                      step="1"
                      min="10"
                      required
                      value={c.val}
                      onChange={(e) => c.set(Number(e.target.value))}
                      className="w-full min-h-[38px] pl-6 pr-2 rounded-lg bg-white border border-neutral-200 text-sm font-bold text-neutral-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Communication & Official Notice */}
          <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-4">
            <h3 className="font-display font-bold text-neutral-900 text-base">
              3. Información y Contacto Centralizado
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nombre Comercial de la Gasera
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-neutral-200 text-sm font-bold text-neutral-800 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  WhatsApp Centralizado de Pedidos (único número para clientes)
                </label>
                <input
                  type="text"
                  required
                  value={dispatchWhatsApp}
                  onChange={(e) => setDispatchWhatsApp(e.target.value)}
                  placeholder="Ej. 5216567926915"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-neutral-200 text-sm font-bold text-neutral-800 focus:outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Todos los pedidos y consultas por WhatsApp llegan únicamente a esta central.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Leyenda de Vigencia Oficial (visible para los clientes)
              </label>
              <input
                type="text"
                required
                value={weeklyPriceNotice}
                onChange={(e) => setWeeklyPriceNotice(e.target.value)}
                placeholder="Precios oficiales vigentes del día tal al tal"
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-neutral-200 text-sm text-neutral-800 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPrices}
            className="w-full min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-display font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <Save className="w-5 h-5" />
            <span>
              {savingPrices ? 'Guardando precios...' : 'Guardar y Publicar Precios Oficiales'}
            </span>
          </button>
        </form>
      )}

      {/* TAB 2: FLEET MANAGEMENT */}
      {activeTab === 'fleet' && (
        <div className="p-6 space-y-5">
          {fleetSuccess && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{fleetSuccess}</span>
            </div>
          )}

          {fleetError && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{fleetError}</span>
              </div>
              <button type="button" onClick={() => setFleetError('')} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-neutral-200">
            <div>
              <h3 className="font-display font-bold text-neutral-900 text-lg">
                Unidades de Reparto Registradas
              </h3>
              <p className="text-xs text-neutral-500">
                Cada unidad dada de alta crea automáticamente su usuario y clave en Supabase
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const nextNum =
                  units.length > 0 ? Math.max(...units.map((u) => u.unitNumber)) + 1 : 1;
                setUnitNumberInput(String(nextNum));
                setUsernameInput(`gas-${nextNum}`);
                setPasswordInput('Chevropar#1970');
                setFleetError('');
                setShowAddUnitModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Dar de Alta Nueva Unidad</span>
            </button>
          </div>

          {/* Units Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {units.map((unit) => {
              const isPipa = unit.type === 'pipa';
              const isBusy = Boolean(unit.activeOrderId);
              return (
                <div
                  key={unit.unitNumber}
                  className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-xs ${
                          isPipa ? 'bg-neutral-900' : 'bg-emerald-700'
                        }`}
                      >
                        {isPipa ? (
                          <Fuel className="w-5 h-5 text-cyan-300" />
                        ) : (
                          <Truck className="w-5 h-5 text-amber-300" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-display font-bold text-neutral-900 text-base">
                            Unidad #{unit.unitNumber}
                          </h4>
                          <span className="px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 text-[11px] font-mono font-bold">
                            {unit.plate}
                          </span>
                        </div>
                        <div className="text-xs text-neutral-500">
                          {unit.type === 'pipa'
                            ? 'Pipa Estacionario'
                            : unit.type === 'mixto'
                            ? 'Unidad Mixta'
                            : 'Camioneta Cilindros'}{' '}
                          · {unit.capacityDescription || 'Surtidora'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-100 text-xs font-semibold">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          unit.status === 'available'
                            ? 'bg-emerald-500'
                            : unit.status === 'busy'
                            ? 'bg-amber-400'
                            : 'bg-neutral-400'
                        }`}
                      />
                      <span>
                        {unit.status === 'available'
                          ? 'Disponible'
                          : unit.status === 'busy'
                          ? 'Ocupada'
                          : 'Offline'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-100 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Operador Asignado:</span>
                      <span className="font-bold text-neutral-900">
                        {unit.driverName || 'Sin asignar'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Teléfono:</span>
                      <span className="font-mono font-semibold text-neutral-800">
                        {unit.driverPhone}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-neutral-100">
                    <button
                      type="button"
                      onClick={() => setEditingUnit({ ...unit, newPassword: '' })}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      title={isBusy ? 'Unidad con pedido activo' : 'Eliminar unidad'}
                      onClick={() => setUnitToDelete(unit)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE ORDERS, REPORTS & CFDI INVOICES */}
      {activeTab === 'orders' && (
        <div className="p-6 space-y-5">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-blue-600 text-white shadow-xs">
              <div className="text-[11px] font-semibold text-blue-100">Pedidos Activos</div>
              <div className="font-display font-extrabold text-2xl mt-0.5">
                {orderStats.activeCount}
              </div>
              <div className="text-[11px] text-blue-200">En espera o en ruta</div>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200">
              <div className="text-[11px] font-semibold text-neutral-500">Completados Hoy</div>
              <div className="font-display font-extrabold text-2xl text-neutral-900 mt-0.5">
                {orderStats.completedToday}
              </div>
              <div className="text-[11px] text-neutral-400">Servicios cerrados</div>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200">
              <div className="text-[11px] font-semibold text-neutral-500">Ventas Hoy</div>
              <div className="font-display font-extrabold text-2xl text-emerald-700 mt-0.5">
                ${orderStats.revenueToday}
              </div>
              <div className="text-[11px] text-neutral-400">MXN registrados</div>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
              <div className="text-[11px] font-semibold text-amber-800">Facturas CFDI</div>
              <div className="font-display font-extrabold text-2xl text-amber-900 mt-0.5">
                {orderStats.invoicesCount}
              </div>
              <div className="text-[11px] text-amber-700">Solicitudes fiscales</div>
            </div>
          </div>

          {/* Filter Chips */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'active', label: `Activos (${orderStats.activeCount})` },
              { id: 'completed', label: 'Completados' },
              { id: 'invoices', label: `Facturas CFDI (${orderStats.invoicesCount})` },
              { id: 'all', label: `Todos (${allOrders.length})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrdersFilter(f.id as typeof ordersFilter)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  ordersFilter === f.id
                    ? 'bg-neutral-900 text-white'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Orders List */}
          {filteredOrders.length === 0 ? (
            <div className="p-10 text-center rounded-2xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-500">
              No hay pedidos en esta categoría por el momento.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const isActive = ['pending', 'assigned', 'en_route', 'arrived', 'supplying'].includes(
                  order.status
                );
                return (
                  <div
                    key={order.id}
                    className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-2xs space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            order.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : order.status === 'cancelled'
                              ? 'bg-red-50 text-red-600 border border-red-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                        >
                          {ORDER_STATUS_LABELS[order.status] || order.status}
                        </span>
                        <span className="text-[11px] font-mono text-neutral-400">
                          #{order.id.slice(-6)}
                        </span>
                      </div>
                      <span className="font-display font-extrabold text-blue-700 text-sm">
                        ${order.finalTotal || order.estimatedTotal} MXN
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <div className="font-bold text-neutral-900">
                          {order.customerName}{' '}
                          <span className="font-mono font-normal text-neutral-500">
                            ({order.customerPhone})
                          </span>
                        </div>
                        <div className="text-neutral-600 mt-0.5">
                          {order.deliveryLocation.address}
                        </div>
                      </div>
                      <div className="sm:text-right space-y-0.5">
                        <div className="font-bold text-neutral-800">{formatAdminSupply(order)}</div>
                        <div className="text-neutral-500 capitalize">
                          Pago: {order.paymentMethod} ·{' '}
                          {order.assignedUnitNumber
                            ? `Unidad #${order.assignedUnitNumber} (${order.driverName || ''})`
                            : 'Sin unidad asignada'}
                        </div>
                      </div>
                    </div>

                    {/* CFDI Invoice Fiscal Details */}
                    {order.requiresInvoice && order.invoiceData && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-start gap-2 text-amber-950">
                          <FileText className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold">
                              CFDI · RFC: <span className="font-mono">{order.invoiceData.rfc}</span>
                            </div>
                            <div className="text-[11px] text-amber-800">
                              {order.invoiceData.razonSocial} · {order.invoiceData.email}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyInvoice(order)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold text-[11px] hover:bg-amber-100 cursor-pointer"
                        >
                          {copiedOrderId === order.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar datos</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {/* Admin Controls for Active Orders */}
                    {isActive && (onReleaseOrder || onCancelOrder) && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                        {order.assignedUnitNumber && onReleaseOrder && (
                          <button
                            type="button"
                            onClick={() => void onReleaseOrder(order.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-bold cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Liberar unidad</span>
                          </button>
                        )}
                        {onCancelOrder && (
                          <button
                            type="button"
                            onClick={() => void onCancelOrder(order.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancelar pedido</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD NEW UNIT + CREDENTIALS */}
      {showAddUnitModal && (
        <div
          onClick={() => setShowAddUnitModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
          role="presentation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h3 className="font-display font-bold text-neutral-900 text-lg">
                Dar de Alta Nueva Unidad
              </h3>
              <button
                type="button"
                onClick={() => setShowAddUnitModal(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddUnit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Número de Unidad
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={unitNumberInput}
                    onChange={(e) => {
                      setUnitNumberInput(e.target.value);
                      if (e.target.value) setUsernameInput(`gas-${e.target.value}`);
                    }}
                    placeholder="Ej. 5"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-bold text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Tipo de Unidad
                  </label>
                  <select
                    value={unitTypeInput}
                    onChange={(e) => setUnitTypeInput(e.target.value as UnitType)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-bold text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none cursor-pointer"
                  >
                    <option value="pipa">Pipa (Estacionario)</option>
                    <option value="camioneta_cilindros">Camioneta (Cilindros)</option>
                    <option value="mixto">Mixta (Ambos)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nombre del Operador
                </label>
                <input
                  type="text"
                  required
                  value={driverNameInput}
                  onChange={(e) => setDriverNameInput(e.target.value)}
                  placeholder="Nombre y apellidos"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Teléfono Celular
                  </label>
                  <input
                    type="tel"
                    required
                    value={driverPhoneInput}
                    onChange={(e) => setDriverPhoneInput(e.target.value)}
                    placeholder="521..."
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Placas del Vehículo
                  </label>
                  <input
                    type="text"
                    required
                    value={plateInput}
                    onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                    placeholder="CH-1234-A"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-mono text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Descripción de Capacidad (Opcional)
                </label>
                <input
                  type="text"
                  value={capacityInput}
                  onChange={(e) => setCapacityInput(e.target.value)}
                  placeholder="Ej. Pipa 3,000 L o Camioneta 40 Cilindros"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Operator Login Credentials */}
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                  <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                  <span>Credenciales de Acceso del Operador</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-600 mb-0.5">
                      Usuario
                    </label>
                    <input
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value.toLowerCase())}
                      placeholder="gas-5"
                      className="w-full min-h-[40px] px-2.5 rounded-lg bg-white font-mono text-xs text-neutral-900 border border-blue-200 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-600 mb-0.5">
                      Contraseña
                    </label>
                    <input
                      type="text"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg bg-white font-mono text-xs text-neutral-900 border border-blue-200 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddUnitModal(false)}
                  className="min-h-[44px] rounded-xl border border-neutral-200 text-neutral-700 font-bold text-xs hover:bg-neutral-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={fleetActionLoading}
                  className="min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  {fleetActionLoading ? 'Guardando...' : 'Dar de Alta Unidad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT UNIT */}
      {editingUnit && (
        <div
          onClick={() => setEditingUnit(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
          role="presentation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h3 className="font-display font-bold text-neutral-900 text-lg">
                Editar Unidad #{editingUnit.unitNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingUnit(null)}
                className="p-1 rounded-lg text-neutral-400 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditUnitSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nombre del Operador
                </label>
                <input
                  type="text"
                  required
                  value={editingUnit.driverName}
                  onChange={(e) => setEditingUnit({ ...editingUnit, driverName: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-semibold text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="tel"
                    required
                    value={editingUnit.driverPhone}
                    onChange={(e) =>
                      setEditingUnit({ ...editingUnit, driverPhone: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Placas
                  </label>
                  <input
                    type="text"
                    required
                    value={editingUnit.plate}
                    onChange={(e) =>
                      setEditingUnit({ ...editingUnit, plate: e.target.value.toUpperCase() })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-mono text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Tipo de Unidad
                </label>
                <select
                  value={editingUnit.type}
                  onChange={(e) =>
                    setEditingUnit({ ...editingUnit, type: e.target.value as UnitType })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-bold text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none cursor-pointer"
                >
                  <option value="pipa">Pipa (Estacionario)</option>
                  <option value="camioneta_cilindros">Camioneta (Cilindros)</option>
                  <option value="mixto">Mixta (Ambos)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Descripción de Capacidad
                </label>
                <input
                  type="text"
                  value={editingUnit.capacityDescription || ''}
                  onChange={(e) =>
                    setEditingUnit({ ...editingUnit, capacityDescription: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nueva Contraseña de Acceso (opcional)
                </label>
                <input
                  type="text"
                  value={editingUnit.newPassword || ''}
                  onChange={(e) =>
                    setEditingUnit({ ...editingUnit, newPassword: e.target.value })
                  }
                  placeholder="Dejar vacío para mantener la actual"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-mono text-xs text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUnit(null)}
                  className="min-h-[44px] rounded-xl border border-neutral-200 text-neutral-700 font-bold text-xs hover:bg-neutral-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={fleetActionLoading}
                  className="min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  {fleetActionLoading ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE UNIT (replaces window.confirm) */}
      {unitToDelete && (
        <div
          onClick={() => setUnitToDelete(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display font-bold text-neutral-900 text-lg">
              ¿Eliminar Unidad #{unitToDelete.unitNumber}?
            </h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Se eliminará la unidad <strong>{unitToDelete.plate}</strong> ({unitToDelete.driverName}
              ) y su acceso de operador de la flota.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setUnitToDelete(null)}
                className="min-h-[44px] rounded-xl border border-neutral-200 text-neutral-700 font-bold text-xs hover:bg-neutral-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={fleetActionLoading}
                onClick={() => void handleConfirmDeleteUnit()}
                className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
              >
                {fleetActionLoading ? 'Eliminando...' : 'Sí, Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
