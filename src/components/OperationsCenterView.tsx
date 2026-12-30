import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCircle2,
  ClipboardCopy,
  Download,
  GitBranch,
  ListChecks,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Rocket,
  ScrollText,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type {
  HubStore,
  Lang,
  OneCommandPlan,
  OpsDashboardResponse,
  OpsIncident,
  OwnerFinalizationAction,
  OwnerFinalizationRecord,
  ProjectSetupChecklist,
  RepairIncident,
  RepairPipelineStage,
  RoleId,
  V37OpsOverviewResponse,
} from '../types.ts';
import {
  advanceRepairIncident,
  confirmOwnerFinalization,
  createAgentCollabTask,
  detectRepairIncidents,
  dispatchOpsAgentTask,
  fetchOperationalExport,
  fetchOpsOverview,
  fetchOwnerFinalization,
  fetchProjectSetupChecklist,
  fetchV37OpsOverview,
  handoverAgentCollabTask,
  investigateProjectVercel404,
  resumeRepairJob,
  retryRepairJob,
  runAutomationScheduleNow,
  runOneCommandOps,
  runOpsHealthCheck,
  transitionOpsIncident,
  updateAutomationSchedule,
  updateOpsHealthMonitorConfig,
} from '../api.ts';
import { formatDateTime } from '../i18n.ts';
import { V38CommandPanels } from './V38CommandPanels.tsx';

interface OperationsCenterViewProps {
  store: HubStore;
  lang: Lang;
  role: RoleId;
  onRefresh: () => Promise<void>;
  onOpenProject: (projectId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type OpsTab =
  | 'overview'
  | 'one_command'
  | 'auto_repair'
  | 'jobs_schedules'
  | 'approvals_owner9'
  | 'agents_orch'
  | 'sync_pilot'
  | 'logs_golive'
  | 'v38_setup';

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

const SEV_BADGE = (sev: string) => {
  if (sev === 'critical') return 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800';
  if (sev === 'high') return 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800';
  return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';
};

const SAMPLE_COMMANDS = [
  'Kiểm tra toàn bộ dự án đang hoạt động',
  'Phân tích lỗi BIZBOX',
  'Kiểm tra khả năng Go Live của ROAR Coffee',
  'Rà soát bảo mật NTRIP',
  'Kiểm tra GitHub và Vercel của NEXA',
  'Tạo prompt sửa lỗi cho AIS',
  'Tổng hợp báo cáo vận hành hôm nay',
];

export const OperationsCenterView: React.FC<OperationsCenterViewProps> = ({
  store,
  lang,
  role,
  onRefresh,
  onOpenProject,
  onNotify,
}) => {
  const [tab, setTab] = useState<OpsTab>('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<OpsDashboardResponse | null>(null);
  const [v37, setV37] = useState<V37OpsOverviewResponse | null>(null);
  const [finalization, setFinalization] = useState<OwnerFinalizationRecord[]>([]);
  const [decisionMap, setDecisionMap] = useState<Record<string, OwnerFinalizationAction>>({});
  const [dryRun, setDryRun] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filterMode, setFilterMode] = useState<'active' | 'all' | 'issues' | 'deferred'>('active');

  // V3.6 preserved states
  const [checklistProjectId, setChecklistProjectId] = useState('TIM001');
  const [checklist, setChecklist] = useState<ProjectSetupChecklist | null>(null);
  const [nexoDiag, setNexoDiag] = useState<string | null>(null);
  const [intervalInput, setIntervalInput] = useState(30);
  const [taskAgentId, setTaskAgentId] = useState('agent-11');
  const [taskProjectCode, setTaskProjectCode] = useState('TIM001');
  const [taskTitle, setTaskTitle] = useState('');

  // V3.7 new states
  const [commandInput, setCommandInput] = useState(SAMPLE_COMMANDS[0]);
  const [commandPlan, setCommandPlan] = useState<OneCommandPlan | null>(null);
  const [verifyEvidenceMap, setVerifyEvidenceMap] = useState<Record<string, string>>({});
  const [orchTitle, setOrchTitle] = useState('');
  const [orchAgentId, setOrchAgentId] = useState('agent-09');
  const [orchProjectCode, setOrchProjectCode] = useState('TIM001');
  const [handoverMsgMap, setHandoverMsgMap] = useState<Record<string, string>>({});
  const [handoverToMap, setHandoverToMap] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, fin, v37Data] = await Promise.all([
        fetchOpsOverview(),
        fetchOwnerFinalization(),
        fetchV37OpsOverview(),
      ]);
      setDashboard(ov);
      setV37(v37Data);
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
      onNotify(err instanceof Error ? err.message : 'Không tải được dữ liệu vận hành', 'error');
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
    if (tab === 'sync_pilot') {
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

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => onNotify(`Đã sao chép ${label}.`),
      () => onNotify('Không sao chép được vào clipboard.', 'error')
    );
  };

  // V3.6 handlers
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
      onNotify(`Đã ghi nhận đề xuất từ vai trò logic ${res.task.agentCode}.`);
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
      a.download = `tth-v${v37?.schemaVersion || '3.8.2.1'}-operations-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Đã xuất báo cáo vận hành V${v37?.schemaVersion || '3.8.2.1'} (.json).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xuất báo cáo JSON thất bại', 'error');
    }
  };

  // V3.7 handlers
  const handleRunOneCommand = async (cmdOverride?: string) => {
    const cmd = (cmdOverride ?? commandInput).trim();
    if (!cmd) return;
    setBusy(true);
    try {
      const res = await runOneCommandOps({ command: cmd, dryRun });
      setCommandPlan(res.plan);
      if (cmdOverride) setCommandInput(cmdOverride);
      onNotify(`${dryRun ? '[Dry-run] ' : ''}Đã lập kế hoạch: ${res.plan.intent}${res.plan.resolvedProjectCode ? ` (${res.plan.resolvedProjectCode})` : ''}.`);
      if (!dryRun) await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không xử lý được lệnh điều hành', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDetectRepairs = async () => {
    setBusy(true);
    try {
      const res = await detectRepairIncidents({ dryRun });
      onNotify(
        dryRun
          ? `[Dry-run · chưa ghi] Quét ${res.scannedCount} dự án: phát hiện ${res.detectedCount} dấu hiệu sự cố.`
          : `[Đã lưu] Quét ${res.scannedCount} dự án: ${res.createdCount} mới, ${res.dedupedCount} gộp trùng.`
      );
      if (!dryRun) await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Quét phát hiện sự cố thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceRepair = async (
    inc: RepairIncident,
    nextStage: RepairPipelineStage,
    approve?: boolean
  ) => {
    setBusy(true);
    try {
      const verificationEvidence = nextStage === 'CLOSE' ? (verifyEvidenceMap[inc.id] || '').trim() : undefined;
      await advanceRepairIncident(inc.id, {
        nextStage,
        approve,
        verificationEvidence,
        dryRun,
      });
      onNotify(`${dryRun ? '[Dry-run] ' : ''}${inc.projectCode}: chuyển sang ${nextStage}.`);
      if (!dryRun) await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể chuyển bước sửa lỗi', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    setBusy(true);
    try {
      const res = await retryRepairJob(jobId);
      onNotify(`Đã đặt thử lại (backoff ${res.backoffMs}ms).`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể thử lại tác vụ', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResumeJob = async (jobId: string) => {
    setBusy(true);
    try {
      const res = await resumeRepairJob(jobId);
      onNotify(res.idempotent ? 'Tác vụ đã hoàn tất trước đó (idempotent).' : 'Đã tiếp tục tác vụ từ bước bị gián đoạn.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tiếp tục tác vụ', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCollabTask = async () => {
    if (!orchTitle.trim()) return;
    setBusy(true);
    try {
      const res = await createAgentCollabTask({
        title: orchTitle.trim(),
        agentId: orchAgentId,
        projectId: orchProjectCode,
        dryRun,
      });
      onNotify(`${dryRun ? '[Dry-run] ' : ''}Đã giao nhiệm vụ cho ${res.task.assignedAgentCode}.`);
      if (!dryRun) {
        setOrchTitle('');
        await loadData();
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tạo nhiệm vụ phối hợp thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleHandover = async (taskId: string) => {
    const msg = (handoverMsgMap[taskId] || '').trim();
    const toAgentId = handoverToMap[taskId] || 'agent-10';
    if (!msg) return;
    setBusy(true);
    try {
      await handoverAgentCollabTask(taskId, { toAgentId, message: msg });
      onNotify('Đã bàn giao nhiệm vụ giữa tác nhân.');
      setHandoverMsgMap((p) => ({ ...p, [taskId]: '' }));
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bàn giao thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRunSchedule = async (scheduleId: string) => {
    setBusy(true);
    try {
      const res = await runAutomationScheduleNow(scheduleId, { dryRun });
      onNotify(`${dryRun ? '[Dry-run] ' : ''}${res.summary}`);
      if (!dryRun) await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Chạy lịch tự động thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSchedule = async (scheduleId: string, enabled: boolean) => {
    setBusy(true);
    try {
      await updateAutomationSchedule(scheduleId, { enabled });
      onNotify(enabled ? 'Đã bật cấu hình lịch.' : 'Đã tạm tắt cấu hình lịch.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cập nhật lịch thất bại', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !dashboard) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        Đang tải Trung tâm Vận hành & AI Tự sửa lỗi...
      </div>
    );
  }

  const s = dashboard?.portfolioSummary;
  const gm = v37?.goLiveReport.metrics;
  const pending9 = finalization.filter((r) => r.currentDecision === 'pending').length;
  const openRepairs = (v37?.repairIncidents || []).filter((i) => i.status !== 'closed' && i.status !== 'dismissed');
  const awaitingApprovals = openRepairs.filter((i) => !i.ownerApproved && (i.pipelineStage === 'APPROVAL' || i.autonomyLevel >= 5));
  const versionLabel = v37?.schemaVersion || dashboard?.schemaVersion || '3.8.2.1';

  const tabs: Array<{ id: OpsTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Tổng quan', icon: Activity },
    { id: 'one_command', label: 'One-Command', icon: Terminal },
    { id: 'auto_repair', label: 'AI tự sửa lỗi', icon: Wrench, badge: openRepairs.length },
    { id: 'jobs_schedules', label: 'Hàng đợi & Lịch', icon: CalendarClock, badge: v37?.repairJobs.length || 0 },
    { id: 'approvals_owner9', label: 'Phê duyệt & 9 hồ sơ', icon: UserCheck, badge: pending9 + awaitingApprovals.length },
    { id: 'agents_orch', label: 'Điều phối AI (18)', icon: Bot },
    { id: 'sync_pilot', label: 'GitHub & Vercel', icon: GitBranch },
    { id: 'logs_golive', label: 'Nhật ký & Go Live', icon: Rocket },
    { id: 'v38_setup', label: 'Kết nối & Setup V3.8', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            Trung tâm Vận hành & AI Tự sửa lỗi · V{versionLabel}
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Tách biệt 7 chỉ số Go Live: <strong>Liên kết tài nguyên</strong> không bao giờ đồng nghĩa <strong>Sẵn sàng Production</strong>. Mặc định <strong>Dry-run (chưa ghi)</strong>.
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
            Xuất JSON
          </button>
        </div>
      </div>

      {/* Separated 7-Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {[
          { k: 'Liên kết repo', v: `${gm?.resourceLinkageVerified ?? s?.verifiedLinks ?? 0}/${gm?.activeTotal ?? 20}`, c: 'text-emerald-700 dark:text-emerald-400' },
          { k: 'CI Verified', v: `${gm?.ciVerified ?? 0}/${gm?.activeTotal ?? 20}`, c: 'text-blue-700 dark:text-blue-400' },
          { k: 'Deploy OK', v: `${gm?.deploymentHealthy ?? 0}/${gm?.activeTotal ?? 20}`, c: 'text-blue-700 dark:text-blue-400' },
          { k: 'Runtime OK', v: `${gm?.runtimeVerified ?? 0}/${gm?.activeTotal ?? 20}`, c: 'text-indigo-700 dark:text-indigo-400' },
          { k: 'Database OK', v: `${gm?.databaseVerified ?? 0}/${gm?.activeTotal ?? 20}`, c: 'text-amber-700 dark:text-amber-400' },
          { k: 'Auth/RBAC OK', v: `${gm?.authVerified ?? 0}/${gm?.activeTotal ?? 20}`, c: 'text-amber-700 dark:text-amber-400' },
          { k: 'Go Live Đủ 7/7', v: `${gm?.productionReadyCount ?? s?.fullOperational7of7 ?? 0}/${gm?.activeTotal ?? 20}`, c: 'text-slate-900 dark:text-white' },
        ].map((item) => (
          <div key={item.k} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{item.k}</div>
            <div className={`text-sm font-semibold tabular-nums mt-0.5 ${item.c}`}>{item.v}</div>
          </div>
        ))}
      </div>

      {/* Integration Honesty Strip */}
      {v37 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
          <span>GitHub: <strong>{v37.integrationCapabilities.githubLive ? 'LIVE' : 'NOT_CONFIGURED'}</strong></span>
          <span>Vercel: <strong>{v37.integrationCapabilities.vercelLive ? 'LIVE' : 'NOT_CONFIGURED'}</strong></span>
          <span>Supabase: <strong>{v37.integrationCapabilities.supabaseConfigured ? 'CONFIGURED' : 'LOCAL_FIXTURE'}</strong></span>
          <span>Gemini: <strong>{v37.integrationCapabilities.geminiConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED'}</strong></span>
          <span>Scheduler: <strong>manual_or_external_cron</strong></span>
          <span>Hồ sơ: <strong>{v37.baselineCounts.totalRecords}</strong> ({v37.baselineCounts.activeProjects} active · {v37.baselineCounts.agentsCount} agent · {v37.baselineCounts.auditLogsCount} audit)</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                active
                  ? 'border-blue-700 text-blue-800 dark:text-blue-300 bg-blue-50/60 dark:bg-blue-950/30'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview */}
      {tab === 'overview' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {([
                ['active', 'Active (20)'],
                ['issues', 'Có blocker'],
                ['deferred', 'Bảo toàn & Tạm hoãn'],
                ['all', 'Tất cả (44)'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterMode(id)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    filterMode === id
                      ? 'bg-[#0B1E3B] dark:bg-blue-600 text-white border-transparent'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDetectRepairs()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/30 font-medium cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                Quét sự cố (12 nhóm)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleHealthCheck(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5" />
                Health check
              </button>
            </div>
          </div>

          <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-2">Dự án</th>
                  <th className="px-3 py-2">Repo / Nhánh / SHA</th>
                  <th className="px-3 py-2">Vercel / Domain</th>
                  <th className="px-3 py-2">Độ tươi bằng chứng</th>
                  <th className="px-3 py-2">Sẵn sàng</th>
                  <th className="px-3 py-2">Blocker chính</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleProjects.map((p) => {
                  const fr = FRESHNESS_STYLE[p.evidenceFreshness] || FRESHNESS_STYLE.missing;
                  return (
                    <tr key={p.projectId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-3 py-2">
                        <button type="button" onClick={() => onOpenProject(p.projectId)} className="text-left font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
                          {p.projectCode} · {p.projectName}
                        </button>
                        <div className="text-[10px] text-slate-500">
                          {p.registryClass}{p.inheritedFrom ? ` · kế thừa ${p.inheritedFrom}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px]">
                        <div>{p.repoFullName || '—'}</div>
                        <div className="text-slate-500">{p.branch} · {p.latestCommitSha ? p.latestCommitSha.slice(0, 7) : 'n/a'} · CI: {p.ciStatus}</div>
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px]">
                        <div>{p.vercelProjectName || '—'}</div>
                        <div className={p.shaMismatch ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                          {p.domain || 'chưa gắn domain'}{p.shaMismatch ? ' · LỆCH SHA' : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-block px-2 py-0.5 rounded border text-[10px] ${fr.cls}`}>{fr.label}</span>
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        <div className="font-semibold">{p.verifiedApplicableDimensions}/{p.applicableDimensions} chiều</div>
                        <div className="text-[10px] text-slate-500">{p.linkVerified ? 'Liên kết VERIFIED' : 'Liên kết chờ'}</div>
                      </td>
                      <td className="px-3 py-2 text-[10px] text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {p.blockers[0] || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="grid grid-cols-1 gap-2 md:hidden">
            {visibleProjects.map((p) => (
              <div key={p.projectId} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => onOpenProject(p.projectId)} className="font-semibold text-blue-700 dark:text-blue-400">
                    {p.projectCode} · {p.projectName}
                  </button>
                  <span className="text-[10px] font-medium">{p.verifiedApplicableDimensions}/{p.applicableDimensions}</span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 truncate">{p.repoFullName || 'Chưa liên kết repo'}</div>
                <div className="text-[10px] text-slate-600 dark:text-slate-300">{p.blockers[0] || 'Không có blocker nổi bật'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: One-Command Operations (VI / EN) */}
      {tab === 'one_command' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Terminal className="w-4 h-4 text-blue-700" />
              Điều hành một lệnh (Tiếng Việt / English)
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void handleRunOneCommand(); }}
                placeholder="VD: Kiểm tra khả năng Go Live của ROAR Coffee..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunOneCommand()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white font-medium cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {dryRun ? 'Lập kế hoạch (Dry-run)' : 'Thực thi & Ghi log'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => void handleRunOneCommand(cmd)}
                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-[11px] cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>

          {commandPlan && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Kế hoạch: {commandPlan.intent}
                  {commandPlan.resolvedProjectCode && (
                    <span className="ml-2 px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-[10px]">
                      {commandPlan.resolvedProjectCode} · {commandPlan.resolvedProjectName}
                    </span>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-medium">
                  Cấp tự chủ {commandPlan.autonomyLevel} · {commandPlan.requiresApproval ? 'Cần Owner duyệt' : 'An toàn chỉ đọc/chuẩn bị'}
                </span>
              </div>
              <p className="text-slate-800 dark:text-slate-200">{commandPlan.resultSummary}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Quyền cần thiết</div>
                  <div className="font-mono text-[10px] text-slate-600 dark:text-slate-400">{commandPlan.requiredPermissions.join(', ')}</div>
                </div>
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Thay đổi dự kiến</div>
                  <div className="text-slate-600 dark:text-slate-400">{commandPlan.expectedChanges.join(' · ')}</div>
                </div>
              </div>
              {commandPlan.aisPrompt && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[11px]">Prompt sửa lỗi cho AIS</span>
                    <button
                      type="button"
                      onClick={() => copyText(commandPlan.aisPrompt!, 'prompt AIS')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] cursor-pointer"
                    >
                      <ClipboardCopy className="w-3 h-3" /> Sao chép
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[10px] overflow-x-auto whitespace-pre-wrap">{commandPlan.aisPrompt}</pre>
                </div>
              )}
            </div>
          )}

          {(v37?.oneCommandHistory || []).length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
              <div className="font-semibold text-[11px]">Lịch sử One-Command</div>
              {v37!.oneCommandHistory.slice(0, 8).map((h) => (
                <div key={h.id} className="flex flex-wrap justify-between gap-2 text-[11px] border-t border-slate-100 dark:border-slate-800 pt-1.5">
                  <span className="font-medium">{h.command}</span>
                  <span className="text-slate-500">{formatDateTime(h.executedAt, lang)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AI Auto Repair & 10-Stage Pipeline */}
      {tab === 'auto_repair' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                Quy trình tự sửa lỗi 10 bước: DETECT → ANALYZE → PLAN → GENERATE PATCH → REVIEW → TEST → APPROVAL → DEPLOY → VERIFY → CLOSE
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Phát hiện dựa trên bằng chứng thật (12 nhóm lỗi). Bắt buộc Owner duyệt trước <strong>DEPLOY/VERIFY</strong> và phải có bằng chứng trước khi <strong>CLOSE</strong>.
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDetectRepairs()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white font-medium cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              {dryRun ? 'Quét thử (Dry-run)' : 'Quét & Lưu sự cố'}
            </button>
          </div>

          {(v37?.repairIncidents || []).length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
              Chưa có sự cố V3.7 nào được lưu. Tắt <strong>Dry-run</strong> và bấm <strong>Quét & Lưu sự cố</strong> để ghi nhận phát hiện thực tế.
            </div>
          ) : (
            <div className="space-y-2.5">
              {v37!.repairIncidents.map((inc) => (
                <div key={inc.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${SEV_BADGE(inc.severity)}`}>{inc.severity}</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{inc.projectCode} · {inc.category}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">Bước: <strong>{inc.pipelineStage}</strong></span>
                        <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px]">Agent {inc.responsibleAgentCode}</span>
                        <span className="text-[10px] text-slate-500">x{inc.occurrences} · {inc.verificationStatus}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1"><strong>Bằng chứng:</strong> {inc.evidence}</div>
                      <div className="text-[11px] text-slate-500"><strong>Đề xuất:</strong> {inc.recommendedRepair}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Nhánh đề xuất: <span className="font-mono">{inc.branchPrep.suggestedBranch}</span> ({inc.branchPrep.status}) · Rollback: <span className="font-mono">{inc.rollbackRef}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyText(inc.aisPrompt, `prompt sửa lỗi ${inc.projectCode}`)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer"
                      >
                        <ClipboardCopy className="w-3 h-3" /> Prompt AIS
                      </button>
                      {inc.pipelineStage !== 'APPROVAL' && inc.status !== 'closed' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAdvanceRepair(inc, 'APPROVAL')}
                          className="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px] cursor-pointer"
                        >
                          Đưa vào duyệt
                        </button>
                      )}
                      {!inc.ownerApproved && inc.status !== 'closed' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAdvanceRepair(inc, 'VERIFY', true)}
                          className="px-2 py-1 rounded bg-emerald-700 text-white text-[10px] cursor-pointer"
                        >
                          Owner duyệt → VERIFY
                        </button>
                      )}
                    </div>
                  </div>
                  {inc.status !== 'closed' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <input
                        value={verifyEvidenceMap[inc.id] || ''}
                        onChange={(e) => setVerifyEvidenceMap((p) => ({ ...p, [inc.id]: e.target.value }))}
                        placeholder="Bằng chứng xác minh thực tế để CLOSE (bắt buộc)..."
                        className="flex-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAdvanceRepair(inc, 'CLOSE')}
                        className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium text-[11px] cursor-pointer"
                      >
                        Xác minh & Đóng
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Legacy V3.6 health incidents preserved */}
          {(dashboard?.incidents || []).length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-semibold text-[11px]">Sự cố Health Check V3.6 (bảo toàn)</div>
              {dashboard!.incidents.slice(0, 10).map((inc) => (
                <div key={inc.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <div>
                    <span className="font-medium">{inc.projectCode} · {inc.title}</span>
                    <span className="ml-2 text-[10px] text-slate-500">{inc.stage} · {inc.status}</span>
                  </div>
                  {inc.status === 'open' && !inc.ownerApproved && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleIncidentAction(inc, { approve: true, nextStage: 'REVIEW' })}
                      className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] cursor-pointer"
                    >
                      Duyệt
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Persistent Job Queue & Automation Scheduler */}
      {tab === 'jobs_schedules' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-3 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{v37?.integrationCapabilities.schedulerLimitationNote}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(v37?.automationSchedules || []).map((sch) => (
              <div key={sch.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900 dark:text-white">{sch.labelVi}</div>
                  <span className="font-mono text-[10px] text-slate-500">{sch.cronHint}</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  Runtime: <strong>{sch.schedulerRuntime}</strong> · Lần cuối: {sch.lastRunAt ? formatDateTime(sch.lastRunAt, lang) : 'chưa chạy'}
                </div>
                {sch.lastRunSummary && <div className="text-[11px] text-slate-600 dark:text-slate-300">{sch.lastRunSummary}</div>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRunSchedule(sch.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0B1E3B] dark:bg-blue-600 text-white text-[10px] font-medium cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Chạy thủ công
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleSchedule(sch.id, !sch.enabled)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer"
                  >
                    {sch.enabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {sch.enabled ? 'Đang bật' : 'Đã tắt'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ListChecks className="w-4 h-4 text-blue-700" />
                Hàng đợi & Lịch sử Job Sửa lỗi ({v37?.repairJobs.length || 0})
              </div>
              {dashboard && (
                <div className="flex items-center gap-2 text-[11px]">
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={intervalInput}
                    onChange={(e) => setIntervalInput(Number(e.target.value) || 30)}
                    className="w-16 rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTogglePause()}
                    className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    {dashboard.healthMonitor.paused ? 'Tiếp tục Health' : 'Tạm dừng Health'}
                  </button>
                </div>
              )}
            </div>
            {(v37?.repairJobs || []).length === 0 ? (
              <div className="text-[11px] text-slate-500">Chưa có job nào trong hàng đợi.</div>
            ) : (
              <div className="space-y-1.5">
                {v37!.repairJobs.map((job) => (
                  <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
                    <div>
                      <div className="font-medium">{job.projectCode || 'ALL'} · {job.jobKind} · <span className="font-mono text-[10px]">{job.status}</span></div>
                      <div className="text-[10px] text-slate-500">Lần {job.attempt}/{job.maxAttempts} · {job.resultSummary || job.idempotencyKey}</div>
                    </div>
                    <div className="flex gap-1.5">
                      {job.status !== 'completed' && (
                        <button type="button" disabled={busy} onClick={() => void handleResumeJob(job.id)} className="px-2 py-0.5 rounded border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[10px] cursor-pointer">
                          Tiếp tục
                        </button>
                      )}
                      {job.attempt < job.maxAttempts && job.status !== 'completed' && (
                        <button type="button" disabled={busy} onClick={() => void handleRetryJob(job.id)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer">
                          Thử lại
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Approvals (5 Autonomy Levels) + Owner 9 Finalization (V3.6 preserved) */}
      {tab === 'approvals_owner9' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {(v37?.autonomyLevels || []).map((lv) => (
              <div key={lv.level} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">{lv.nameVi}</div>
                <div className={`text-[10px] font-medium ${lv.requiresApproval ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {lv.requiresApproval ? 'Cần Owner duyệt' : 'Tự động an toàn'}
                </div>
                <p className="text-[10px] text-slate-500">{lv.descriptionVi}</p>
              </div>
            ))}
          </div>

          {/* Pending V3.7 repair approvals */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              Yêu cầu phê duyệt sửa lỗi ({awaitingApprovals.length})
            </div>
            {awaitingApprovals.length === 0 ? (
              <div className="text-[11px] text-slate-500">Không có yêu cầu sửa lỗi nào đang chờ duyệt.</div>
            ) : (
              awaitingApprovals.map((inc) => (
                <div key={inc.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <div>
                    <div className="font-medium">{inc.projectCode} · {inc.category} (Cấp {inc.autonomyLevel})</div>
                    <div className="text-[10px] text-slate-500">{inc.evidence}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAdvanceRepair(inc, 'VERIFY', true)}
                    className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[10px] font-medium cursor-pointer"
                  >
                    Phê duyệt & Chuyển VERIFY
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Preserved V3.6 Owner 9 Finalization */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-blue-700" />
                  Chốt 9 hồ sơ Owner (Bảo toàn V3.6)
                </div>
                <div className="text-[10px] text-slate-500">TIM016/TIM018 bảo toàn độc lập; 7 hồ sơ còn lại khuyến nghị tạm hoãn (không đánh dấu vĩnh viễn no-source).</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmAllFinalization()}
                className="px-3 py-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white font-medium text-[11px] cursor-pointer"
              >
                {dryRun ? 'Xem trước chốt 9 (Dry-run)' : 'Xác nhận chốt 9 hồ sơ'}
              </button>
            </div>
            <div className="space-y-1.5">
              {finalization.map((r) => (
                <div key={r.projectCode} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <div>
                    <div className="font-medium">{r.projectCode} · {r.projectName} <span className="text-[10px] text-slate-500">({r.group === 'pro_preservation' ? 'Bảo toàn Pro' : 'Tạm hoãn'})</span></div>
                    <div className="text-[10px] text-slate-500">{r.rationaleVi}</div>
                  </div>
                  <select
                    value={decisionMap[r.projectCode] || r.recommendedAction}
                    onChange={(e) => setDecisionMap((p) => ({ ...p, [r.projectCode]: e.target.value as OwnerFinalizationAction }))}
                    className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                  >
                    {r.group === 'pro_preservation' ? (
                      <>
                        <option value="independent_preservation">Bảo toàn độc lập</option>
                        <option value="deferred">Tạm hoãn</option>
                        <option value="pending">Giữ chờ Owner</option>
                      </>
                    ) : (
                      <>
                        <option value="deferred">Tạm hoãn kết nối</option>
                        <option value="pending">Giữ chờ Owner</option>
                        <option value="no_source">Xác nhận no-source</option>
                      </>
                    )}
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Multi-Agent Orchestration (Reuses Exact 18 Agents) */}
      {tab === 'agents_orch' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="text-[11px] text-slate-600 dark:text-slate-300">{v37?.integrationCapabilities.aiExecutionNote}</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select value={orchAgentId} onChange={(e) => setOrchAgentId(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5">
                {(v37?.agentRoles || []).map((a) => (
                  <option key={a.id} value={a.id}>{String(a.index).padStart(2, '0')} · {a.code} — {a.nameVi}</option>
                ))}
              </select>
              <input value={orchProjectCode} onChange={(e) => setOrchProjectCode(e.target.value)} placeholder="TIM001" className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5" />
              <input value={orchTitle} onChange={(e) => setOrchTitle(e.target.value)} placeholder="Nhiệm vụ phối hợp / rà soát..." className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5" />
              <button type="button" disabled={busy} onClick={() => void handleCreateCollabTask()} className="rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white font-medium px-3 py-1.5 cursor-pointer">
                {dryRun ? 'Xem trước giao việc' : 'Giao việc phối hợp'}
              </button>
            </div>
          </div>

          {(v37?.agentCollabTasks || []).length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
              <div className="font-semibold">Nhiệm vụ & Bàn giao ({v37!.agentCollabTasks.length})</div>
              {v37!.agentCollabTasks.map((t) => (
                <div key={t.id} className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1.5">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div className="font-medium">{t.assignedAgentCode} · {t.title} {t.projectCode ? `(${t.projectCode})` : ''}</div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{t.executionState} · {t.executionMode}</span>
                  </div>
                  {t.integrationLimitation && <div className="text-[10px] text-amber-700 dark:text-amber-300">{t.integrationLimitation}</div>}
                  {t.handoverMessages.map((h) => (
                    <div key={h.id} className="text-[10px] text-slate-600 dark:text-slate-400 pl-2 border-l-2 border-blue-400">
                      {h.fromAgentCode} → {h.toAgentCode}: {h.message}
                    </div>
                  ))}
                  <div className="flex flex-col sm:flex-row gap-1.5">
                    <select value={handoverToMap[t.id] || 'agent-10'} onChange={(e) => setHandoverToMap((p) => ({ ...p, [t.id]: e.target.value }))} className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] bg-white dark:bg-slate-950">
                      {(v37?.agentRoles || []).map((a) => (
                        <option key={a.id} value={a.id}>{a.code} — {a.nameVi}</option>
                      ))}
                    </select>
                    <input value={handoverMsgMap[t.id] || ''} onChange={(e) => setHandoverMsgMap((p) => ({ ...p, [t.id]: e.target.value }))} placeholder="Thông điệp bàn giao..." className="flex-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] bg-white dark:bg-slate-950" />
                    <button type="button" disabled={busy} onClick={() => void handleHandover(t.id)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer">
                      Bàn giao
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 18 Existing Agents Directory */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {(v37?.agentRoles || []).map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{String(a.index).padStart(2, '0')} · {a.code} — {a.nameVi}</span>
                  <span className="text-[10px] text-slate-500">{a.executionMode}</span>
                </div>
                <div className="text-[10px] text-slate-500">{a.descriptionVi}</div>
                <div className="text-[10px] font-mono text-blue-700 dark:text-blue-400">{a.capabilities.join(', ')}</div>
              </div>
            ))}
          </div>

          {/* Legacy V3.6 single-task quick logger */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col sm:flex-row gap-2">
            <select value={taskAgentId} onChange={(e) => setTaskAgentId(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1">
              {(dashboard?.agentRoles || []).map((a) => <option key={a.id} value={a.id}>{a.code} · {a.nameVi}</option>)}
            </select>
            <input value={taskProjectCode} onChange={(e) => setTaskProjectCode(e.target.value)} className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1" />
            <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Ghi nhanh đề xuất V3.6..." className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1" />
            <button type="button" disabled={busy} onClick={() => void handleDispatchAgent()} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Ghi đề xuất</button>
          </div>
        </div>
      )}

      {/* TAB 7: GitHub & Vercel Sync + TIM001 Pilot & Setup Checklist */}
      {tab === 'sync_pilot' && dashboard && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <GitBranch className="w-4 h-4 text-blue-700" />
              Đồng bộ GitHub — AIS — Vercel ({dashboard.syncGovernance.canonicalSource})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div>Nhánh chuẩn: <strong className="font-mono">{dashboard.syncGovernance.canonicalBranch}</strong></div>
              <div>Phiên bản Hub: <strong>{versionLabel}</strong></div>
              <div>GitHub token: <strong>{dashboard.syncGovernance.githubTokenConfigured ? 'CÓ' : 'THIẾU'}</strong></div>
              <div>Vercel token: <strong>{dashboard.syncGovernance.vercelTokenConfigured ? 'CÓ' : 'THIẾU'}</strong></div>
            </div>
            <div className="text-[10px] text-slate-500">Rollback reference: <span className="font-mono">{dashboard.syncGovernance.rollbackReference}</span></div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                Customer Zero TIM001 Pilot & Điều tra chỉ đọc TIM005 (Vercel 404)
              </div>
              <button type="button" disabled={busy} onClick={() => void handleInvestigateNexo404()} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer">
                Chẩn đoán TIM005 404
              </button>
            </div>
            {nexoDiag && <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[11px]">{nexoDiag}</div>}
            <div className="flex items-center gap-2">
              <span className="text-[11px]">Checklist One-Time Setup:</span>
              <input value={checklistProjectId} onChange={(e) => setChecklistProjectId(e.target.value.toUpperCase())} className="w-24 rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 font-mono text-[11px] bg-white dark:bg-slate-950" />
              <button type="button" onClick={() => void loadChecklist(checklistProjectId)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer">Tải</button>
            </div>
            {checklist && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                {checklist.items.map((it) => (
                  <div key={it.provider} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
                    <div className="flex justify-between font-semibold"><span>{it.label}</span><span className="text-[10px] uppercase">{it.status}</span></div>
                    <div className="text-[10px] text-slate-500">{it.note}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 8: Operations Event Logs & Separated Go-Live Report */}
      {tab === 'logs_golive' && v37 && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Rocket className="w-4 h-4 text-blue-700" />
              Báo cáo Go Live (7 chiều tách biệt)
            </div>
            <p className="text-[11px] text-slate-500">{v37.goLiveReport.honestyBannerVi}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-2 py-1.5">Dự án</th>
                    <th className="px-2 py-1.5">Link</th>
                    <th className="px-2 py-1.5">CI</th>
                    <th className="px-2 py-1.5">Deploy</th>
                    <th className="px-2 py-1.5">Runtime</th>
                    <th className="px-2 py-1.5">DB</th>
                    <th className="px-2 py-1.5">Auth</th>
                    <th className="px-2 py-1.5">TM</th>
                    <th className="px-2 py-1.5">Go Live</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {v37.goLiveReport.rows.map((r) => (
                    <tr key={r.projectId}>
                      <td className="px-2 py-1.5 font-medium">{r.projectCode} · {r.projectName}</td>
                      {[r.resourceLinkage, r.ciStatus, r.deploymentHealth, r.runtimeReadiness, r.databaseReadiness, r.authReadiness, r.commercialReadiness].map((st, idx) => (
                        <td key={idx} className="px-2 py-1.5">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${DIM_BADGE(st)}`}>{st}</span>
                        </td>
                      ))}
                      <td className="px-2 py-1.5">
                        {r.productionReady ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold"><CheckCircle2 className="w-3 h-3" /> ĐẠT</span>
                        ) : (
                          <span className="text-slate-500">CHƯA</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <ScrollText className="w-4 h-4 text-slate-600" />
              Nhật ký vận hành V3.7 ({v37.opsEventLogs.length})
            </div>
            {v37.opsEventLogs.length === 0 ? (
              <div className="text-[11px] text-slate-500">Chưa có sự kiện ghi (mặc định đang ở chế độ Dry-run).</div>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {v37.opsEventLogs.map((ev) => (
                  <div key={ev.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-1.5 text-[11px]">
                    <div>
                      <span className="font-mono text-[10px] text-slate-500 mr-1.5">[{ev.category}]</span>
                      <span className="font-medium">{ev.summary}</span>
                      {ev.projectCode && <span className="ml-1.5 text-[10px] text-blue-700 dark:text-blue-400">{ev.projectCode}</span>}
                    </div>
                    <span className="text-[10px] text-slate-500">{ev.actor} · {formatDateTime(ev.timestamp, lang)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'v38_setup' && (
        <V38CommandPanels
          projects={store.projects}
          lang={lang}
          role={role}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
