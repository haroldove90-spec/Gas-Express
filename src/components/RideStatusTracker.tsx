import React from 'react';
import { Check } from 'lucide-react';
import { ORDER_STEPS, type OrderStatus } from '../types';

interface RideStatusTrackerProps {
  status: OrderStatus;
}

export const RideStatusTracker: React.FC<RideStatusTrackerProps> = ({ status }) => {
  if (status === 'cancelled') {
    return (
      <div className="rounded-xl bg-neutral-100 px-4 py-3 text-sm font-semibold text-neutral-700">
        Pedido cancelado
      </div>
    );
  }

  const currentIndex = ORDER_STEPS.findIndex((step) => step.key === status);

  return (
    <div aria-label="Estado del pedido" className="w-full">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-neutral-500">Estado del pedido</span>
        <span className="text-sm font-bold text-blue-600">
          {ORDER_STEPS[currentIndex]?.label ?? 'En proceso'}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {ORDER_STEPS.map((step, index) => {
          const isCompleted = index < currentIndex || status === 'completed';
          const isCurrent = index === currentIndex && status !== 'completed';
          return (
            <div key={step.key} className="flex flex-col items-center text-center">
              <div className="w-full flex items-center justify-center mb-1.5">
                <div
                  className={`h-2 w-full rounded-full transition-colors ${
                    isCompleted
                      ? 'bg-neutral-900'
                      : isCurrent
                      ? 'bg-blue-600'
                      : 'bg-neutral-200'
                  }`}
                />
              </div>
              <div className="flex items-center gap-0.5 justify-center">
                {isCompleted && <Check className="w-3 h-3 text-neutral-900 shrink-0" />}
                <span
                  className={`text-[10px] sm:text-[11px] leading-tight ${
                    isCurrent
                      ? 'font-bold text-blue-600'
                      : isCompleted
                      ? 'font-semibold text-neutral-900'
                      : 'font-medium text-neutral-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
