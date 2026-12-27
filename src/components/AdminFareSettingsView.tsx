import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  Flame,
  Fuel,
  Info,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type {
  DispatchState,
  GasPricingSettings,
  GasUnit,
  UnitType,
} from '../types';
import { DEFAULT_GAS_SETTINGS } from '../types';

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
  }) => Promise<any>;
  onEditUnit?: (unitNumber: number, data: Partial<GasUnit>) => Promise<void>;
  onDeleteUnit?: (unitNumber: number) => Promise<void>;
  onClose?: () => void;
}

export const AdminFareSettingsView: React.FC<AdminFareSettingsViewProps> = ({
  state,
  settings: propSettings,
  onSave,
  onSaveSettings,
  onAddUnit,
  onEditUnit,
  onDeleteUnit,
  onClose,
}) => {
  const currentSettings = propSettings || state?.settings || DEFAULT_GAS_SETTINGS;

  // Pricing Form State
  const [pricePerLiter, setPricePerLiter] = useState<number>(currentSettings.pricePerLiter);
  const [minLiterOrder, setMinLiterOrder] = useState<number>(currentSettings.minLiterOrder);
  const [cylinderPrice10kg, setCylinderPrice10kg] = useState<number>(currentSettings.cylinderPrice10kg);
  const [cylinderPrice20kg, setCylinderPrice20kg] = useState<number>(currentSettings.cylinderPrice20kg);
  const [cylinderPrice30kg, setCylinderPrice30kg] = useState<number>(currentSettings.cylinderPrice30kg);
  const [cylinderPrice45kg, setCylinderPrice45kg] = useState<number>(currentSettings.cylinderPrice45kg);
  const [weeklyPriceNotice, setWeeklyPriceNotice] = useState<string>(
    currentSettings.weeklyPriceNotice || 'Precios oficiales regulados vigentes para esta semana'
  );
  const [dispatchWhatsApp, setDispatchWhatsApp] = useState<string>(currentSettings.dispatchWhatsApp);
  const [companyName, setCompanyName] = useState<string>(currentSettings.companyName || 'Gas a Domicilio Express');

  // Saving feedback
  const [savingPrices, setSavingPrices] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Active section tab
  const [activeTab, setActiveTab] = useState<'prices' | 'fleet'>('prices');

  // Fleet Management State
  const units = state?.units || [];
  const [showAddUnitModal, setShowAddUnitModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState<GasUnit | null>(null);

  // New Unit Form fields
  const [unitNumberInput, setUnitNumberInput] = useState<string>('');
  const [unitTypeInput, setUnitTypeInput] = useState<UnitType>('pipa');
  const [driverNameInput, setDriverNameInput] = useState<string>('');
  const [driverPhoneInput, setDriverPhoneInput] = useState<string>('');
  const [plateInput, setPlateInput] = useState<string>('');
  const [capacityInput, setCapacityInput] = useState<string>('');
  const [fleetActionLoading, setFleetActionLoading] = useState(false);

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

  // Add new fleet unit
  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(unitNumberInput);
    if (!num || num <= 0) {
      alert('Ingresa un número de unidad válido.');
      return;
    }
    if (units.some((u) => u.unitNumber === num)) {
      alert(`La unidad número ${num} ya existe.`);
      return;
    }

    setFleetActionLoading(true);
    try {
      const payload = {
        unitNumber: num,
        type: unitTypeInput,
        driverName: driverNameInput || `Chofer Unidad ${num}`,
        driverPhone: driverPhoneInput || dispatchWhatsApp,
        plate: plateInput || `GAS-${num}`,
        capacityDescription:
          capacityInput || (unitTypeInput === 'pipa' ? 'Pipa Estacionario' : 'Camioneta Cilindros'),
      };

      if (onAddUnit) {
        await onAddUnit(payload);
      } else {
        await fetch('/api/units', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      setShowAddUnitModal(false);
      setUnitNumberInput('');
      setDriverNameInput('');
      setDriverPhoneInput('');
      setPlateInput('');
      setCapacityInput('');
    } catch {
      alert('Error al registrar la unidad en el servidor.');
    } finally {
      setFleetActionLoading(false);
    }
  };

  // Edit existing fleet unit
  const handleEditUnitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnit) return;
    setFleetActionLoading(true);
    try {
      const patch = {
        driverName: editingUnit.driverName,
        driverPhone: editingUnit.driverPhone,
        plate: editingUnit.plate,
        type: editingUnit.type,
        capacityDescription: editingUnit.capacityDescription,
      };

      if (onEditUnit) {
        await onEditUnit(editingUnit.unitNumber, patch);
      } else {
        await fetch(`/api/units/${editingUnit.unitNumber}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
      }
      setEditingUnit(null);
    } catch {
      alert('Error al actualizar la unidad.');
    } finally {
      setFleetActionLoading(false);
    }
  };

  // Delete fleet unit
  const handleDeleteUnit = async (unitNumber: number) => {
    if (!window.confirm(`¿Seguro que deseas eliminar la Unidad #${unitNumber} de la flota?`)) {
      return;
    }
    try {
      if (onDeleteUnit) {
        await onDeleteUnit(unitNumber);
      } else {
        const res = await fetch(`/api/units/${unitNumber}`, { method: 'DELETE' });
        if (!res.ok) {
          const body = await res.json();
          alert(body.error || 'No se pudo eliminar la unidad.');
        }
      }
    } catch {
      alert('Error al eliminar la unidad.');
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-neutral-200 shadow-xl overflow-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between p-5 border-b border-neutral-100 bg-neutral-900 text-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
            <Flame className="w-6 h-6 text-amber-300 fill-amber-300" />
          </div>
          <div>
            <h2 className="font-display font-extrabold text-lg text-white">
              Panel Administrativo de Gas
            </h2>
            <p className="text-xs text-neutral-400">
              Control de Precios Oficiales Semanales y Flota de Reparto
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
      <div className="flex border-b border-neutral-200 bg-neutral-50 px-5 pt-3 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('prices')}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'prices'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          <Fuel className="w-4 h-4" />
          <span>Precios Oficiales de Gas (Semanal)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('fleet')}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'fleet'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-neutral-500 hover:text-neutral-800'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Flota de Unidades ({units.length})</span>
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

          {/* Tanque Estacionario (Pipas) */}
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
                  <span className="absolute left-3 top-2.5 text-sm font-bold text-neutral-400">$</span>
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
              <div className="p-3 rounded-xl bg-white border border-neutral-200 space-y-1">
                <label className="block text-xs font-bold text-neutral-700">Cilindro 10 kg</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs font-bold text-neutral-400">$</span>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    required
                    value={cylinderPrice10kg}
                    onChange={(e) => setCylinderPrice10kg(Number(e.target.value))}
                    className="w-full min-h-[38px] pl-6 pr-2 rounded-lg bg-neutral-50 border border-neutral-200 text-sm font-bold text-neutral-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-neutral-200 space-y-1">
                <label className="block text-xs font-bold text-neutral-700">Cilindro 20 kg</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs font-bold text-neutral-400">$</span>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    required
                    value={cylinderPrice20kg}
                    onChange={(e) => setCylinderPrice20kg(Number(e.target.value))}
                    className="w-full min-h-[38px] pl-6 pr-2 rounded-lg bg-neutral-50 border border-neutral-200 text-sm font-bold text-neutral-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-blue-900">Cilindro 30 kg</label>
                  <span className="text-[10px] bg-blue-200 text-blue-800 px-1 rounded font-bold">Común</span>
                </div>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs font-bold text-blue-400">$</span>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    required
                    value={cylinderPrice30kg}
                    onChange={(e) => setCylinderPrice30kg(Number(e.target.value))}
                    className="w-full min-h-[38px] pl-6 pr-2 rounded-lg bg-white border border-blue-300 text-sm font-extrabold text-blue-700 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-neutral-200 space-y-1">
                <label className="block text-xs font-bold text-neutral-700">Cilindro 45 kg</label>
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs font-bold text-neutral-400">$</span>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    required
                    value={cylinderPrice45kg}
                    onChange={(e) => setCylinderPrice45kg(Number(e.target.value))}
                    className="w-full min-h-[38px] pl-6 pr-2 rounded-lg bg-neutral-50 border border-neutral-200 text-sm font-bold text-neutral-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Communication & Official Notice */}
          <div className="p-5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-4">
            <h3 className="font-display font-bold text-neutral-900 text-base">
              3. Información y Contacto de la Empresa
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

          {/* Save Button */}
          <button
            type="submit"
            disabled={savingPrices}
            className="w-full min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-display font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <Save className="w-5 h-5" />
            <span>{savingPrices ? 'Guardando precios...' : 'Guardar y Publicar Precios Oficiales'}</span>
          </button>
        </form>
      )}

      {/* TAB 2: FLEET MANAGEMENT */}
      {activeTab === 'fleet' && (
        <div className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-neutral-200">
            <div>
              <h3 className="font-display font-bold text-neutral-900 text-lg">
                Unidades de Reparto Registradas
              </h3>
              <p className="text-xs text-neutral-500">
                Pipas y camionetas surtidoras activas en la aplicación
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const nextNum = units.length > 0 ? Math.max(...units.map((u) => u.unitNumber)) + 1 : 1;
                setUnitNumberInput(String(nextNum));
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
                          {isPipa ? 'Pipa Estacionario' : 'Camioneta Cilindros'} · {unit.capacityDescription || 'Surtidora'}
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
                      <span className="capitalize">{unit.status}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-100 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Chofer Asignado:</span>
                      <span className="font-bold text-neutral-900">{unit.driverName || 'Sin asignar'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Teléfono:</span>
                      <span className="font-mono font-semibold text-neutral-800">{unit.driverPhone}</span>
                    </div>
                  </div>

                  {/* Unit Actions */}
                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-neutral-100">
                    <button
                      type="button"
                      onClick={() => setEditingUnit(unit)}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUnit(unit.unitNumber)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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

      {/* MODAL: ADD NEW UNIT */}
      {showAddUnitModal && (
        <div
          onClick={() => setShowAddUnitModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="presentation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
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
                    onChange={(e) => setUnitNumberInput(e.target.value)}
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
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nombre del Chofer / Operador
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
                  placeholder="Ej. Pipa 3,000 Litros o Camioneta 40 Cilindros"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
                />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="presentation"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4"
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
                  Nombre del Chofer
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
                    onChange={(e) => setEditingUnit({ ...editingUnit, driverPhone: e.target.value })}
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
                    onChange={(e) => setEditingUnit({ ...editingUnit, plate: e.target.value.toUpperCase() })}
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
                  onChange={(e) => setEditingUnit({ ...editingUnit, type: e.target.value as UnitType })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 font-bold text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none cursor-pointer"
                >
                  <option value="pipa">Pipa (Estacionario)</option>
                  <option value="camioneta_cilindros">Camioneta (Cilindros)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Descripción de Capacidad
                </label>
                <input
                  type="text"
                  value={editingUnit.capacityDescription || ''}
                  onChange={(e) => setEditingUnit({ ...editingUnit, capacityDescription: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-100 text-neutral-900 border border-transparent focus:border-blue-600 focus:outline-none"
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
    </div>
  );
};
