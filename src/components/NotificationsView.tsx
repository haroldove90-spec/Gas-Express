import React from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  playAlertSound,
  requestNotificationPermission,
  type AppNotification,
} from '../lib/notifications';

interface NotificationsViewProps {
  notifications: AppNotification[];
  onMarkAllAsRead?: () => void;
  onMarkAllRead?: () => void;
  onClearAll?: () => void;
  userRole?: 'passenger' | 'driver' | 'customer' | 'admin' | 'all';
  onClose?: () => void;
}

function formatNotificationTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onMarkAllAsRead,
  onMarkAllRead,
  onClearAll,
  userRole = 'all',
  onClose,
}) => {
  const handleMarkAll = () => {
    if (onMarkAllRead) onMarkAllRead();
    else if (onMarkAllAsRead) onMarkAllAsRead();
  };

  const filtered = notifications.filter(
    (n) =>
      userRole === 'all' ||
      !n.role ||
      n.role === 'all' ||
      n.role === userRole ||
      (userRole === 'customer' && n.role === 'passenger') ||
      (userRole === 'passenger' && n.role === 'customer')
  );

  const handleTestSound = () => {
    playAlertSound('driver_assigned');
  };

  const handleEnablePermissions = async () => {
    const res = await requestNotificationPermission();
    if (res === 'granted') {
      playAlertSound('trip_completed');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="presentation"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-100 shrink-0">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-blue-600" />
            <h3 className="font-display font-bold text-neutral-900 text-lg">
              Notificaciones
            </h3>
            {filtered.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold font-mono">
                {filtered.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {filtered.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleMarkAll}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-black hover:bg-neutral-100 text-xs font-semibold cursor-pointer"
                  title="Marcar todas como leídas"
                >
                  <CheckCheck className="w-4 h-4" />
                </button>
                {onClearAll && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                    title="Limpiar todas"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-black hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Audio Permissions Helper */}
        <div className="flex items-center justify-between p-3 rounded-2xl bg-blue-50 border border-blue-100 text-xs shrink-0">
          <div className="flex items-center gap-2 text-blue-900 font-medium">
            <Volume2 className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Sonidos y alertas en vivo activos</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestSound}
              className="px-2 py-1 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 cursor-pointer"
            >
              Probar Tono
            </button>
            <button
              type="button"
              onClick={() => void handleEnablePermissions()}
              className="px-2 py-1 rounded-lg bg-white border border-blue-200 text-blue-800 font-bold hover:bg-blue-50 cursor-pointer"
            >
              Activar Push
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-neutral-500 text-xs">
              No tienes notificaciones pendientes.
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-2xl border transition-colors ${
                  item.read
                    ? 'bg-neutral-50/70 border-neutral-100 text-neutral-600'
                    : 'bg-blue-50/50 border-blue-200 text-neutral-900 font-medium'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-xs text-neutral-900 leading-snug">
                    {item.title}
                  </div>
                  <span className="text-[10px] text-neutral-400 whitespace-nowrap font-mono shrink-0">
                    {formatNotificationTime(item.timestamp)}
                  </span>
                </div>
                <div className="text-xs text-neutral-600 mt-1 leading-relaxed">
                  {item.body || item.message}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
