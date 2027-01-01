import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Plus,
  ShieldAlert,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { ConnectionCenterReport, Lang, ModuleId, Project } from '../types.ts';
import {
  fetchAdaptersStatus,
  fetchOrchestratorOverview,
  fetchV38ConnectionCenter,
  type ExternalAdapterStatus,
  type OrchestratorPortfolioSummary,
  type StoreResponse,
} from '../api.ts';
import { READINESS_LABELS, tr } from '../i18n.ts';
import { NAV_GROUPS_10, type NavGroupId } from '../navigation.ts';
import { CenterCard, StatusSummary } from './ui/HubUiKit.tsx';

interface OverviewViewProps {
  store: StoreResponse;
  lang: Lang;
  geminiConfigured: boolean;
  onNavigate: (module: ModuleId) => void;
  onOpenProject: (project: Project) => void;
  onNewProject: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  store,
  lang,
  onNavigate,
  onNewProject,
}) => {
  const [quickIdea, setQuickIdea] = useState('');
  const [adapters, setAdapters] = useState<ExternalAdapterStatus[]>([]);
  const [connCenter, setConnCenter] = useState<ConnectionCenterReport | null>(null);
  const [orchSummary, setOrchSummary] = useState<OrchestratorPortfolioSummary | null>(null);

  useEffect(() => {
    let active = true;
    fetchAdaptersStatus()
      .then((res) => {
        if (active) setAdapters(res.adapters);
      })
      .catch(() => {});
    fetchV38ConnectionCenter()
      .then((res) => {
        if (active) setConnCenter(res);
      })
      .catch(() => {});
    fetchOrchestratorOverview()
      .then((res) => {
        if (active) setOrchSummary(res.summary);
      })
      .catch(() => {});
    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/v39/orchestrator/stream');
      const applySummary = (ev: Event) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as { summary?: OrchestratorPortfolioSummary };
          if (active && parsed.summary) setOrchSummary(parsed.summary);
        } catch {
          // ignore malformed event
        }
      };
      es.addEventListener('init', applySummary);
      es.addEventListener('run:created', applySummary);
      es.addEventListener('run:updated', applySummary);
    }
    return () => {
      active = false;
      es?.close();
    };
  }, []);

  const activeProjects = useMemo(
    () => store.projects.filter((p) => !p.isDeleted),
    [store.projects]
  );

  const pendingApprovals = useMemo(
    () => store.approvals.filter((a) => a.status === 'pending'),
    [store.approvals]
  );

  const pendingGates = useMemo(
    () => store.approvalGates.filter((g) => g.status === 'pending'),
    [store.approvalGates]
  );

  const pendingCheckpoints = useMemo(
    () =>
      store.checkpoints.filter(
        (c) => c.status === 'awaiting_authentication' || c.status === 'awaiting_approval'
      ),
    [store.checkpoints]
  );

  const adapterCounts = useMemo(() => {
    const out = { connected: 0, configured: 0, manual: 0, error: 0, missing: 0 };
    for (const a of adapters) {
      if (a.state === 'CONNECTED') out.connected++;
      else if (a.state === 'CONFIGURED') out.configured++;
      else if (a.state === 'MANUAL_HANDOFF') out.manual++;
      else if (a.state === 'ERROR') out.error++;
      else out.missing++;
    }
    return out;
  }, [adapters]);

  const missingEnvCount = useMemo(
    () => store.envVars.filter((e) => e.status === 'missing').length,
    [store.envVars]
  );

  const sysAdaptersConnected =
    connCenter?.metricsComparison.systemAdaptersConnected ??
    adapterCounts.connected + adapterCounts.configured;
  const sysAdaptersTotal = connCenter?.metricsComparison.systemAdaptersTotal ?? 9;
  const activePortfolioCount =
    connCenter?.metricsComparison.activeProjectsCount ?? activeProjects.length;
  const totalApprovalPending = pendingApprovals.length + pendingGates.length;

  const avgReadiness = useMemo(() => {
    if (connCenter?.metricsComparison.activeOnlyOperationalReadinessPct != null) {
      return connCenter.metricsComparison.activeOnlyOperationalReadinessPct;
    }
    if (!activeProjects.length) return 0;
    const total = activeProjects.reduce((acc, p) => {
      const score =
        p.readiness.reduce((s, item) => s + READINESS_LABELS[item.stage].score, 0) /
        Math.max(1, p.readiness.length);
      return acc + score;
    }, 0);
    return Math.round(total / activeProjects.length);
  }, [connCenter, activeProjects]);

  const criticalAlerts = useMemo(() => {
    const items: Array<{ id: string; text: string; tone: 'rose' | 'amber'; target: ModuleId }> = [];
    if (store.runtime?.productionFailClosed) {
      items.push({
        id: 'fail-closed',
        text: tr(
          lang,
          'Production đang ở chế độ fail-closed — cần xác minh kết nối Supabase PostgreSQL.',
          'Production is in fail-closed mode — verify Supabase PostgreSQL connection.'
        ),
        tone: 'rose',
        target: 'database',
      });
    }
    if (adapterCounts.error > 0) {
      items.push({
        id: 'adapter-err',
        text: tr(
          lang,
          `${adapterCounts.error} kết nối hệ thống báo lỗi — kiểm tra tại Trung tâm hạ tầng.`,
          `${adapterCounts.error} system adapter(s) reported errors — inspect in Infrastructure Center.`
        ),
        tone: 'rose',
        target: 'services',
      });
    }
    if (pendingCheckpoints.length > 0) {
      items.push({
        id: 'checkpoints',
        text: tr(
          lang,
          `${pendingCheckpoints.length} điểm xác thực/phê duyệt cấu hình thủ công đang chờ TIM.`,
          `${pendingCheckpoints.length} manual configuration checkpoint(s) awaiting TIM.`
        ),
        tone: 'amber',
        target: 'auto_config',
      });
    }
    if (missingEnvCount > 0) {
      items.push({
        id: 'missing-env',
        text: tr(
          lang,
          `${missingEnvCount} biến môi trường chưa cấu hình.`,
          `${missingEnvCount} environment variable(s) missing.`
        ),
        tone: 'amber',
        target: 'env_vars',
      });
    }
    return items;
  }, [store.runtime?.productionFailClosed, adapterCounts.error, pendingCheckpoints.length, missingEnvCount, lang]);

  const getCenterMeta = (groupId: NavGroupId) => {
    switch (groupId) {
      case 'executive':
        return {
          metricLabel: tr(lang, 'Chờ duyệt', 'Pending'),
          metricValue: totalApprovalPending,
          badgeText: totalApprovalPending > 0 ? `${totalApprovalPending} GATE` : 'OK',
          badgeTone: (totalApprovalPending > 0 ? 'amber' : 'emerald') as 'amber' | 'emerald',
        };
      case 'ai':
        return {
          metricLabel: tr(lang, 'Tác nhân AI', 'AI Agents'),
          metricValue: store.factoryAgents.length,
          badgeText: 'One Cmd',
          badgeTone: 'navy' as const,
        };
      case 'projects':
        return {
          metricLabel: tr(lang, 'Hồ sơ / Active', 'Records / Active'),
          metricValue: `${activeProjects.length} / ${activePortfolioCount}`,
          badgeText: `${avgReadiness}%`,
          badgeTone: 'navy' as const,
        };
      case 'dev':
        return {
          metricLabel: tr(lang, 'Repo / Kiểm thử', 'Repos / Tests'),
          metricValue: `${store.repositories.length}`,
          badgeText: 'CI/CD',
          badgeTone: 'slate' as const,
        };
      case 'infra':
        return {
          metricLabel: tr(lang, 'Kết nối', 'Adapters'),
          metricValue: `${sysAdaptersConnected}/${sysAdaptersTotal}`,
          badgeText: pendingCheckpoints.length > 0 ? `${pendingCheckpoints.length} chờ` : 'LAB+DB',
          badgeTone: (pendingCheckpoints.length > 0 ? 'amber' : 'emerald') as 'amber' | 'emerald',
        };
      case 'resources':
        return {
          metricLabel: tr(lang, 'Dịch vụ', 'Services'),
          metricValue: store.services.length,
          badgeText: 'Cleanup',
          badgeTone: 'navy' as const,
        };
      case 'ops':
        return {
          metricLabel: tr(lang, 'Nhật ký', 'Audit logs'),
          metricValue: store.auditLogs.length,
          badgeText: 'LIVE',
          badgeTone: 'emerald' as const,
        };
      case 'media':
        return {
          metricLabel: tr(lang, 'Phân hệ', 'Module'),
          metricValue: 'SOCIVI',
          badgeText: 'AI Media',
          badgeTone: 'slate' as const,
        };
      case 'knowledge':
        return {
          metricLabel: tr(lang, 'Tài liệu', 'Docs'),
          metricValue: store.knowledgeBase.length,
          badgeText: 'Drive',
          badgeTone: 'slate' as const,
        };
      case 'admin':
        return {
          metricLabel: tr(lang, 'Bảo mật', 'Security'),
          metricValue: 'RBAC',
          badgeText: 'Strict',
          badgeTone: 'emerald' as const,
        };
    }
  };

  const handleQuickLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickIdea.trim()) {
      try {
        sessionStorage.setItem('tim-factory-draft', quickIdea.trim());
      } catch {
        // ignore
      }
    }
    onNavigate('factory');
  };

  return (
    <div className="space-y-4">
      {/* 1. Prominent One Command Executive Header */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0B1E3B]">
        <img
          src="/src/assets/images/tim_og_thumbnail_1798277168545.webp"
          alt="TIM TECH HUB"
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0B1E3B]/95 via-[#0B1E3B]/85 to-[#0B1E3B]/60"
        />
        <div className="relative px-4 py-3.5 sm:px-5 sm:py-4 space-y-2.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/logo.svg"
                alt="TIM TECH HUB"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl border border-white/20 shadow shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-blue-200 truncate">
                  {store.runtime?.appMode === 'production'
                    ? store.runtime?.persistenceMode === 'supabase_postgres' && store.runtime?.dbReady
                      ? tr(lang, 'Production · Supabase chính · Neon LAB độc lập', 'Production · Supabase Primary · Neon LAB Isolated')
                      : tr(lang, 'Production · Fail-Closed · Chờ xác minh DB', 'Production · Fail-Closed · DB Pending')
                    : tr(lang, 'Chế độ trải nghiệm · Dữ liệu cô lập an toàn', 'Experience Mode · Safely Isolated Data')}
                </p>
                <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-white">
                  {`TIM TECH HUB V${store.runtime?.schemaVersion || '4.0.0'} · Arcade Dashboard`}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={onNewProject}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {tr(lang, 'Dự án mới', 'New Project')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wizard')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300/30 bg-blue-600/85 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-600 whitespace-nowrap cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {tr(lang, 'One-Time Setup', 'One-Time Setup')}
              </button>
            </div>
          </div>

          <form onSubmit={handleQuickLaunch} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Sparkles className="w-4 h-4 text-blue-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={quickIdea}
                onChange={(e) => setQuickIdea(e.target.value)}
                placeholder={tr(
                  lang,
                  'One Command: Nhập yêu cầu kiểm toán, nâng cấp hoặc xây dựng dự án...',
                  'One Command: Enter an audit, upgrade, or new project command...'
                )}
                className="w-full rounded-lg border border-white/20 bg-white/10 pl-9 pr-3 py-2.5 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:border-blue-300 focus:bg-white/15"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#0B1E3B] hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              {tr(lang, 'Mở One Command 2.0', 'Open One Command 2.0')}
            </button>
          </form>
        </div>
      </section>

      {/* 2. KPI Summary */}
      <StatusSummary
        columns="grid-cols-2 lg:grid-cols-4"
        items={[
          {
            label: tr(lang, 'Hồ sơ dự án / Active', 'Projects / Active'),
            value: `${activeProjects.length} / ${activePortfolioCount}`,
            hint: tr(lang, `${store.factoryAgents.length} AI Agents sẵn sàng`, `${store.factoryAgents.length} AI Agents ready`),
            onClick: () => onNavigate('portfolio'),
          },
          {
            label: tr(lang, 'Kết nối hệ thống', 'System Adapters'),
            value: `${sysAdaptersConnected}/${sysAdaptersTotal}`,
            hint: tr(lang, `Lỗi: ${adapterCounts.error} · Thủ công: ${adapterCounts.manual}`, `Errors: ${adapterCounts.error} · Manual: ${adapterCounts.manual}`),
            tone: adapterCounts.error > 0 ? 'rose' : 'blue',
            onClick: () => onNavigate('database'),
          },
          {
            label: tr(lang, 'Chờ TIM phê duyệt', 'Pending TIM Approval'),
            value: totalApprovalPending,
            hint: tr(lang, `${pendingApprovals.length} yêu cầu · ${pendingGates.length} cổng`, `${pendingApprovals.length} requests · ${pendingGates.length} gates`),
            tone: totalApprovalPending > 0 ? 'amber' : 'emerald',
            onClick: () => onNavigate('approvals'),
          },
          {
            label: tr(lang, 'Sẵn sàng (Active)', 'Active Readiness'),
            value: `${avgReadiness}%`,
            hint: tr(lang, `${missingEnvCount} biến env còn thiếu`, `${missingEnvCount} missing env vars`),
            tone: avgReadiness >= 80 ? 'emerald' : 'default',
            onClick: () => onNavigate('readiness'),
          },
        ]}
      />

      {/* 2b. Live Orchestrator V3.9.0 Progress Strip (SSE server-push) */}
      {orchSummary && orchSummary.totalRuns > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="font-semibold text-slate-900 dark:text-white">Orchestrator V3.9 Realtime</span>
            <span>Runs: <strong>{orchSummary.totalRuns}</strong></span>
            <span>Đang chạy: <strong>{orchSummary.activeRuns}</strong></span>
            <span>Hoàn tất: <strong>{orchSummary.completedRuns}</strong></span>
            <span>Chờ Owner: <strong>{orchSummary.waitingOwnerRuns}</strong></span>
            <span>Run mới nhất: <strong>{orchSummary.latestProgressPct}%</strong></span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('factory')}
            className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Mở One Command Workspace
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* 3. Critical Alerts & Pending TIM Approvals */}
      {(criticalAlerts.length > 0 || totalApprovalPending > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                {tr(lang, 'Cảnh báo quan trọng', 'Critical Alerts')}
              </h2>
              <span className="font-mono text-[11px] text-slate-400">{criticalAlerts.length}</span>
            </div>
            {criticalAlerts.length === 0 ? (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 py-2">
                {tr(lang, 'Không có cảnh báo nghiêm trọng.', 'No critical alerts.')}
              </p>
            ) : (
              <div className="space-y-1.5">
                {criticalAlerts.slice(0, 4).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => onNavigate(alert.target)}
                    className={`w-full text-left rounded-lg border px-3 py-2 text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                      alert.tone === 'rose'
                        ? 'border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200'
                        : 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                    }`}
                  >
                    <span className="truncate">{alert.text}</span>
                    <ArrowRight className="w-3 h-3 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#0B1E3B] dark:text-blue-400" />
                {tr(lang, 'Phê duyệt đang chờ TIM', 'Pending TIM Approvals')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('approvals')}
                className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {tr(lang, 'Xem tất cả', 'View all')}
              </button>
            </div>
            {totalApprovalPending === 0 ? (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 py-2">
                {tr(lang, 'Tất cả cổng phê duyệt đã hoàn tất.', 'All approval gates cleared.')}
              </p>
            ) : (
              <div className="space-y-1.5">
                {pendingApprovals.slice(0, 2).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onNavigate('approvals')}
                    className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">{a.title}</span>
                    <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 shrink-0 uppercase">{a.riskLevel}</span>
                  </button>
                ))}
                {pendingGates.slice(0, 2).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onNavigate('release_center')}
                    className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">{g.title}</span>
                    <span className="font-mono text-[10px] text-blue-700 dark:text-blue-400 shrink-0">GATE</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4. Exactly 10 Functional Centers (Arcade Card Grid) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {tr(lang, '10 Trung tâm chức năng', '10 Functional Centers')}
          </h2>
          <span className="text-[11px] font-mono text-slate-400">
            {NAV_GROUPS_10.reduce((sum, g) => sum + g.items.length, 0)} {tr(lang, 'phân hệ', 'modules')}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {NAV_GROUPS_10.map((group) => {
            const meta = getCenterMeta(group.id);
            return (
              <CenterCard
                key={group.id}
                indexLabel={group.code}
                title={lang === 'vi' ? group.labelVi : group.labelEn}
                description={lang === 'vi' ? group.descriptionVi : group.descriptionEn}
                icon={group.icon}
                metricLabel={meta.metricLabel}
                metricValue={meta.metricValue}
                badgeText={meta.badgeText}
                badgeTone={meta.badgeTone}
                subItemsCount={group.items.length}
                onClick={() => onNavigate(group.defaultModule)}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
};
