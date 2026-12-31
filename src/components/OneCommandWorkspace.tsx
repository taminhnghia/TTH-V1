import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  CheckCircle2,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  FlaskConical,
  Rocket,
  Activity,
  FileCode2,
  AlertTriangle,
  Bot,
  Cpu,
} from 'lucide-react';
import type {
  AgentContractV39,
  ExecutionAdapterSpec,
  Lang,
  OrchestratorExecutionMode,
  OrchestratorRun,
  OrchestratorTask,
  RoleId,
} from '../types.ts';
import {
  approveOrchestratorCheckpointApi,
  controlOrchestratorRunApi,
  createOrchestratorRunApi,
  fetchOrchestratorOverview,
  probeOrchestratorAdapters,
  runCustomerZeroApi,
  runSandboxAppApi,
  stepOrchestratorRunApi,
  type OrchestratorPortfolioSummary,
} from '../api.ts';
import { formatDateTime, tr } from '../i18n.ts';

type WorkspaceTab = 'tasks' | 'agents' | 'logs' | 'preview' | 'approvals' | 'adapters';

interface OneCommandWorkspaceProps {
  lang: Lang;
  role: RoleId;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
  onRefresh: () => Promise<void>;
}

const MODE_LABELS: Record<OrchestratorExecutionMode, { vi: string; en: string }> = {
  autonomous_safe: { vi: 'Tự hành an toàn (Sandbox)', en: 'Autonomous Safe' },
  dry_run_plan: { vi: 'Chỉ lập kế hoạch (Dry-run)', en: 'Dry-Run Plan' },
  customer_zero: { vi: 'Customer Zero (TIM001)', en: 'Customer Zero (TIM001)' },
  sandbox_app: { vi: 'Sinh App mẫu từ ý tưởng', en: 'Sandbox Sample App' },
};

const STATUS_TEXT: Record<string, string> = {
  queued: 'Chờ chạy',
  claimed: 'Đã nhận lease',
  running: 'Đang chạy',
  completed: 'Hoàn tất',
  retrying: 'Đang retry',
  waiting_owner_approval: 'Chờ Owner duyệt',
  paused: 'Tạm dừng',
  paused_quota: 'Tạm dừng (Quota)',
  cancelled: 'Đã hủy',
  failed: 'Lỗi / DLQ',
  dead_letter: 'Dead-Letter',
};

const STATUS_COLOR: Record<string, string> = {
  completed: 'text-emerald-700 dark:text-emerald-400',
  running: 'text-blue-700 dark:text-blue-400',
  claimed: 'text-blue-700 dark:text-blue-400',
  waiting_owner_approval: 'text-amber-700 dark:text-amber-400',
  paused: 'text-amber-700 dark:text-amber-400',
  paused_quota: 'text-amber-700 dark:text-amber-400',
  retrying: 'text-amber-700 dark:text-amber-400',
  failed: 'text-red-700 dark:text-red-400',
  dead_letter: 'text-red-700 dark:text-red-400',
  cancelled: 'text-slate-500 dark:text-slate-400',
  queued: 'text-slate-600 dark:text-slate-300',
};

const TIER_COLOR: Record<string, string> = {
  EXECUTABLE: 'text-emerald-700 dark:text-emerald-400',
  VERIFIED: 'text-emerald-700 dark:text-emerald-400',
  CONFIGURED: 'text-blue-700 dark:text-blue-400',
  AVAILABLE: 'text-slate-700 dark:text-slate-300',
  MANUAL_REQUIRED: 'text-amber-700 dark:text-amber-400',
  BLOCKED: 'text-red-700 dark:text-red-400',
};

export const OneCommandWorkspace: React.FC<OneCommandWorkspaceProps> = ({
  lang,
  role,
  onNotify,
  onRefresh,
}) => {
  const [idea, setIdea] = useState('');
  const [mode, setMode] = useState<OrchestratorExecutionMode>('autonomous_safe');
  const [projectId, setProjectId] = useState('TIM001');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('tasks');

  const [summary, setSummary] = useState<OrchestratorPortfolioSummary | null>(null);
  const [adapters, setAdapters] = useState<ExecutionAdapterSpec[]>([]);
  const [agents, setAgents] = useState<AgentContractV39[]>([]);
  const [runs, setRuns] = useState<OrchestratorRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [expandedAgentId, setExpandedAgentId] = useState<string | null>(null);
  const [costMeta, setCostMeta] = useState<{
    totalTokensUsed: number;
    globalTokenBudget: number;
    globalApiCallsUsed: number;
    globalApiCallsLimit: number;
  } | null>(null);
  const [sseState, setSseState] = useState<'connecting' | 'connected' | 'offline'>('connecting');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bgExecNote, setBgExecNote] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await fetchOrchestratorOverview();
      setSummary(data.summary);
      setAdapters(data.adapters);
      setAgents(data.agents);
      setRuns(data.runs);
      setCostMeta(data.costControl);
      setBgExecNote(data.backgroundExecution?.reasonVi || null);
      setSelectedRunId((prev) => {
        if (prev && data.runs.some((r) => r.id === prev)) return prev;
        return data.runs[0]?.id || null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải Orchestrator V3.9.0.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Real Server-Sent Events stream (server-push, no fake setInterval polling)
  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      setSseState('offline');
      return;
    }
    const es = new EventSource('/api/v39/orchestrator/stream');
    es.onopen = () => setSseState('connected');
    es.addEventListener('init', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as { summary?: OrchestratorPortfolioSummary };
        if (parsed.summary) setSummary(parsed.summary);
        setSseState('connected');
      } catch {
        // ignore malformed init frame
      }
    });
    const onUpdate = (ev: Event) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as { summary?: OrchestratorPortfolioSummary };
        if (parsed.summary) setSummary(parsed.summary);
      } catch {
        // ignore
      }
      void loadOverview();
    };
    es.addEventListener('run:created', onUpdate);
    es.addEventListener('run:updated', onUpdate);
    es.onerror = () => setSseState('offline');
    return () => {
      es.close();
    };
  }, [loadOverview]);

  const activeRun = useMemo(
    () => runs.find((r) => r.id === selectedRunId) || runs[0] || null,
    [runs, selectedRunId]
  );

  const canMutate = role === 'owner' || role === 'administrator' || role === 'operator';
  const isOwner = role === 'owner';

  const handleCreateRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) {
      onNotify(tr(lang, 'Vui lòng nhập ý tưởng hoặc yêu cầu kỹ thuật.', 'Please enter an idea or request.'), 'error');
      return;
    }
    setBusy('create');
    try {
      const res = await createOrchestratorRunApi({
        idea: idea.trim(),
        projectId: projectId.trim() || (mode === 'customer_zero' ? 'TIM001' : 'SANDBOX-APP'),
        mode,
      });
      setSelectedRunId(res.run.id);
      setActiveTab('tasks');
      setIdea('');
      await loadOverview();
      await onRefresh();
      onNotify(tr(lang, `Đã lập Blueprint & DAG (${res.run.tasks.length} nhiệm vụ).`, `Blueprint & DAG created (${res.run.tasks.length} tasks).`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi tạo run.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleCustomerZero = async () => {
    setBusy('c0');
    try {
      const res = await runCustomerZeroApi(idea.trim() || undefined);
      setSelectedRunId(res.run.id);
      setActiveTab('preview');
      await loadOverview();
      await onRefresh();
      onNotify(
        tr(
          lang,
          `Customer Zero TIM001 hoàn tất (${res.run.progressPct}%) · node --test: ${res.run.previewArtifact?.testPassed ? 'PASS' : 'PENDING'}.`,
          `Customer Zero TIM001 finished (${res.run.progressPct}%).`
        )
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Customer Zero thất bại.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSandboxApp = async () => {
    const sampleIdea = idea.trim() || 'Ứng dụng quản lý đơn hàng & tích điểm quán cà phê Việt Nam';
    setBusy('sandbox');
    try {
      const res = await runSandboxAppApi(sampleIdea);
      setSelectedRunId(res.run.id);
      setActiveTab('preview');
      await loadOverview();
      await onRefresh();
      onNotify(
        tr(
          lang,
          `Đã sinh ứng dụng mẫu trong sandbox · node --test: ${res.run.previewArtifact?.testPassed ? 'PASS' : 'PENDING'}.`,
          'Sandbox sample app generated and tested.'
        )
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sinh ứng dụng mẫu thất bại.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleStep = async () => {
    if (!activeRun) return;
    setBusy('step');
    try {
      const res = await stepOrchestratorRunApi(activeRun.id);
      await loadOverview();
      if (res.step.blockedReasonVi) {
        onNotify(res.step.blockedReasonVi, 'info');
      } else {
        onNotify(tr(lang, `Đã thực thi bước ${res.step.task?.agentCode || ''}.`, 'Executed next task step.'));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi chạy bước tiếp theo.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleControl = async (
    action: 'pause' | 'resume' | 'cancel' | 'recover' | 'rollback' | 'simulate_quota_pause' | 'restore_quota',
    checkpointId?: string
  ) => {
    if (!activeRun) return;
    setBusy(action);
    try {
      await controlOrchestratorRunApi(activeRun.id, action, checkpointId);
      await loadOverview();
      onNotify(tr(lang, `Đã gửi lệnh "${action}" tới run ${activeRun.id}.`, `Action ${action} applied.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể điều khiển run.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleApprove = async (taskId?: string) => {
    if (!activeRun) return;
    setBusy('approve');
    try {
      await approveOrchestratorCheckpointApi(activeRun.id, taskId);
      await loadOverview();
      onNotify(tr(lang, 'Owner đã phê duyệt cổng kiểm soát.', 'Owner checkpoint approved.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Phê duyệt thất bại.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleReprobeAdapters = async () => {
    setBusy('probe');
    try {
      const res = await probeOrchestratorAdapters();
      setAdapters(res.adapters);
      onNotify(tr(lang, 'Đã kiểm kê trực tiếp 8 adapter thực thi.', 'Probed 8 execution adapters.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Kiểm kê adapter thất bại.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const activeAgentsInRun = useMemo(() => {
    if (!activeRun) return [];
    const seen = new Map<string, OrchestratorTask>();
    for (const t of activeRun.tasks) {
      if (t.status === 'running' || t.status === 'claimed' || t.status === 'waiting_owner_approval') {
        seen.set(t.agentCode, t);
      }
    }
    return Array.from(seen.values());
  }, [activeRun]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs text-slate-500">
        {tr(lang, 'Đang tải One Command Workspace V3.9.0...', 'Loading One Command Workspace V3.9.0...')}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Single-Screen Command Composer */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
              {tr(lang, 'One Command Workspace · Autonomous Orchestrator V3.9.0', 'One Command Workspace · Autonomous Orchestrator V3.9.0')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              One Idea · One Command · One Screen · Real Sandbox Execution ·{' '}
              <span className={sseState === 'connected' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                {sseState === 'connected' ? 'SSE Realtime đã kết nối' : sseState === 'connecting' ? 'Đang kết nối SSE...' : 'SSE ngoại tuyến'}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
            <span>Runs: <strong>{summary?.totalRuns ?? 0}</strong></span>
            <span>Hoàn tất: <strong>{summary?.completedRuns ?? 0}</strong></span>
            <span>Chờ Owner: <strong>{summary?.waitingOwnerRuns ?? 0}</strong></span>
            <span>Tokens: <strong>{costMeta?.totalTokensUsed ?? 0}</strong>/{costMeta?.globalTokenBudget ?? 250000}</span>
          </div>
        </div>

        {loadError && (
          <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {loadError}
          </div>
        )}

        <form onSubmit={handleCreateRun} className="space-y-2.5">
          <div className="flex flex-col lg:flex-row gap-2">
            <input
              type="text"
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder={tr(
                lang,
                'Nhập một ý tưởng sản phẩm hoặc yêu cầu kỹ thuật (VD: Web app đặt lịch spa có nhắc lịch tự động)...',
                'Enter a product idea or technical request...'
              )}
              className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as OrchestratorExecutionMode)}
              aria-label="Chế độ thực thi"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
            >
              {(Object.keys(MODE_LABELS) as OrchestratorExecutionMode[]).map((m) => (
                <option key={m} value={m}>{MODE_LABELS[m][lang]}</option>
              ))}
            </select>
            <input
              type="text"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              aria-label="Mã dự án"
              placeholder="TIM001"
              className="w-full lg:w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!canMutate || busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {busy === 'create' ? 'Đang lập DAG...' : 'Lập Blueprint & DAG'}
            </button>
            <button
              type="button"
              onClick={handleCustomerZero}
              disabled={!canMutate || busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              {busy === 'c0' ? 'Đang kiểm chứng...' : 'Chạy Customer Zero (TIM001)'}
            </button>
            <button
              type="button"
              onClick={handleSandboxApp}
              disabled={!canMutate || busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Rocket className="w-3.5 h-3.5" />
              {busy === 'sandbox' ? 'Đang sinh app...' : 'Sinh App mẫu & Kiểm thử thật'}
            </button>
            {!canMutate && (
              <span className="text-[11px] text-amber-700 dark:text-amber-400">
                Vai trò hiện tại ({role}) chỉ có quyền xem.
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Run Selector + Pipeline Progress Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <select
              value={activeRun?.id || ''}
              onChange={(e) => setSelectedRunId(e.target.value)}
              aria-label="Chọn Orchestrator Run"
              className="min-w-0 max-w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
            >
              {runs.length === 0 ? (
                <option value="">Chưa có run nào</option>
              ) : (
                runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.projectId} · {r.blueprint.productName} ({r.progressPct}% · {STATUS_TEXT[r.status] || r.status})
                  </option>
                ))
              )}
            </select>
            {activeRun && (
              <span className={`text-xs font-medium whitespace-nowrap ${STATUS_COLOR[activeRun.status] || 'text-slate-600'}`}>
                {STATUS_TEXT[activeRun.status] || activeRun.status}
              </span>
            )}
          </div>

          {activeRun && canMutate && (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleStep}
                disabled={busy !== null || activeRun.status === 'completed' || activeRun.status === 'cancelled'}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3 h-3" />
                Chạy bước tiếp
              </button>
              <button
                type="button"
                onClick={() => handleControl(activeRun.status === 'paused' ? 'resume' : 'pause')}
                disabled={busy !== null || activeRun.status === 'completed' || activeRun.status === 'cancelled'}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                {activeRun.status === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                {activeRun.status === 'paused' ? 'Tiếp tục' : 'Tạm dừng'}
              </button>
              <button
                type="button"
                onClick={() => handleControl('recover')}
                disabled={busy !== null}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Khôi phục lease
              </button>
              <button
                type="button"
                onClick={() => {
                  const initCp = [...activeRun.checkpoints].reverse().find((c) => c.reason === 'created' || c.reason === 'paused' || c.reason === 'task_completed');
                  void handleControl('rollback', initCp?.id);
                }}
                disabled={busy !== null || activeRun.checkpoints.length === 0 || activeRun.progressPct === 0}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Rollback
              </button>
              <button
                type="button"
                onClick={() => handleControl('cancel')}
                disabled={busy !== null || activeRun.status === 'cancelled' || activeRun.status === 'completed'}
                className="inline-flex items-center gap-1 rounded-md border border-red-200 dark:border-red-900 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Hủy an toàn
              </button>
            </div>
          )}
        </div>

        {bgExecNote && (
          <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/50 rounded-lg px-3 py-1.5 leading-relaxed">
            <strong>Giới hạn chạy nền:</strong> {bgExecNote}
          </p>
        )}

        {activeRun ? (
          <div className="space-y-2">
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(0, activeRun.progressPct))}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                Tiến độ: <strong className="text-slate-900 dark:text-white">{activeRun.progressPct}%</strong> ·{' '}
                {activeRun.tasks.filter((t) => t.status === 'completed').length}/{activeRun.tasks.length} tác vụ ·{' '}
                Checkpoints: {activeRun.checkpoints.length} · DLQ: {activeRun.deadLetters.length}
              </span>
              <span>
                Signature 95/100: {activeRun.dnaScoreStatus === 'NOT_EVALUATED_NO_EVIDENCE' ? 'Chưa chấm (thiếu bằng chứng)' : 'Có bằng chứng một phần'}
                {activeAgentsInRun.length > 0 ? ` · Đang hoạt động: ${activeAgentsInRun.map((a) => a.agentCode).join(', ')}` : ''}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chưa có lượt chạy Orchestrator nào. Nhập một ý tưởng hoặc bấm <strong>Chạy Customer Zero (TIM001)</strong> để kiểm chứng quy trình thực thi thật trong sandbox.
          </p>
        )}

        {/* Segmented Workspace Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 dark:border-slate-800 pt-3">
          {([
            { id: 'tasks', label: 'Nhiệm vụ & DAG', icon: CheckCircle2 },
            { id: 'agents', label: `18 AI Agents`, icon: Bot },
            { id: 'logs', label: `Nhật ký Realtime (${activeRun?.logs.length ?? 0})`, icon: Activity },
            { id: 'preview', label: 'Preview & Bằng chứng', icon: FileCode2 },
            { id: 'approvals', label: `Phê duyệt & Blocker (${activeRun?.blockersVi.length ?? 0})`, icon: ShieldAlert },
            { id: 'adapters', label: `Adapters (${adapters.length}) & Chi phí`, icon: Cpu },
          ] as Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }>).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Active Tab Viewport */}
        <div className="pt-2">
          {activeTab === 'tasks' && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {!activeRun ? (
                <div className="p-4 text-xs text-slate-500">Chưa có danh sách nhiệm vụ.</div>
              ) : (
                activeRun.tasks.map((task) => {
                  const open = expandedTaskId === task.id;
                  return (
                    <div key={task.id} className="bg-white dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => setExpandedTaskId(open ? null : task.id)}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />}
                          <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 w-10 shrink-0">{task.agentCode}</span>
                          <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{task.titleVi}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] tabular-nums shrink-0">
                          <span className="text-slate-400 hidden sm:inline">
                            {task.executionKind === 'parallel' ? 'song song' : 'tuần tự'} · thử {task.attempts}/{task.maxAttempts}
                          </span>
                          <span className={`font-medium ${STATUS_COLOR[task.status] || 'text-slate-500'}`}>
                            {STATUS_TEXT[task.status] || task.status}
                          </span>
                        </div>
                      </button>
                      {open && (
                        <div className="px-4 pb-3 pt-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-950/50 space-y-1.5">
                          <p>ID: <span className="font-mono">{task.id}</span> · Dự án: <span className="font-mono">{task.projectId}</span> · Công cụ: <span className="font-mono">{task.toolUsed || 'none'}</span></p>
                          <p>Phụ thuộc: {task.dependencies.length > 0 ? task.dependencies.join(', ') : 'Không có'}</p>
                          {task.evidence.length > 0 && (
                            <div className="space-y-1 pt-1">
                              <p className="font-medium text-slate-800 dark:text-slate-200">Bằng chứng ({task.evidence.length}):</p>
                              {task.evidence.map((ev) => (
                                <p key={ev.id} className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all">
                                  [{ev.kind}] {ev.labelVi}: {ev.value}{ev.sha256 ? ` · sha256=${ev.sha256.slice(0, 12)}` : ''}
                                </p>
                              ))}
                            </div>
                          )}
                          {task.error && (
                            <p className="text-red-700 dark:text-red-400">
                              Lỗi: {task.error}{task.remediationProposalVi ? ` · Đề xuất: ${task.remediationProposalVi}` : ''}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'agents' && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {agents.map((ag) => {
                const open = expandedAgentId === ag.agentId;
                return (
                  <div key={ag.agentId} className="bg-white dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setExpandedAgentId(open ? null : ag.agentId)}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 w-10 shrink-0">{ag.code}</span>
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{ag.nameVi}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                        {ag.executionPolicy.mode} · {ag.tokenBudgetPerTask} tok
                      </span>
                    </button>
                    {open && (
                      <div className="px-4 pb-3 pt-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-950/50 space-y-1">
                        <p>{ag.responsibilityVi}</p>
                        <p>Công cụ được phép: <span className="font-mono text-[11px]">{ag.toolPermissions.join(', ')}</span></p>
                        <p>Hành động bị cấm tự động: <span className="font-mono text-[11px] text-red-700 dark:text-red-400">{ag.forbiddenActions.join(', ')}</span></p>
                        <p>Yêu cầu bằng chứng: {ag.evidenceRequirementsVi.join(' · ')}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
              {!activeRun || activeRun.logs.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">Chưa có nhật ký thực thi.</div>
              ) : (
                activeRun.logs.map((log) => (
                  <div key={log.id} className="px-3.5 py-2 text-xs flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3">
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">{formatDateTime(log.at, lang)}</span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 shrink-0">{log.source}</span>
                    <span className={log.level === 'error' ? 'text-red-700 dark:text-red-400' : log.level === 'warn' ? 'text-amber-700 dark:text-amber-400' : log.level === 'success' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'}>
                      {log.messageVi}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'preview' && (
            <div className="space-y-3">
              {!activeRun?.previewArtifact ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 text-xs text-slate-500">
                  Chưa có artifact preview. Hãy chạy <strong>Customer Zero (TIM001)</strong> hoặc <strong>Sinh App mẫu &amp; Kiểm thử thật</strong>.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-900 dark:text-white">{activeRun.previewArtifact.titleVi}</span>
                    <span className={activeRun.previewArtifact.testPassed ? 'text-emerald-700 dark:text-emerald-400 font-medium tabular-nums' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                      {activeRun.previewArtifact.testCommand} · {activeRun.previewArtifact.testPassed ? 'PASS (exit 0)' : 'Chưa chạy'}
                    </span>
                  </div>
                  {activeRun.previewArtifact.previewHtml && (
                    <iframe
                      sandbox=""
                      srcDoc={activeRun.previewArtifact.previewHtml}
                      title={activeRun.previewArtifact.titleVi}
                      className="w-full h-72 rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                    />
                  )}
                  {activeRun.previewArtifact.diffSummary && (
                    <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap">
                      {activeRun.previewArtifact.diffSummary}
                    </pre>
                  )}
                  {activeRun.previewArtifact.testOutputSnippet && (
                    <pre className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 text-[11px] font-mono text-emerald-900 dark:text-emerald-200 overflow-x-auto whitespace-pre-wrap">
                      {activeRun.previewArtifact.testOutputSnippet}
                    </pre>
                  )}
                  <div className="text-[11px] font-mono text-slate-500 space-y-0.5">
                    {activeRun.previewArtifact.files.map((f) => (
                      <div key={f.relativePath}>
                        {f.relativePath} · {f.bytes} bytes · sha256={f.sha256.slice(0, 16)}...
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'approvals' && (
            <div className="space-y-3">
              {!activeRun || (activeRun.blockersVi.length === 0 && !activeRun.tasks.some((t) => t.requiresOwnerApproval)) ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 text-xs text-slate-500">
                  Không có blocker hoặc yêu cầu phê duyệt Owner nào đang mở cho run này.
                </div>
              ) : (
                <>
                  {activeRun.blockersVi.map((b, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </div>
                  ))}
                  {activeRun.tasks.filter((t) => t.requiresOwnerApproval).map((t) => (
                    <div key={t.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                      <div className="text-xs space-y-0.5">
                        <p className="font-medium text-slate-900 dark:text-white">{t.titleVi}</p>
                        <p className="text-slate-500">{t.ownerApprovalReasonVi}</p>
                      </div>
                      {t.ownerApprovedAt ? (
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          Đã duyệt ({t.ownerApprovedBy})
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleApprove(t.id)}
                          disabled={!isOwner || busy !== null}
                          className="rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          {isOwner ? 'Owner phê duyệt' : 'Chỉ Owner được duyệt'}
                        </button>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {activeTab === 'adapters' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Phân biệt trung thực 6 cấp năng lực. Chỉ đánh dấu <strong>EXECUTABLE</strong> khi đã kiểm chứng chạy thật.
                </p>
                <div className="flex items-center gap-2">
                  {activeRun && canMutate && (
                    <button
                      type="button"
                      onClick={() => handleControl(activeRun.cost.quotaExhausted ? 'restore_quota' : 'simulate_quota_pause')}
                      disabled={busy !== null}
                      className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {activeRun.cost.quotaExhausted ? 'Khôi phục quota miễn phí' : 'Kiểm thử tạm dừng hết quota'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReprobeAdapters}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Kiểm kê lại
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-3 font-medium">Adapter</th>
                      <th className="py-2 px-3 font-medium">Cấp độ</th>
                      <th className="py-2 px-3 font-medium">Bằng chứng &amp; blocker</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {adapters.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">{a.nameVi}</td>
                        <td className={`py-2 px-3 font-mono font-semibold whitespace-nowrap ${TIER_COLOR[a.tier] || 'text-slate-500'}`}>{a.tier}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                          {a.evidenceSummaryVi}
                          {a.blockerVi ? ` · Blocker: ${a.blockerVi}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
