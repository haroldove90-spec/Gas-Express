import React, { useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  badgeCount?: number;
}

interface AppShellProps {
  role?: string;
  roleLabel?: string;
  userSubtitle?: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab?: (id: string) => void;
  onTabChange?: (id: string) => void;
  unreadCount?: number;
  onOpenNotifications?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  role = 'driver',
  roleLabel = 'Operador de Gas',
  userSubtitle = 'Pipas & Cilindros',
  navItems,
  activeTab,
  onSelectTab,
  onTabChange,
  unreadCount = 0,
  onOpenNotifications,
  onLogout,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleSelect = (id: string) => {
    if (onSelectTab) onSelectTab(id);
    else if (onTabChange) onTabChange(id);
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-neutral-100 text-neutral-900">
      {/* Top Header */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-neutral-200 px-3 sm:px-5 flex items-center justify-between gap-3 pt-safe shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo className="scale-90 shrink-0" />
          <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm text-neutral-600 truncate">
            <span className="font-bold text-neutral-900 whitespace-nowrap">{roleLabel}</span>
            <span aria-hidden="true" className="text-neutral-300">
              ·
            </span>
            <span className="truncate">{userSubtitle}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative p-2 rounded-xl text-neutral-600 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
              aria-label="Notificaciones"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white" />
              )}
            </button>
          )}

          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-100 text-neutral-800 px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Cerrar sesión"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Cerrar Sesión</span>
          </button>
        </div>
      </header>

      {/* Main Content Area: Collapsible Desktop Sidebar + Full-Width Workspace */}
      <div className="flex-1 flex w-full min-h-0">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Menú lateral"
          className={`hidden lg:flex flex-col justify-between bg-white border-r border-neutral-200 transition-all duration-200 shrink-0 ${
            sidebarCollapsed ? 'w-20' : 'w-64'
          }`}
        >
          <div className="p-3 space-y-1.5">
            <div className="flex items-center justify-between px-2 py-1.5 mb-2">
              {!sidebarCollapsed && (
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-400 whitespace-nowrap">
                  Módulos
                </span>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="min-h-[36px] min-w-[36px] ml-auto flex items-center justify-center rounded-lg hover:bg-neutral-100 text-neutral-600 cursor-pointer"
                aria-label={sidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const count = item.badge ?? item.badgeCount;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[46px] rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-neutral-700 hover:bg-neutral-100 hover:text-black'
                  }`}
                  title={item.label}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="flex-1 text-left whitespace-nowrap truncate">
                      {item.label}
                    </span>
                  )}
                  {!sidebarCollapsed && count ? (
                    <span
                      className={`font-mono text-xs font-extrabold tabular-nums px-2 py-0.5 rounded-full ${
                        isActive ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="p-3 border-t border-neutral-200 space-y-1.5">
            <PWAInstallButton variant="sidebar" collapsed={sidebarCollapsed} />
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-neutral-700 hover:bg-neutral-100 hover:text-black transition-colors cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-5 h-5 shrink-0" />
              {!sidebarCollapsed && <span className="whitespace-nowrap">Cerrar sesión</span>}
            </button>
          </div>
        </aside>

        {/* Full-Width Workspace */}
        <main className="flex-1 min-w-0 w-full pb-[68px] lg:pb-0 flex flex-col overflow-y-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Bar Navigation */}
      <nav
        aria-label="Navegación principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white text-neutral-800 border-t border-neutral-200 shadow-xl pb-safe"
      >
        <div
          className="grid items-center h-[60px]"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const count = item.badge ?? item.badgeCount;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative flex flex-col items-center justify-center min-h-[48px] px-1 transition-colors cursor-pointer ${
                  isActive ? 'text-blue-600 font-bold' : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} />
                  {count ? (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-blue-600 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {count}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10px] leading-tight mt-1 whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
