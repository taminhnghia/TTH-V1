import React, { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Inbox,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import type { Lang, ModuleId } from '../../types.ts';
import type { NavGroupDef, NavGroupId } from '../../navigation.ts';
import { MODULE_META } from '../../i18n.ts';

/* -------------------------------------------------------------------------- */
/*  1. CenterCard (Arcade Dashboard Card)                                     */
/* -------------------------------------------------------------------------- */
export interface CenterCardProps {
  indexLabel: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  metricLabel?: string;
  metricValue?: string | number;
  badgeText?: string;
  badgeTone?: 'navy' | 'emerald' | 'amber' | 'rose' | 'slate';
  subItemsCount?: number;
  onClick: () => void;
}

const BADGE_TONES: Record<NonNullable<CenterCardProps['badgeTone']>, string> = {
  navy: 'bg-[#0B1E3B]/10 text-[#0B1E3B] border-[#0B1E3B]/20 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  slate: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const CenterCard: React.FC<CenterCardProps> = ({
  indexLabel,
  title,
  description,
  icon: Icon,
  metricLabel,
  metricValue,
  badgeText,
  badgeTone = 'slate',
  subItemsCount,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="group h-full w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-[#0B1E3B]/50 dark:hover:border-blue-500/60 hover:shadow-sm transition-all flex flex-col justify-between gap-2.5 cursor-pointer"
  >
    <div className="space-y-2">
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[#0B1E3B] text-white dark:bg-blue-600 flex items-center justify-center shrink-0 mt-0.5">
          <Icon className="w-[17px] h-[17px]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-semibold text-slate-400 tracking-wide">
              {indexLabel}
            </p>
            {badgeText && (
              <span className={`shrink-0 rounded border px-1.5 py-px text-[9.5px] font-mono font-medium leading-tight ${BADGE_TONES[badgeTone]}`}>
                {badgeText}
              </span>
            )}
          </div>
          <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
            {title}
          </h3>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">
        {description}
      </p>
    </div>

    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
        {metricLabel && metricValue !== undefined ? (
          <span>
            {metricLabel}:{' '}
            <strong className="font-mono text-slate-900 dark:text-white tabular-nums">
              {metricValue}
            </strong>
          </span>
        ) : typeof subItemsCount === 'number' ? (
          <span className="font-mono">{subItemsCount} chức năng</span>
        ) : null}
      </div>
      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0B1E3B] dark:group-hover:text-blue-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
    </div>
  </button>
);

/* -------------------------------------------------------------------------- */
/*  2. AccordionSidebar                                                       */
/* -------------------------------------------------------------------------- */
export interface AccordionSidebarProps {
  groups: NavGroupDef[];
  activeGroupId: NavGroupId;
  activeModule: ModuleId;
  openGroupId: NavGroupId;
  collapsed: boolean;
  lang: Lang;
  getGroupBadge?: (groupId: NavGroupId) => number;
  getItemBadge?: (moduleId: ModuleId) => number;
  onGroupClick: (groupId: NavGroupId) => void;
  onNavigate: (moduleId: ModuleId) => void;
}

export const AccordionSidebar: React.FC<AccordionSidebarProps> = ({
  groups,
  activeGroupId,
  activeModule,
  openGroupId,
  collapsed,
  lang,
  getGroupBadge,
  getItemBadge,
  onGroupClick,
  onNavigate,
}) => (
  <nav
    aria-label={lang === 'vi' ? 'Điều hướng 10 trung tâm' : '10-center navigation'}
    className={`flex-1 overflow-y-auto py-1.5 space-y-0.5 ${collapsed ? 'px-2' : 'px-2.5'}`}
  >
    {groups.map((group) => {
      const GroupIcon = group.icon;
      const isSingle = group.items.length === 1;
      const isActiveGroup = activeGroupId === group.id;
      const isExpanded = !collapsed && !isSingle && openGroupId === group.id;
      const groupBadge = getGroupBadge ? getGroupBadge(group.id) : 0;
      const groupLabel = lang === 'vi' ? group.labelVi : group.labelEn;

      return (
        <div key={group.id} className="space-y-0.5">
          <button
            type="button"
            onClick={() => (collapsed ? onNavigate(group.defaultModule) : onGroupClick(group.id))}
            title={groupLabel}
            className={`w-full h-9 rounded-lg text-[12px] font-medium flex items-center transition-colors cursor-pointer whitespace-nowrap ${
              collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
            } ${
              isActiveGroup && (isSingle || collapsed || !isExpanded)
                ? 'bg-slate-100 text-[#0B1E3B] dark:bg-slate-800 dark:text-white font-semibold'
                : isActiveGroup
                  ? 'text-[#0B1E3B] dark:text-blue-400 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <GroupIcon className="w-[17px] h-[17px] shrink-0" />
              {!collapsed && <span className="truncate">{groupLabel}</span>}
            </span>
            {!collapsed && (
              <span className="inline-flex items-center gap-1 shrink-0">
                {groupBadge > 0 && (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      group.id === 'executive' || group.id === 'resources'
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {groupBadge}
                  </span>
                )}
                {!isSingle &&
                  (isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  ))}
              </span>
            )}
          </button>

          {isExpanded && (
            <div className="pl-6 pr-1 py-0.5 space-y-0.5">
              {group.items.map((item) => {
                const active = activeModule === item.id;
                const badge = getItemBadge ? getItemBadge(item.id) : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`w-full h-8 px-2.5 rounded-lg text-[12px] flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0B1E3B] text-white dark:bg-blue-600 font-medium'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="truncate">{MODULE_META[item.id][lang]}</span>
                    {badge > 0 && (
                      <span
                        className={`font-mono text-[10px] tabular-nums shrink-0 ${
                          active ? 'text-blue-200' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    })}
  </nav>
);

/* -------------------------------------------------------------------------- */
/*  3. CenterLayout                                                           */
/* -------------------------------------------------------------------------- */
export const CenterLayout: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  tabs?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, actions, tabs, children }) => (
  <div className="space-y-4">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
    {tabs}
    {children}
  </div>
);

/* -------------------------------------------------------------------------- */
/*  4. StatusSummary                                                          */
/* -------------------------------------------------------------------------- */
export interface StatusSummaryItem {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'rose' | 'blue';
  onClick?: () => void;
}

const STAT_TONES: Record<NonNullable<StatusSummaryItem['tone']>, string> = {
  default: 'text-slate-900 dark:text-white',
  emerald: 'text-emerald-700 dark:text-emerald-400',
  amber: 'text-amber-700 dark:text-amber-400',
  rose: 'text-rose-700 dark:text-rose-400',
  blue: 'text-blue-700 dark:text-blue-400',
};

export const StatusSummary: React.FC<{ items: StatusSummaryItem[]; columns?: string }> = ({
  items,
  columns = 'grid-cols-2 sm:grid-cols-4',
}) => (
  <div className={`grid ${columns} gap-2.5`}>
    {items.map((item, idx) => {
      const cls =
        'rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-left';
      const inner = (
        <>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {item.label}
          </p>
          <p className={`text-xl font-semibold tabular-nums mt-0.5 ${STAT_TONES[item.tone || 'default']}`}>
            {item.value}
          </p>
          {item.hint && (
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">{item.hint}</p>
          )}
        </>
      );
      return item.onClick ? (
        <button
          key={idx}
          type="button"
          onClick={item.onClick}
          className={`${cls} hover:border-[#0B1E3B]/40 dark:hover:border-blue-500/50 transition-colors cursor-pointer`}
        >
          {inner}
        </button>
      ) : (
        <div key={idx} className={cls}>
          {inner}
        </div>
      );
    })}
  </div>
);

/* -------------------------------------------------------------------------- */
/*  5. FilterBar                                                              */
/* -------------------------------------------------------------------------- */
export const FilterBar: React.FC<{
  searchValue: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
}> = ({ searchValue, onSearchChange, searchPlaceholder = 'Tìm kiếm...', children }) => (
  <div className="flex flex-col md:flex-row md:items-center gap-2">
    <div className="relative flex-1">
      <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
      <input
        type="text"
        value={searchValue}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
      />
    </div>
    {children && <div className="flex flex-wrap items-center gap-2 shrink-0">{children}</div>}
  </div>
);

/* -------------------------------------------------------------------------- */
/*  6. DataTable                                                              */
/* -------------------------------------------------------------------------- */
export interface DataTableColumn<T> {
  key: string;
  header: string;
  className?: string;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  emptyTitle = 'Không có dữ liệu',
  emptyDescription,
  onRowClick,
}: {
  rows: T[];
  columns: DataTableColumn<T>[];
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
}) {
  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <table className="min-w-full text-xs">
        <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 text-left">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`py-2 px-3 font-medium ${c.className || ''}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={
                onRowClick
                  ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                  : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
              }
            >
              {columns.map((c) => (
                <td key={c.key} className={`py-2 px-3 align-top ${c.className || ''}`}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  7. BulkActionBar (Fixed Sticky Bar when >=1 item selected)                */
/* -------------------------------------------------------------------------- */
export const BulkActionBar: React.FC<{
  selectedCount: number;
  summaryText?: string;
  children: React.ReactNode;
}> = ({ selectedCount, summaryText, children }) => {
  if (selectedCount <= 0) return null;
  return (
    <div
      role="region"
      aria-label="Thanh thao tác hàng loạt"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(1120px,calc(100vw-24px))] rounded-xl border border-[#0B1E3B]/25 dark:border-blue-700 bg-[#0B1E3B] dark:bg-slate-900 text-white shadow-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[11px]"
    >
      <div className="flex items-center gap-2 shrink-0">
        <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono font-semibold tabular-nums">
          Đã chọn: {selectedCount}
        </span>
        {summaryText && <span className="text-blue-100 hidden sm:inline">{summaryText}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  8. DetailDrawer (Right-Side Slide-Over Drawer)                            */
/* -------------------------------------------------------------------------- */
export const DetailDrawer: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, subtitle, onClose, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{title}</h3>
            {subtitle && (
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">{children}</div>
      </aside>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  9. LoadingState, EmptyState, ErrorState                                   */
/* -------------------------------------------------------------------------- */
export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Đang tải dữ liệu...' }) => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-10 text-center text-xs text-slate-500">
    <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" />
    {label}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-950/30 py-10 px-4 text-center space-y-2">
    <Inbox className="w-5 h-5 text-slate-400 mx-auto" />
    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{title}</p>
    {description && <p className="text-[11px] text-slate-500 max-w-md mx-auto">{description}</p>}
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 p-4 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3"
  >
    <span className="flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span>{message}</span>
    </span>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md bg-rose-700 px-3 py-1 text-[11px] font-medium text-white hover:bg-rose-800 cursor-pointer"
      >
        Thử lại
      </button>
    )}
  </div>
);
