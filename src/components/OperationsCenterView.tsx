import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCopy,
  Download,
  GitBranch,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type {
  HubStore,
  Lang,
  OpsDashboardResponse,
  OpsIncident,
  OwnerFinalizationAction,
  OwnerFinalizationRecord,
  ProjectSetupChecklist,
  RoleId,
} from '../types.ts';
import {
  confirmOwnerFinalization,
  dispatchOpsAgentTask,
  fetchOperationalExport,
  fetchOpsOverview,
  fetchOwnerFinalization,
  fetchProjectSetupChecklist,
  investigateProjectVercel404,
  runOpsHealthCheck,
  transitionOpsIncident,
  updateOpsHealthMonitorConfig,
} from '../api.ts';
import { formatDateTime } from '../i18n.ts';

interface OperationsCenterViewProps {
  store: HubStore;
  lang: Lang;
  role: RoleId;
  onRefresh: () => Promise<void>;
  onOpenProject: (projectId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type OpsTab = 'overview' | 'owner_9' | 'health' | 'agents' | 'pilot' | 'sync';

const FRESHNESS_STYLE: Record<string, { label: string; cls: string }> = {
  fresh: { label: 'Mới (<24h)', cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900' },
  aging: { label: 'Khá cũ (1-7d)', cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900' },
  stale: { label: 'Cũ (>7d)', cls: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900' },
  missing: { label: 'Chưa xác minh', cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700' },
};

const DIM_BADGE = (status: string) => {
  if (status === 'VERIFIED') return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300';
  if (status === 'PARTIAL' || status === 'CONFIGURED' || status === 'DETECTED') return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300';
  if (status === 'FAILED') return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';
  if (status === 'NOT_APPLICABLE' || status === 'NOT_REQUIRED') return 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400';
  return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
};

export const OperationsCenterView: React.FC<OperationsCenterViewProps> = ({
  store,
  lang,
  onRefresh,
  onOpenProject,
  onNotify,
}) => {
  const [tab, setTab] = useState<OpsTab>('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<OpsDashboardResponse | null>(null);
  const [finalization, setFinalization] = useState<OwnerFinalizationRecord[]>([]);
  const [decisionMap, setDecisionMap] = useState<Record<string, OwnerFinalizationAction>>({});
  const [dryRun, setDryRun] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filterMode, setFilterMode] = useState<'active' | 'all' | 'issues' | 'deferred'>('active');
  const [checklistProjectId, setChecklistProjectId] = useState('TIM001');
  const [checklist, setChecklist] = useState<ProjectSetupChecklist | null>(null);
  const [nexoDiag, setNexoDiag] = useState<string | null>(null);
  const [intervalInput, setIntervalInput] = useState(30);
  const [taskAgentId, setTaskAgentId] = useState('agent-11');
  const [taskProjectCode, setTaskProjectCode] = useState('TIM001');
  const [taskTitle, setTaskTitle] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, fin] = await Promise.all([fetchOpsOverview(), fetchOwnerFinalization()]);
      setDashboard(ov);
      setFinalization(fin.records);
      setIntervalInput(ov.healthMonitor.pollingIntervalMinutes || 30);
      setDecisionMap((prev) => {
        const next: Record<string, OwnerFinalizationAction> = { ...prev };
        for (const r of fin.records) {
          if (!next[r.projectCode]) next[r.projectCode] = r.recommendedAction;
        }
        return next;
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không tải được dữ liệu vận hành V3.6', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  const loadChecklist = useCallback(
    async (projectKey: string) => {
      try {
        const res = await fetchProjectSetupChecklist(projectKey);
        setChecklist(res.checklist);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Không tải được checklist thiết lập', 'error');
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (tab === 'pilot') {
      void loadChecklist(checklistProjectId);
    }
  }, [tab, checklistProjectId, loadChecklist]);

  const visibleProjects = useMemo(() => {
    const list = dashboard?.projects || [];
    if (filterMode === 'active') return list.filter((p) => p.registryClass === 'active');
    if (filterMode === 'issues') return list.filter((p) => p.blockers.length > 0 || p.openIncidentsCount > 0 || p.shaMismatch);
    if (filterMode === 'deferred') return list.filter((p) => p.ownerDecision === 'deferred' || p.platformPreference === 'pro_preserved');
    return list;
  }, [dashboard, filterMode]);

  const handleConfirmAllFinalization = async () => {
    if (!finalization.length) return;
    setBusy(true);
    try {
      const decisions = finalization.map((r) => ({
        projectCode: r.projectCode,
        action: decisionMap[r.projectCode] || r.recommendedAction,
        confirmPermanentNoSource: (decisionMap[r.projectCode] || r.recommendedAction) === 'no_source',
      }));
      const res = await confirmOwnerFinalization({ dryRun, decisions });
      if (dryRun) {
        onNotify(res.message || `[Dry-run · chưa ghi] Sẵn sàng chốt ${res.plannedCount ?? decisions.length} hồ sơ.`);
      } else {
        onNotify(`[Đã lưu] Đã chốt ${res.appliedCount ?? 0} hồ sơ Owner (bảo toàn Pro & ${res.auditEntriesTotal ?? 0} audit log).`);
        await Promise.all([loadData(), onRefresh()]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Chốt quyết định Owner thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleHealthCheck = async (probeLive: boolean) => {
    setBusy(true);
    try {
      const res = await runOpsHealthCheck({ probeLive, dryRun, force: true });
      onNotify(
        `${dryRun ? '[Dry-run · chưa ghi] ' : ''}Đã kiểm tra ${res.checkedCount} dự án active · OK: ${res.healthyCount} · Cảnh báo: ${res.degradedCount} · Sự cố mới: ${res.newIncidentsCount}.`,
        res.degradedCount > 0 ? 'error' : 'info'
      );
      if (!dryRun) await Promise.all([loadData(), onRefresh()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Kiểm tra sức khỏe thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePause = async () => {
    if (!dashboard) return;
    setBusy(true);
    try {
      await updateOpsHealthMonitorConfig({
        paused: !dashboard.healthMonitor.paused,
        pollingIntervalMinutes: intervalInput,
      });
      onNotify(!dashboard.healthMonitor.paused ? 'Đã tạm dừng giám sát sức khỏe.' : 'Đã tiếp tục giám sát sức khỏe.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cập nhật cấu hình giám sát thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleIncidentAction = async (inc: OpsIncident, payload: { approve?: boolean; nextStage?: OpsIncident['stage']; resolve?: boolean }) => {
    setBusy(true);
    try {
      await transitionOpsIncident(inc.id, payload);
      onNotify(`Đã cập nhật sự cố ${inc.projectCode}.`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không chuyển được trạng thái sự cố', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchAgent = async () => {
    setBusy(true);
    try {
      const res = await dispatchOpsAgentTask(taskAgentId, {
        projectId: taskProjectCode,
        taskTitle: taskTitle.trim() || undefined,
      });
      onNotify(`Đã ghi nhận đề xuất từ vai trò logic ${res.task.agentCode} (${res.task.projectCode || 'portfolio'}).`);
      setTaskTitle('');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể ghi nhận tác vụ AI', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleInvestigateNexo404 = async () => {
    const nexo = store.projects.find((p) => !p.isDeleted && p.code === 'TIM005');
    if (!nexo) return;
    setBusy(true);
    try {
      const res = await investigateProjectVercel404(nexo.id);
      const msg = `[${res.causeCode}] ${res.diagnosis} ${res.remediation}`;
      setNexoDiag(msg);
      onNotify(msg, res.matchedElsewhere ? 'info' : 'error');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Điều tra Vercel 404 thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await fetchOperationalExport();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tth-v360-operations-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Đã xuất báo cáo vận hành V3.6.0 (.json).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xuất báo cáo JSON thất bại', 'error');
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => onNotify(`Đã sao chép ${label}.`),
      () => onNotify('Không sao chép được vào clipboard.', 'error')
    );
  };

  if (loading && !dashboard) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        Đang tải Trung tâm Vận hành Tự chủ V3.6.0...
      </div>
    );
  }

  const s = dashboard?.portfolioSummary;
  const pending9 = finalization.filter((r) => r.currentDecision === 'pending').length;

  return (
    <div className="space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            Trung tâm Vận hành Tự chủ · V{dashboard?.schemaVersion || '3.6.0'}
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Phân biệt rõ <strong>Xác minh liên kết</strong> và <strong>Sẵn sàng vận hành 7 chiều</strong>. Chỉ hiển thị bằng chứng thực tế — không tự đánh dấu Production Ready khi thiếu dữ liệu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
            <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} className="accent-blue-700" />
            <span className="font-medium">{dryRun ? 'Dry-run (chưa ghi)' : 'Áp dụng thật'}</span>
          </label>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất JSON V3.6
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {s && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: 'Danh mục chuẩn', value: `${s.totalProjects}`, sub: `${s.activeProjects} active · ${s.consolidatedPro} Pro` },
            { label: 'Liên kết đã xác minh', value: `${s.verifiedLinks}/${s.eligibleLinks}`, sub: `${s.notRequiredLinks} không bắt buộc` },
            { label: 'Nghiệm thu 7/7 chiều', value: `${s.fullOperational7of7}/${s.activeProjects}`, sub: 'Không tính nhầm link match' },
            { label: 'Checkpoint Owner', value: `${pending9}`, sub: `${s.deferredProjects} đã tạm hoãn` },
            { label: 'Sự cố đang mở', value: `${s.openIncidents}`, sub: `Tự động gộp trùng` },
            { label: 'Audit log bảo toàn', value: `${s.auditEntriesPreserved}`, sub: 'Không reset dữ liệu' },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{k.label}</p>
              <p className="text-lg font-semibold font-mono text-slate-900 dark:text-white mt-0.5">{k.value}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">{k.sub}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {[
          { id: 'overview' as OpsTab, label: 'Tổng quan vận hành', icon: Activity },
          { id: 'owner_9' as OpsTab, label: `Chốt Owner (${pending9}/${finalization.length})`, icon: UserCheck },
          { id: 'health' as OpsTab, label: `Giám sát & Sự cố (${s?.openIncidents ?? 0})`, icon: AlertTriangle },
          { id: 'agents' as OpsTab, label: '18 Vai trò AI', icon: Bot },
          { id: 'pilot' as OpsTab, label: 'Pilot TIM001 & Setup', icon: Wrench },
          { id: 'sync' as OpsTab, label: 'Đồng bộ & Chính sách', icon: GitBranch },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                tab === t.id
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OPERATIONS OVERVIEW */}
      {tab === 'overview' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'active', label: `Active (${dashboard?.portfolioSummary.activeProjects || 0})` },
                { id: 'issues', label: 'Có điểm nghẽn' },
                { id: 'deferred', label: 'Tạm hoãn & Pro bảo toàn' },
                { id: 'all', label: `Tất cả (${dashboard?.portfolioSummary.totalProjects || 0})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id as typeof filterMode)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    filterMode === f.id
                      ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500 font-mono">
              Cập nhật: {dashboard?.generatedAt ? formatDateTime(dashboard.generatedAt, lang) : '—'}
            </span>
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Dự án</th>
                  <th className="py-2 px-2">GitHub / Branch / SHA / CI</th>
                  <th className="py-2 px-2">Vercel / Domain / SHA</th>
                  <th className="py-2 px-2">7 chiều</th>
                  <th className="py-2 px-2">Độ tươi bằng chứng</th>
                  <th className="py-2 pl-2">Điểm nghẽn & Bước tiếp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleProjects.map((p) => {
                  const fr = FRESHNESS_STYLE[p.evidenceFreshness] || FRESHNESS_STYLE.missing;
                  return (
                    <tr key={p.projectId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 align-top">
                        <button
                          type="button"
                          onClick={() => onOpenProject(p.projectId)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">{p.projectCode}</div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">{p.projectName}</div>
                        </button>
                        {p.inheritedFrom && (
                          <div className="text-[10px] text-violet-700 dark:text-violet-400">Kế thừa: {p.inheritedFrom}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 align-top font-mono text-[10px] space-y-0.5">
                        <div className="text-slate-800 dark:text-slate-200">{p.repoFullName || '—'}</div>
                        <div className="text-slate-500">
                          {p.branch} · {p.latestCommitSha ? p.latestCommitSha.slice(0, 7) : 'no-sha'} · CI: {p.ciStatus}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 align-top font-mono text-[10px] space-y-0.5">
                        <div className="text-slate-800 dark:text-slate-200">{p.vercelProjectName || '—'}</div>
                        <div className="text-slate-500">
                          {p.domain || '—'} · {p.vercelDeploymentSha ? p.vercelDeploymentSha.slice(0, 7) : 'no-sha'}
                          {p.shaMismatch ? <span className="text-rose-600 font-semibold"> LỆCH SHA</span> : null}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 align-top">
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {p.verifiedApplicableDimensions}/{p.applicableDimensions} ({p.applicableReadinessPct}%)
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1 text-[9px] font-mono">
                          {[
                            ['R', p.matrix.repository.status],
                            ['D', p.matrix.deployment.status],
                            ['RT', p.matrix.runtime.status],
                            ['DB', p.matrix.database.status],
                            ['AU', p.matrix.authentication.status],
                            ['CI', p.matrix.ci.status],
                            ['CM', p.matrix.commercialReadiness.status],
                          ].map(([k, st]) => (
                            <span key={k} className={`px-1 rounded ${DIM_BADGE(st)}`} title={`${k}: ${st}`}>
                              {k}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 align-top">
                        <span className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-medium ${fr.cls}`}>
                          {fr.label}
                        </span>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {p.lastVerifiedAt ? formatDateTime(p.lastVerifiedAt, lang) : 'Chưa có'}
                        </div>
                      </td>
                      <td className="py-2.5 pl-2 align-top text-[10px] max-w-[260px] space-y-0.5">
                        {p.blockers[0] && <p className="text-rose-700 dark:text-rose-400 truncate" title={p.blockers.join('; ')}>{p.blockers[0]}</p>}
                        {p.nextActions[0] && <p className="text-slate-600 dark:text-slate-300 truncate" title={p.nextActions.join('; ')}>→ {p.nextActions[0]}</p>}
                        {!p.blockers[0] && !p.nextActions[0] && <p className="text-emerald-700 dark:text-emerald-400">Không có điểm nghẽn nổi bật.</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile compact cards */}
          <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {visibleProjects.map((p) => {
              const fr = FRESHNESS_STYLE[p.evidenceFreshness] || FRESHNESS_STYLE.missing;
              return (
                <div key={`m-${p.projectId}`} className="py-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <button type="button" onClick={() => onOpenProject(p.projectId)} className="text-left cursor-pointer">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{p.projectCode}</span> · {p.projectName}
                    </button>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] shrink-0 ${fr.cls}`}>{fr.label}</span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">
                    GH: {p.repoFullName || '—'} · CI: {p.ciStatus} · VC: {p.vercelProjectName || '—'}
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-mono font-medium">
                      Áp dụng: {p.verifiedApplicableDimensions}/{p.applicableDimensions} ({p.applicableReadinessPct}%)
                    </span>
                    <span className="text-slate-500">DB: {p.databaseProvider}</span>
                  </div>
                  {p.blockers[0] && <p className="text-[10px] text-rose-700 dark:text-rose-400">{p.blockers[0]}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: OWNER CHECKPOINT FINALIZATION (9 RECORDS) */}
      {tab === 'owner_9' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Chốt 9 Hồ sơ Checkpoint Owner còn lại
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Khuyến nghị bảo toàn độc lập cho <strong>TIM016/TIM018</strong> (không tự hợp nhất bản consumer) và tạm hoãn kết nối cho <strong>TIM007, TIM013, TIM027, TIM033, TIM034, TIM036, TIM037</strong> (không đánh dấu vĩnh viễn mất mã nguồn).
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleConfirmAllFinalization()}
              disabled={busy || finalization.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-50 cursor-pointer shrink-0"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {dryRun ? 'Xem trước chốt (Dry-run)' : 'Xác nhận 1 chạm các quyết định'}
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
            {finalization.map((r) => (
              <div key={r.projectCode} className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">{r.projectCode}</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{r.projectName}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                      r.group === 'pro_preservation'
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    }`}>
                      {r.recommendedLabelVi}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      Hiện tại: {r.currentDecision}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">{r.rationaleVi}</p>
                  {r.preservedIdentities.length > 0 && (
                    <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                      Bảo toàn riêng: {r.preservedIdentities.join(' · ')}
                    </p>
                  )}
                </div>
                <select
                  value={decisionMap[r.projectCode] || r.recommendedAction}
                  onChange={(e) =>
                    setDecisionMap((prev) => ({
                      ...prev,
                      [r.projectCode]: e.target.value as OwnerFinalizationAction,
                    }))
                  }
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] shrink-0"
                >
                  {r.group === 'pro_preservation' ? (
                    <>
                      <option value="independent_preservation">Bảo toàn độc lập (Khuyến nghị)</option>
                      <option value="deferred">Tạm hoãn kết nối</option>
                      <option value="pending">Giữ chờ rà soát</option>
                    </>
                  ) : (
                    <>
                      <option value="deferred">Tạm hoãn kết nối (Khuyến nghị)</option>
                      <option value="pending">Từ chối khuyến nghị / giữ chờ</option>
                      <option value="no_source">Xác nhận tường minh chưa có mã nguồn</option>
                    </>
                  )}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: HEALTH MONITORING & INCIDENTS */}
      {tab === 'health' && dashboard && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Giám sát sức khỏe & Hàng đợi chống chạy trùng
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">{dashboard.healthMonitor.serverlessNote}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={intervalInput}
                  onChange={(e) => setIntervalInput(Math.max(5, Number(e.target.value) || 30))}
                  className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 font-mono text-[11px]"
                />
                <span className="text-[11px] text-slate-500">phút</span>
                <button
                  type="button"
                  onClick={() => void handleTogglePause()}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium cursor-pointer"
                >
                  {dashboard.healthMonitor.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {dashboard.healthMonitor.paused ? 'Tiếp tục' : 'Tạm dừng'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleHealthCheck(false)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200 font-medium cursor-pointer"
                >
                  Kiểm tra nhanh
                </button>
                <button
                  type="button"
                  onClick={() => void handleHealthCheck(true)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                >
                  Probe URL live
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
              <span>Trạng thái: <strong>{dashboard.healthMonitor.paused ? 'TẠM DỪNG' : dashboard.healthMonitor.lastRunStatus.toUpperCase()}</strong></span>
              <span>Lần chạy gần nhất: <strong>{dashboard.healthMonitor.lastRunAt ? formatDateTime(dashboard.healthMonitor.lastRunAt, lang) : 'Chưa chạy'}</strong></span>
              <span>Số dự án: <strong>{dashboard.healthMonitor.lastRunCheckedCount}</strong></span>
              <span>Độ trễ: <strong>{dashboard.healthMonitor.lastRunDurationMs ?? 0}ms</strong></span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Sự cố & Quy trình Sửa lỗi (DETECT → DIAGNOSE → PROPOSE → REVIEW → EXECUTE → VERIFY → REPORT)
            </h3>
            {dashboard.incidents.length === 0 ? (
              <p className="text-[11px] text-slate-500 py-4 text-center">
                Chưa có sự cố mở nào được ghi nhận. Khi kiểm tra sức khỏe phát hiện lỗi, hệ thống sẽ tự gộp trùng và sinh đề xuất AIS prompt.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {dashboard.incidents.map((inc) => (
                  <div key={inc.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">{inc.projectCode}</span>
                        <span className="font-medium">{inc.title}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">
                          {inc.stage}
                        </span>
                        <span className="text-[10px] text-slate-500">Lặp lại: {inc.occurrences}x</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText(inc.aisPrompt, `AIS prompt ${inc.projectCode}`)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer"
                        >
                          <ClipboardCopy className="w-3 h-3" />
                          Copy AIS prompt
                        </button>
                        {!inc.ownerApproved && inc.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => void handleIncidentAction(inc, { approve: true })}
                            disabled={busy}
                            className="px-2 py-1 rounded bg-amber-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Duyệt (REVIEW)
                          </button>
                        )}
                        {inc.ownerApproved && inc.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => void handleIncidentAction(inc, { resolve: true })}
                            disabled={busy}
                            className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Đánh dấu đã xác minh
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{inc.diagnosis}</p>
                    <p className="text-[11px] text-blue-800 dark:text-blue-300">Đề xuất: {inc.repairProposal}</p>
                    <p className="text-[10px] text-slate-500 italic">{inc.executionHonestyNote}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: 18 LOGICAL AI AGENT ROLES */}
      {tab === 'agents' && dashboard && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-3 text-[11px] text-amber-900 dark:text-amber-200">
            <strong>Trung thực kiến trúc:</strong> 18 vai trò AI dưới đây là <strong>vai trò logic</strong> có phạm vi quyền và nhật ký kiểm toán riêng — không phải 18 tiến trình chạy nền độc lập khi chưa cấu hình worker/cron.
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2">
            <select
              value={taskAgentId}
              onChange={(e) => setTaskAgentId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px]"
            >
              {dashboard.agentRoles.map((a) => (
                <option key={a.id} value={a.id}>
                  {String(a.index).padStart(2, '0')}. {a.nameVi} ({a.code})
                </option>
              ))}
            </select>
            <select
              value={taskProjectCode}
              onChange={(e) => setTaskProjectCode(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-mono"
            >
              {dashboard.projects.filter((p) => p.registryClass === 'active').map((p) => (
                <option key={p.projectId} value={p.projectCode}>
                  {p.projectCode} · {p.projectName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Nội dung rà soát (không nhập secret)..."
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-[11px]"
            />
            <button
              type="button"
              onClick={() => void handleDispatchAgent()}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
            >
              Ghi đề xuất tác vụ
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {dashboard.agentRoles.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    <span className="font-mono text-slate-400 mr-1">{String(a.index).padStart(2, '0')}</span>
                    {a.nameVi}
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {a.code} · logic
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{a.descriptionVi}</p>
                <p className="text-[10px] font-mono text-slate-500">Quyền: {a.permissionScope}</p>
                <p className="text-[10px] text-amber-700 dark:text-amber-400">
                  Cần duyệt: {a.approvalRequiredFor.join(', ')}
                </p>
              </div>
            ))}
          </div>

          {dashboard.recentAgentTasks.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-semibold text-slate-900 dark:text-white">Lịch sử đề xuất gần đây</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {dashboard.recentAgentTasks.slice(0, 10).map((t) => (
                  <div key={t.id} className="py-2 flex flex-wrap justify-between gap-2 text-[11px]">
                    <span>
                      <strong className="font-mono">{t.agentCode}</strong> · {t.projectCode || 'portfolio'} — {t.taskTitle}
                    </span>
                    <span className="text-slate-400 font-mono">{formatDateTime(t.createdAt, lang)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CUSTOMER ZERO TIM001 PILOT & ONE-TIME SETUP */}
      {tab === 'pilot' && dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pilot Customer Zero: TIM001 ({dashboard.tim001Pilot.verifiedDimensions}/7 chiều)
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                Thương mại: TẮT
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {dashboard.tim001Pilot.priorities.map((pr) => (
                <div key={pr.id} className="py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{pr.labelVi}</span>
                    <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${DIM_BADGE(pr.status)}`}>
                      {pr.status}
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-slate-500">{pr.evidence}</p>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400">→ {pr.nextAction}</p>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-rose-800 dark:text-rose-300">Điều tra NEXO ONE (TIM005) HTTP 404</strong>
                <button
                  type="button"
                  onClick={() => void handleInvestigateNexo404()}
                  disabled={busy}
                  className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                >
                  Điều tra chỉ đọc
                </button>
              </div>
              <p className="text-[11px] text-slate-700 dark:text-slate-300">
                {nexoDiag || `${dashboard.tim001Pilot.nexoOne404Summary.diagnosis} ${dashboard.tim001Pilot.nexoOne404Summary.remediation}`}
              </p>
              <p className="text-[10px] text-emerald-700 dark:text-emerald-400">
                Không ghi đè mapping đã xác minh của TIM005.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                One-Time Setup Checklist (Code First → Services Last)
              </h2>
              <select
                value={checklistProjectId}
                onChange={(e) => setChecklistProjectId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-mono"
              >
                {dashboard.projects.map((p) => (
                  <option key={p.projectId} value={p.projectCode}>
                    {p.projectCode} · {p.projectName}
                  </option>
                ))}
              </select>
            </div>
            {checklist && (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {checklist.items.map((it) => (
                    <div key={it.provider} className="py-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900 dark:text-white">{it.label}</span>
                        <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                          it.status === 'verified'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : it.status === 'approval_required'
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}>
                          {it.status}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500">{it.note}</p>
                      <p className="text-[10px] text-blue-700 dark:text-blue-400">→ {it.ownerAction}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      Template biến môi trường thiếu (không chứa secret)
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(checklist.envTemplateSnippet, 'template biến môi trường')}
                      className="text-[10px] text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Sao chép
                    </button>
                  </div>
                  <pre className="text-[10px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {checklist.envTemplateSnippet}
                  </pre>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: SYNC GOVERNANCE & APPROVAL POLICY */}
      {tab === 'sync' && dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Đồng bộ GitHub – AIS – Vercel
            </h2>
            <div className="space-y-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
              <p>Nguồn chuẩn: <strong>{dashboard.syncGovernance.canonicalSource}</strong> ({dashboard.syncGovernance.canonicalBranch})</p>
              <p>GitHub SHA: <strong>{dashboard.syncGovernance.latestKnownMainSha?.slice(0, 7) || 'chưa đọc live'}</strong></p>
              <p>Vercel SHA: <strong>{dashboard.syncGovernance.productionDeploymentSha?.slice(0, 7) || 'chưa đọc live'}</strong></p>
              <p>Rollback: <strong>{dashboard.syncGovernance.rollbackReference}</strong></p>
              <p>Kiểm tra PR mở: <strong>{dashboard.syncGovernance.openPrCheckStatus}</strong></p>
            </div>
            <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
              {dashboard.syncGovernance.syncStepsVi.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Chính sách Bảo mật & Phê duyệt Owner
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {dashboard.approvalPolicies.map((pol) => (
                <div key={pol.id} className="py-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{pol.labelVi}</p>
                    <p className="text-[10px] text-slate-500">{pol.noteVi}</p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 flex items-center gap-1 ${
                    pol.mode === 'auto_permitted'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  }`}>
                    {pol.mode === 'owner_approval_required' ? <ShieldAlert className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                    {pol.mode === 'auto_permitted' ? 'Tự động (rủi ro thấp)' : 'Cần Owner duyệt'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
