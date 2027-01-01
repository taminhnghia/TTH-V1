import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileCode2,
  Layers,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Workflow,
  XCircle,
} from 'lucide-react';
import type {
  DesignIndustryId,
  FactoryCapabilityMatrixItem,
  FactoryPipelineRun,
  FactoryStageStatus,
  Lang,
  RoleId,
} from '../types.ts';
import { tr } from '../i18n.ts';
import {
  approveFactoryV392Run,
  controlFactoryV392Run,
  fetchFactoryV392Artifact,
  fetchFactoryV392Overview,
  launchFactoryV392CustomerZero,
  launchFactoryV392Run,
  type FactoryV392OverviewResponse,
} from '../api.ts';

interface AutonomousFactoryCenterProps {
  lang: Lang;
  role: RoleId;
  onRefreshHub: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type DetailTab = 'pipeline' | 'preview' | 'artifacts' | 'capabilities' | 'logs';

const STAGE_STATUS_META: Record<FactoryStageStatus, { labelVi: string; labelEn: string; cls: string }> = {
  pending: { labelVi: 'Chờ chạy', labelEn: 'Pending', cls: 'text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700' },
  running: { labelVi: 'Đang chạy', labelEn: 'Running', cls: 'text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
  completed: { labelVi: 'Đạt', labelEn: 'Completed', cls: 'text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' },
  repaired: { labelVi: 'Đã tự sửa', labelEn: 'Repaired', cls: 'text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800' },
  waiting_owner_approval: { labelVi: 'Chờ Owner', labelEn: 'Owner Gate', cls: 'text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
  blocked: { labelVi: 'Bị chặn (env)', labelEn: 'Blocked (env)', cls: 'text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
  failed: { labelVi: 'Lỗi', labelEn: 'Failed', cls: 'text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800' },
};

const CAP_STATUS_META: Record<FactoryCapabilityMatrixItem['status'], { labelVi: string; cls: string }> = {
  REAL_EXECUTABLE: { labelVi: 'Thực thi thật', cls: 'text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' },
  CONFIGURED_NOT_LIVE_VERIFIED: { labelVi: 'Đã cấu hình (chưa probe)', cls: 'text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
  BLOCKED_MISSING_ENV: { labelVi: 'Thiếu biến môi trường', cls: 'text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
  MANUAL_OWNER_GATE: { labelVi: 'Bắt buộc Owner duyệt', cls: 'text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700' },
};

function renderStageIcon(status: FactoryStageStatus) {
  if (status === 'completed' || status === 'repaired') return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  if (status === 'blocked' || status === 'waiting_owner_approval') return <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
  if (status === 'failed') return <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />;
  if (status === 'running') return <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />;
  return <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
}

export const AutonomousFactoryCenter: React.FC<AutonomousFactoryCenterProps> = ({
  lang,
  role,
  onRefreshHub,
  onNotify,
}) => {
  const [overview, setOverview] = useState<FactoryV392OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [idea, setIdea] = useState('');
  const [industryId, setIndustryId] = useState<DesignIndustryId | ''>('');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('pipeline');
  const [selectedFile, setSelectedFile] = useState<string>('changes.diff');
  const [artifactText, setArtifactText] = useState<string>('');
  const [artifactSha, setArtifactSha] = useState<string>('');
  const [artifactLoading, setArtifactLoading] = useState(false);

  const canOperate = role === 'owner' || role === 'administrator' || role === 'operator';
  const isOwner = role === 'owner';

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchFactoryV392Overview();
      setOverview(data);
      setSelectedRunId((prev) => {
        if (prev && data.state.runs.some((r) => r.id === prev)) return prev;
        return data.state.runs[0]?.id || null;
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : tr(lang, 'Không tải được dữ liệu Nhà máy V3.9.2', 'Failed to load V3.9.2 Factory'), 'error');
    } finally {
      setLoading(false);
    }
  }, [lang, onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Real Server-Sent Events stream (NO fake setInterval polling)
  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const es = new EventSource('/api/v392/factory/stream');
    es.addEventListener('init', () => setSseConnected(true));
    es.addEventListener('run:created', () => {
      void loadOverview();
    });
    es.addEventListener('stage:updated', () => {
      void loadOverview();
    });
    es.addEventListener('run:updated', () => {
      void loadOverview();
      void onRefreshHub();
    });
    es.onerror = () => setSseConnected(false);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [loadOverview, onRefreshHub]);

  const activeRun: FactoryPipelineRun | null = useMemo(() => {
    const runs = overview?.state.runs || [];
    if (!runs.length) return null;
    return runs.find((r) => r.id === selectedRunId) || runs[0];
  }, [overview, selectedRunId]);

  const loadArtifact = useCallback(async (run: FactoryPipelineRun, relativePath: string) => {
    setArtifactLoading(true);
    setSelectedFile(relativePath);
    try {
      const res = await fetchFactoryV392Artifact(run.id, relativePath);
      setArtifactText(res.content);
      setArtifactSha(res.sha256);
    } catch {
      if (relativePath === 'changes.diff' && run.unifiedDiff) {
        setArtifactText(run.unifiedDiff);
        setArtifactSha('inline-diff');
      } else if (relativePath === 'PR_PACKAGE.md' && run.prPackageMarkdown) {
        setArtifactText(run.prPackageMarkdown);
        setArtifactSha('inline-pr');
      } else {
        setArtifactText(tr(lang, 'Không tìm thấy nội dung tệp trong sandbox.', 'Artifact content not found in sandbox.'));
        setArtifactSha('');
      }
    } finally {
      setArtifactLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    if (detailTab === 'artifacts' && activeRun) {
      void loadArtifact(activeRun, selectedFile);
    }
  }, [detailTab, activeRun?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLaunchIdea = async () => {
    if (!canOperate) {
      onNotify(tr(lang, 'Vai trò hiện tại chỉ có quyền xem.', 'Current role is read-only.'), 'error');
      return;
    }
    if (idea.trim().length < 6) {
      onNotify(tr(lang, 'Vui lòng nhập ý tưởng tối thiểu 6 ký tự.', 'Please enter an idea (min 6 chars).'), 'error');
      return;
    }
    setBusyAction('launch');
    try {
      const res = await launchFactoryV392Run({
        idea: idea.trim(),
        industryId: industryId || null,
        forceNew: false,
      });
      setSelectedRunId(res.run.id);
      await loadOverview();
      await onRefreshHub();
      onNotify(
        res.idempotent
          ? tr(lang, 'Đã mở lại phiên chạy trùng idempotency (tiết kiệm quota).', 'Reopened matching idempotent run.')
          : tr(lang, `Đã thực thi xong 16 giai đoạn cho "${res.run.productName}".`, `Completed 16-stage sandbox run for "${res.run.productName}".`)
      );
      setDetailTab('pipeline');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Run failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLaunchCustomerZero = async () => {
    if (!canOperate) {
      onNotify(tr(lang, 'Vai trò hiện tại chỉ có quyền xem.', 'Current role is read-only.'), 'error');
      return;
    }
    setBusyAction('cz');
    try {
      const res = await launchFactoryV392CustomerZero({ forceNew: false });
      setSelectedRunId(res.run.id);
      await loadOverview();
      await onRefreshHub();
      setDetailTab('preview');
      onNotify(
        tr(
          lang,
          'Đã chạy Customer Zero BĐS Việt Nam (DEMO cô lập, không chạm NESTRA).',
          'Executed Vietnam Real Estate Customer Zero in isolated sandbox (NESTRA untouched).'
        )
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Customer Zero failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleControl = async (action: 'pause' | 'resume' | 'cancel' | 'retry') => {
    if (!activeRun || !canOperate) return;
    setBusyAction(action);
    try {
      await controlFactoryV392Run(activeRun.id, action);
      await loadOverview();
      onNotify(tr(lang, `Đã thực hiện "${action}".`, `Applied "${action}".`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Control failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleApprove = async () => {
    if (!activeRun || !isOwner) return;
    setBusyAction('approve');
    try {
      await approveFactoryV392Run(activeRun.id);
      await loadOverview();
      await onRefreshHub();
      onNotify(tr(lang, 'Owner đã phê duyệt bàn giao sandbox (không tự động deploy production).', 'Owner approved sandbox handoff (production untouched).'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Approve failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const summary = overview?.summary;
  const previewUrl = activeRun ? `/api/v392/factory/runs/${encodeURIComponent(activeRun.id)}/preview-app/` : '';

  if (loading && !overview) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        {tr(lang, 'Đang tải Nhà máy Phần mềm Tự hành V3.9.2...', 'Loading Autonomous Software Factory V3.9.2...')}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Command Input Header */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Workflow className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{tr(lang, 'Autonomous Software Factory · 16 giai đoạn / 18 AI Agent', 'Autonomous Software Factory · 16 Stages / 18 AI Agents')}</span>
            </h2>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                lang,
                'Sinh mã đa tệp thật, chạy node --check, node --test, quét bảo mật & preview cô lập trong sandbox — không sửa đổi dự án hiện hữu.',
                'Real multi-file generation, node --check, node --test, static security scan & isolated sandbox preview — existing projects untouched.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px] font-medium">
            <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border ${sseConnected ? 'text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' : 'text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${sseConnected ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              {sseConnected ? 'SSE Live' : 'SSE Off'}
            </span>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              {tr(lang, 'Làm mới', 'Refresh')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
          <input
            type="text"
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder={tr(lang, 'Nhập ý tưởng web app (vd: Quản lý phòng khám nha khoa, CRM nội bộ, SaaS logistics...)', 'Describe your web app idea (e.g., dental clinic manager, internal CRM, logistics SaaS...)')}
            className="lg:col-span-6 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
          <select
            value={industryId}
            onChange={(e) => setIndustryId(e.target.value as DesignIndustryId | '')}
            className="lg:col-span-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="">{tr(lang, 'Tự nhận diện ngành', 'Auto industry')}</option>
            <option value="realestate">{tr(lang, 'Bất động sản', 'Real Estate')}</option>
            <option value="saas">SaaS / B2B</option>
            <option value="finance">{tr(lang, 'Tài chính', 'Finance')}</option>
            <option value="ecommerce">{tr(lang, 'Thương mại điện tử', 'E-commerce')}</option>
            <option value="erp">ERP / Ops</option>
          </select>
          <button
            type="button"
            disabled={!canOperate || busyAction !== null}
            onClick={() => void handleLaunchIdea()}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white px-3 py-2 text-xs font-medium hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {busyAction === 'launch' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {tr(lang, 'Chạy 16 giai đoạn', 'Run 16 Stages')}
          </button>
          <button
            type="button"
            disabled={!canOperate || busyAction !== null}
            onClick={() => void handleLaunchCustomerZero()}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 px-3 py-2 text-xs font-medium hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {busyAction === 'cz' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {tr(lang, 'BĐS Demo (Sandbox)', 'Real Estate Demo')}
          </button>
        </div>
      </section>

      {/* Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tr(lang, 'Phiên chạy / Chờ duyệt', 'Runs / Owner Gate')}</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {summary?.totalRuns ?? 0} <span className="text-xs font-normal text-amber-600 dark:text-amber-400">/ {summary?.waitingApprovalCount ?? 0}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tr(lang, 'Agent / Giai đoạn chuẩn', 'Canonical Agents / Stages')}</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {summary?.canonicalAgentsCount ?? 18} <span className="text-xs font-normal text-slate-400">/ {summary?.stagesPerPipeline ?? 16}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tr(lang, 'Kiểm thử thật (Phiên chọn)', 'Real QA (Selected Run)')}</div>
          <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white flex items-center gap-2">
            {activeRun ? (
              <>
                <span className={activeRun.testsPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                  {activeRun.testsPassed ? 'TEST PASS' : 'TEST FAIL'}
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className={activeRun.securityScan?.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {activeRun.securityScan?.passed ? 'SEC 0' : `SEC ${activeRun.securityScan?.findings.length ?? 0}`}
                </span>
              </>
            ) : (
              <span className="text-slate-400 font-normal">—</span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{tr(lang, 'Token dùng / Blockers', 'Tokens Used / Blockers')}</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {(activeRun?.tokensUsed ?? summary?.totalTokensUsed ?? 0).toLocaleString()}
            <span className="text-xs font-normal text-amber-600 dark:text-amber-400 ml-1.5">
              ({activeRun?.blockersVi.length ?? 0} {tr(lang, 'chờ env', 'env')})
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Runs List + Active Run Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Runs List */}
        <aside className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {tr(lang, 'Lịch sử phiên chạy', 'Run History')}
            </span>
            <span className="text-[11px] tabular-nums text-slate-400">{overview?.state.runs.length ?? 0}</span>
          </div>
          {(overview?.state.runs.length ?? 0) === 0 ? (
            <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>{tr(lang, 'Chưa có phiên chạy nào.', 'No runs yet.')}</p>
              <p className="text-[11px]">{tr(lang, 'Bấm "BĐS Demo (Sandbox)" để chạy kiểm thử Customer Zero 16 giai đoạn.', 'Click "Real Estate Demo" to run the 16-stage Customer Zero sandbox.')}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
              {overview!.state.runs.map((r) => {
                const selected = r.id === activeRun?.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRunId(r.id)}
                    className={`w-full text-left p-3 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-l-2 border-l-emerald-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{r.productName}</span>
                      <span className="text-[11px] tabular-nums text-slate-500 shrink-0">{r.progressPct}%</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{r.industryNameVi} · {r.files.length} files</span>
                      <span className="shrink-0 font-medium">{r.status === 'waiting_owner_approval' ? 'Owner Gate' : r.status}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right: Active Run Command View */}
        <div className="xl:col-span-9 space-y-3 min-w-0">
          {!activeRun ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                {tr(lang, 'Ma trận năng lực thực thi V3.9.2 (Trung thực)', 'V3.9.2 Execution Capability Matrix')}
              </h3>
              <CapabilityMatrixTable items={overview?.capabilityMatrix || []} lang={lang} />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {/* Run Header + Controls */}
              <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{activeRun.productName}</h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{activeRun.id}</span>
                    {activeRun.demoDataLabeled && (
                      <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300">
                        DEMO SANDBOX
                      </span>
                    )}
                  </div>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {tr(lang, 'Signature Gate:', 'Signature Gate:')}{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {activeRun.signatureEvaluation?.status || 'NOT_EVALUATED'}
                      {activeRun.signatureEvaluation?.verifiedScore !== null && activeRun.signatureEvaluation
                        ? ` (${activeRun.signatureEvaluation.verifiedScore}/100 · ${activeRun.signatureEvaluation.evaluatedWeightPct}% đo thật)`
                        : ''}
                    </span>
                    {' · '}
                    {tr(lang, 'Tự nâng cấp gói:', 'Auto-upgrade:')} <span className="font-medium">OFF</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {canOperate && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleControl(activeRun.status === 'paused' ? 'resume' : 'pause')}
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {activeRun.status === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                        {activeRun.status === 'paused' ? tr(lang, 'Tiếp tục', 'Resume') : tr(lang, 'Tạm dừng', 'Pause')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleControl('retry')}
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {tr(lang, 'Thử lại', 'Retry')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleControl('cancel')}
                        disabled={busyAction !== null || activeRun.status === 'cancelled'}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-[11.5px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Square className="w-3 h-3" />
                        {tr(lang, 'Hủy', 'Cancel')}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={!isOwner || busyAction !== null || Boolean(activeRun.ownerApprovedAt)}
                    onClick={() => void handleApprove()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11.5px] font-medium hover:bg-emerald-600 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    title={isOwner ? undefined : tr(lang, 'Chỉ Owner mới có quyền phê duyệt', 'Owner role required')}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {activeRun.ownerApprovedAt
                      ? tr(lang, 'Owner đã duyệt', 'Owner Approved')
                      : tr(lang, 'Phê duyệt Sandbox (Owner)', 'Approve Sandbox')}
                  </button>
                </div>
              </div>

              {/* Sub-tabs */}
              <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center gap-1 overflow-x-auto max-w-full">
                {([
                  { id: 'pipeline', labelVi: '16 giai đoạn', labelEn: '16 Stages', icon: Layers },
                  { id: 'preview', labelVi: 'Preview sống', labelEn: 'Live Preview', icon: Eye },
                  { id: 'artifacts', labelVi: `Tệp & Diff (${activeRun.files.length})`, labelEn: `Artifacts (${activeRun.files.length})`, icon: FileCode2 },
                  { id: 'capabilities', labelVi: 'Blockers & Kết nối', labelEn: 'Blockers & Matrix', icon: ShieldAlert },
                  { id: 'logs', labelVi: `Nhật ký (${activeRun.logs.length})`, labelEn: `Logs (${activeRun.logs.length})`, icon: Terminal },
                ] as const).map((t) => {
                  const Icon = t.icon;
                  const active = detailTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDetailTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tr(lang, t.labelVi, t.labelEn)}
                    </button>
                  );
                })}
              </div>

              {/* Detail Body */}
              <div className="p-3.5">
                {detailTab === 'pipeline' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-2 font-medium w-10">#</th>
                          <th className="py-2 pr-3 font-medium">{tr(lang, 'Giai đoạn', 'Stage')}</th>
                          <th className="py-2 pr-3 font-medium whitespace-nowrap">{tr(lang, 'Agent', 'Agent')}</th>
                          <th className="py-2 pr-3 font-medium whitespace-nowrap">{tr(lang, 'Trạng thái', 'Status')}</th>
                          <th className="py-2 pr-3 font-medium">{tr(lang, 'Kết quả / Bằng chứng', 'Output / Evidence')}</th>
                          <th className="py-2 text-right font-medium whitespace-nowrap">{tr(lang, 'Thời gian', 'Time')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {activeRun.stages.map((s) => {
                          const meta = STAGE_STATUS_META[s.status];
                          return (
                            <tr key={s.code} className="align-top hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                              <td className="py-2 pr-2 font-mono tabular-nums text-slate-400">{String(s.stageNumber).padStart(2, '0')}</td>
                              <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">{tr(lang, s.titleVi, s.titleEn)}</td>
                              <td className="py-2 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">{s.agentCodes.join(', ')}</td>
                              <td className="py-2 pr-3 whitespace-nowrap">
                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-medium ${meta.cls}`}>
                                  {renderStageIcon(s.status)}
                                  {tr(lang, meta.labelVi, meta.labelEn)}
                                </span>
                              </td>
                              <td className="py-2 pr-3 text-slate-600 dark:text-slate-300 min-w-[240px]">
                                <div>{s.outputSummaryVi || s.acceptanceCriteriaVi}</div>
                                {s.blockerVi && <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">Blocker: {s.blockerVi}</div>}
                              </td>
                              <td className="py-2 text-right font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                                {s.durationMs ? `${s.durationMs}ms` : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailTab === 'preview' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-slate-300">
                        {tr(lang, 'Ứng dụng sinh thật trong sandbox (tách biệt hoàn toàn khỏi NESTRA & DB thật).', 'Real generated sandbox app (isolated from NESTRA & production DB).')}
                      </span>
                      <a
                        href={previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                      >
                        {tr(lang, 'Mở tab mới', 'Open standalone')}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white">
                      <iframe
                        title={activeRun.productName}
                        src={previewUrl}
                        className="w-full h-[540px] border-0 bg-white"
                      />
                    </div>
                  </div>
                )}

                {detailTab === 'artifacts' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                    <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-[460px] overflow-y-auto">
                      {activeRun.files.map((f) => (
                        <button
                          key={f.relativePath}
                          type="button"
                          onClick={() => void loadArtifact(activeRun, f.relativePath)}
                          className={`w-full text-left px-2.5 py-2 text-[11.5px] cursor-pointer flex items-center justify-between gap-2 ${
                            selectedFile === f.relativePath
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-medium text-emerald-800 dark:text-emerald-200'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <span className="font-mono truncate">{f.relativePath}</span>
                          <span className="text-[10.5px] tabular-nums text-slate-400 shrink-0">{f.bytes}B</span>
                        </button>
                      ))}
                    </div>
                    <div className="lg:col-span-8 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                        <span className="font-mono truncate">{selectedFile}</span>
                        <span className="font-mono shrink-0">{artifactSha ? `sha256:${artifactSha.slice(0, 12)}` : ''}</span>
                      </div>
                      <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3 text-[11px] font-mono leading-relaxed overflow-auto max-h-[430px] whitespace-pre-wrap break-words">
                        {artifactLoading ? 'Đang tải nội dung...' : artifactText}
                      </pre>
                    </div>
                  </div>
                )}

                {detailTab === 'capabilities' && (
                  <div className="space-y-4">
                    {activeRun.blockersVi.length > 0 && (
                      <div className="rounded-lg border border-amber-200 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/30 p-3 space-y-1.5">
                        <div className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                          {tr(lang, 'Blockers hiện tại (trung thực)', 'Current Blockers')}
                        </div>
                        <ul className="list-disc pl-4 text-xs text-amber-900 dark:text-amber-100 space-y-1">
                          {activeRun.blockersVi.map((b, i) => <li key={i}>{b}</li>)}
                        </ul>
                      </div>
                    )}
                    <CapabilityMatrixTable items={overview?.capabilityMatrix || []} lang={lang} />
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        {tr(lang, 'Lộ trình miễn phí đề xuất (CODE FIRST – SERVICES LAST)', 'Recommended Free-Tier Path')}
                      </div>
                      <ul className="list-disc pl-4 text-slate-600 dark:text-slate-300 space-y-0.5">
                        {activeRun.freeTierRecommendationsVi.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  </div>
                )}

                {detailTab === 'logs' && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 p-3 font-mono text-[11px] max-h-[440px] overflow-y-auto space-y-1">
                    {activeRun.logs.map((l) => (
                      <div key={l.id} className="flex items-start gap-2">
                        <span className="text-slate-500 shrink-0">{l.at.slice(11, 19)}</span>
                        <span className="text-emerald-400 shrink-0">[{l.agentCode}]</span>
                        <span className={l.level === 'error' ? 'text-rose-400' : l.level === 'warn' ? 'text-amber-300' : 'text-slate-200'}>
                          {l.messageVi}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const CapabilityMatrixTable: React.FC<{ items: FactoryCapabilityMatrixItem[]; lang: Lang }> = ({ items, lang }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left border-collapse text-xs">
      <thead>
        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <th className="py-2 pr-3 font-medium">{tr(lang, 'Năng lực', 'Capability')}</th>
          <th className="py-2 pr-3 font-medium whitespace-nowrap">{tr(lang, 'Trạng thái', 'Status')}</th>
          <th className="py-2 pr-3 font-medium">{tr(lang, 'Bằng chứng / Ghi chú', 'Evidence / Note')}</th>
          <th className="py-2 font-medium">{tr(lang, 'Gói miễn phí', 'Free Tier')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((c) => {
          const meta = CAP_STATUS_META[c.status];
          return (
            <tr key={c.capabilityId} className="align-top">
              <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100 min-w-[180px]">{c.labelVi}</td>
              <td className="py-2 pr-3 whitespace-nowrap">
                <span className={`inline-flex px-1.5 py-0.5 rounded border text-[10.5px] font-medium ${meta.cls}`}>{meta.labelVi}</span>
              </td>
              <td className="py-2 pr-3 text-slate-600 dark:text-slate-300 min-w-[200px]">{c.evidenceVi}</td>
              <td className="py-2 text-slate-500 dark:text-slate-400 min-w-[140px]">{c.freeTierPathVi}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
