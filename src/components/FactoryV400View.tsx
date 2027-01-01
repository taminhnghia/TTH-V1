import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  FileCode2,
  Layers,
  Loader2,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Monitor,
  Smartphone,
  BookOpen,
  Download,
} from 'lucide-react';
import type {
  Lang,
  ModuleId,
  RoleId,
  V400IndustryId,
  V400ProductSpecification,
  V400RunRecord,
} from '../types.ts';
import { tr } from '../i18n.ts';
import {
  analyzeV400Idea,
  approveV400Run,
  checkV400EnvNames,
  controlV400Run,
  fetchFactoryV400Overview,
  fetchV400Artifact,
  launchFactoryV400Run,
  launchV400CustomerZero,
  prepareV400ReportSlot,
  updateV400ImprovementStatus,
  type FactoryV400OverviewResponse,
} from '../api.ts';

type V400SubTab = 'dag' | 'customer_zero' | 'quality' | 'artifacts' | 'deploy' | 'portfolio';

interface Props {
  lang: Lang;
  role: RoleId;
  onRefreshHub: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
  onNavigate?: (m: ModuleId, projectId?: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  completed: 'text-emerald-700 dark:text-emerald-400',
  completed_sandbox: 'text-emerald-700 dark:text-emerald-400',
  repaired: 'text-sky-700 dark:text-sky-400',
  completed_with_blockers: 'text-amber-700 dark:text-amber-400',
  waiting_owner_approval: 'text-indigo-700 dark:text-indigo-400',
  running: 'text-blue-700 dark:text-blue-400',
  blocked: 'text-amber-700 dark:text-amber-400',
  LIVE: 'text-emerald-700 dark:text-emerald-400',
  BLOCKED: 'text-amber-700 dark:text-amber-400',
  OFFLINE: 'text-slate-500 dark:text-slate-400',
  failed: 'text-rose-700 dark:text-rose-400',
  cancelled: 'text-slate-500 dark:text-slate-400',
  paused: 'text-amber-700 dark:text-amber-400',
};

export const FactoryV400View: React.FC<Props> = ({ lang, role, onRefreshHub, onNotify, onNavigate }) => {
  const [overview, setOverview] = useState<FactoryV400OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<V400SubTab>('dag');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [ideaInput, setIdeaInput] = useState(
    'Tạo web app thương mại điện tử bán cà phê rang xay Việt Nam, có giỏ hàng, khuyến mãi, đơn hàng, tồn kho và báo cáo doanh thu.'
  );
  const [selectedIndustry, setSelectedIndustry] = useState<V400IndustryId | 'auto'>('auto');
  const [useAiEnrich, setUseAiEnrich] = useState(false);
  const [analyzedSpec, setAnalyzedSpec] = useState<V400ProductSpecification | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const [artifactPath, setArtifactPath] = useState<string>('db/schema.sql');
  const [artifactContent, setArtifactContent] = useState<string>('');
  const [artifactSource, setArtifactSource] = useState<string>('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [envCheckResult, setEnvCheckResult] = useState<Array<{ name: string; present: boolean; noteVi: string }> | null>(null);

  const canOperate = role === 'owner' || role === 'administrator' || role === 'operator';
  const isOwner = role === 'owner';

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchFactoryV400Overview();
      setOverview(data);
      setSelectedRunId((prev) => {
        if (prev && data.state.runs.some((r) => r.id === prev)) return prev;
        return data.state.runs[0]?.id || null;
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : tr(lang, 'Không tải được dữ liệu V4.0', 'Failed to load V4.0 Factory'), 'error');
    } finally {
      setLoading(false);
    }
  }, [lang, onNotify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const es = new EventSource('/api/v400/stream');
    es.addEventListener('init', () => setSseConnected(true));
    es.addEventListener('run:updated', () => {
      loadOverview();
    });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, [loadOverview]);

  const activeRun: V400RunRecord | null = useMemo(() => {
    if (!overview) return null;
    return overview.state.runs.find((r) => r.id === selectedRunId) || overview.state.runs[0] || null;
  }, [overview, selectedRunId]);

  const loadArtifact = useCallback(async (runId: string, relPath: string) => {
    setArtifactPath(relPath);
    try {
      const res = await fetchV400Artifact(runId, relPath);
      setArtifactContent(res.content);
      setArtifactSource(res.source);
    } catch (err) {
      setArtifactContent('');
      onNotify(err instanceof Error ? err.message : 'Không đọc được artifact', 'error');
    }
  }, [onNotify]);

  const handleAnalyzeIdea = async () => {
    if (ideaInput.trim().length < 4) return;
    setBusyAction('analyze');
    try {
      const res = await analyzeV400Idea({
        idea: ideaInput,
        industryId: selectedIndustry === 'auto' ? null : selectedIndustry,
        useAi: useAiEnrich,
      });
      setAnalyzedSpec(res.spec);
      onNotify(tr(lang, `Đã phân tích ý tưởng: ${res.spec.productName} (${res.spec.industryNameVi})`, `Analyzed: ${res.spec.productName}`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Analyze failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLaunchRun = async () => {
    if (!canOperate) return;
    setBusyAction('launch');
    try {
      const res = await launchFactoryV400Run({
        idea: ideaInput,
        industryId: selectedIndustry === 'auto' ? null : selectedIndustry,
        forceNew: false,
        useAi: useAiEnrich,
      });
      await loadOverview();
      await onRefreshHub();
      setSelectedRunId(res.run.id);
      onNotify(tr(lang, `Hoàn tất DAG 18 Agent cho ${res.run.spec.productName}.`, `Completed 18-agent DAG for ${res.run.spec.productName}.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Launch failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLaunchCustomerZero = async (slot: 'A_REAL_ESTATE' | 'B_COFFEE_ECOMMERCE' | 'C_EDUCATION' | 'ALL') => {
    if (!canOperate) return;
    setBusyAction(`cz-${slot}`);
    try {
      const res = await launchV400CustomerZero(slot, false);
      await loadOverview();
      await onRefreshHub();
      if (res.run) setSelectedRunId(res.run.id);
      else if (res.runs?.[0]) setSelectedRunId(res.runs[0].id);
      setSubTab('customer_zero');
      onNotify(tr(lang, `Đã chạy xong Customer Zero (${slot}) trong sandbox cô lập.`, `Customer Zero (${slot}) finished in isolated sandbox.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Customer Zero failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleControl = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!activeRun || !canOperate) return;
    setBusyAction(`ctrl-${action}`);
    try {
      await controlV400Run(activeRun.id, action);
      await loadOverview();
      onNotify(tr(lang, `Đã thực thi lệnh "${action}".`, `Action "${action}" applied.`));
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
      await approveV400Run(activeRun.id);
      await loadOverview();
      await onRefreshHub();
      onNotify(tr(lang, 'Owner đã phê duyệt cổng bàn giao sandbox V4.0.', 'Owner approved V4.0 sandbox handoff gate.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Approve failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckEnv = async () => {
    if (!canOperate) return;
    setBusyAction('env');
    try {
      const res = await checkV400EnvNames();
      setEnvCheckResult(res.items);
      onNotify(tr(lang, `Đã kiểm tra ${res.items.length} biến môi trường (ẩn toàn bộ giá trị bí mật).`, `Checked ${res.items.length} env names.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Env check failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrepareSlot = async (slot: '08:30' | '13:30' | '21:00') => {
    if (!canOperate) return;
    setBusyAction(`slot-${slot}`);
    try {
      await prepareV400ReportSlot(slot);
      await loadOverview();
      onNotify(tr(lang, `Đã tạo bản chụp báo cáo ${slot} VN.`, `Prepared ${slot} VN snapshot.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Prepare failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImprovementStatus = async (id: string, status: 'approved' | 'applied_sandbox' | 'dismissed') => {
    if (!canOperate) return;
    try {
      await updateV400ImprovementStatus(id, status);
      await loadOverview();
      onNotify(tr(lang, `Đã cập nhật đề xuất: ${status}`, `Updated proposal: ${status}`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  if (loading || !overview) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        {tr(lang, 'Đang tải Nhà máy Phần mềm Tự hành V4.0...', 'Loading V4.0 Autonomous Software Factory...')}
      </div>
    );
  }

  const subTabs: Array<{ id: V400SubTab; labelVi: string; labelEn: string }> = [
    { id: 'dag', labelVi: 'Ý tưởng & 18 Agent DAG', labelEn: 'Idea & 18-Agent DAG' },
    { id: 'customer_zero', labelVi: '3 Customer Zero & Preview', labelEn: '3 Customer Zero & Preview' },
    { id: 'quality', labelVi: 'Signature 95 & QA', labelEn: 'Signature 95 & QA' },
    { id: 'artifacts', labelVi: 'Artifact & Hàng đợi', labelEn: 'Artifacts & Queue' },
    { id: 'deploy', labelVi: 'Triển khai & Setup', labelEn: 'Deploy & Setup' },
    { id: 'portfolio', labelVi: 'Báo cáo & Cải tiến', labelEn: 'Reports & Improvements' },
  ];

  const dagNodesToShow = activeRun ? activeRun.dagNodes : overview.dagBlueprint;
  const waves = [0, 1, 2, 3, 4, 5];

  return (
    <div className="space-y-4">
      {/* Header KPI Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                {tr(lang, 'TIM TECH HUB V4.0 — Real Autonomous Software Factory', 'TIM TECH HUB V4.0 — Real Autonomous Software Factory')}
              </h2>
              <span className={`text-[11px] font-mono ${sseConnected ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
                {sseConnected ? 'SSE live' : 'SSE offline'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                lang,
                '20 ngành nghề • 18 AI Agent chạy theo DAG 6 wave • 3 ứng dụng Customer Zero độc lập (DEMO cô lập) • Signature Gate 95/100 trung thực.',
                '20 industries • 18 canonical agents across a 6-wave DAG • 3 isolated Customer Zero apps (DEMO) • Evidence-only Signature Gate 95/100.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {onNavigate && (
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.setItem('tth-wiki-chapter', 'W07');
                  } catch {
                    // ignore storage error
                  }
                  onNavigate('knowledge_base');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                {tr(lang, 'Trợ giúp V4.0', 'V4.0 Guide')}
              </button>
            )}
            {activeRun && (
              <a
                href={`/api/v400/runs/${encodeURIComponent(activeRun.id)}/handoff-doc`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {tr(lang, 'Tải gói bàn giao (.md)', 'Handoff (.md)')}
              </a>
            )}
            <button
              onClick={() => handleLaunchCustomerZero('ALL')}
              disabled={!canOperate || Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white px-3 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {busyAction === 'cz-ALL' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
              {tr(lang, 'Chạy đủ 3 Customer Zero', 'Run All 3 Customer Zero')}
            </button>
            <button
              onClick={loadOverview}
              aria-label={tr(lang, 'Làm mới V4.0', 'Refresh V4.0')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-[11px] text-slate-500">{tr(lang, 'Ngành nghề', 'Industries')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">{overview.summary.industriesCount}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">{tr(lang, 'AI Agent duy nhất', 'Canonical Agents')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">{overview.summary.canonicalAgentsCount}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">{tr(lang, 'Phiên chạy đã lưu', 'Saved Runs')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">{overview.summary.totalRuns}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">{tr(lang, 'Customer Zero', 'Customer Zero')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">{overview.summary.customerZeroCount}/3</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">{tr(lang, 'Artifact bền vững', 'Durable Artifacts')}</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">{overview.summary.durableArtifactsCount}</div>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 overflow-x-auto max-w-full border-b border-slate-200 dark:border-slate-800 pb-1">
        {subTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-t-md whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
              subTab === t.id
                ? 'border-[#0B1E3B] dark:border-blue-400 text-slate-900 dark:text-white'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {lang === 'vi' ? t.labelVi : t.labelEn}
          </button>
        ))}
      </div>

      {/* Run selector bar when runs exist */}
      {overview.state.runs.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto text-xs pb-1">
          <span className="text-slate-500 shrink-0">{tr(lang, 'Phiên chạy:', 'Run:')}</span>
          {overview.state.runs.map((r) => (
            <button
              key={r.id}
              onClick={() => setSelectedRunId(r.id)}
              className={`px-2.5 py-1 rounded-md border whitespace-nowrap shrink-0 cursor-pointer ${
                activeRun?.id === r.id
                  ? 'border-[#0B1E3B] dark:border-blue-500 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              {r.customerZeroSlot ? `[${r.customerZeroSlot.slice(0, 1)}] ` : ''}
              {r.spec.productName} · <span className={`font-mono ${STATUS_STYLE[r.status] || ''}`}>{r.status}</span>
            </button>
          ))}
        </div>
      )}

      {/* TAB 1: IDEA & 18 AGENT DAG */}
      {subTab === 'dag' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col md:flex-row gap-3">
              <textarea
                value={ideaInput}
                onChange={(e) => setIdeaInput(e.target.value)}
                rows={2}
                placeholder={tr(lang, 'Nhập ý tưởng sản phẩm (tiếng Việt hoặc tiếng Anh)...', 'Enter your product idea...')}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <div className="flex flex-col gap-2 md:w-56 shrink-0">
                <select
                  value={selectedIndustry}
                  onChange={(e) => setSelectedIndustry(e.target.value as V400IndustryId | 'auto')}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="auto">{tr(lang, 'Tự nhận diện (20 ngành)', 'Auto-detect (20 industries)')}</option>
                  {overview.industries.map((ind) => (
                    <option key={ind.id} value={ind.id}>
                      {lang === 'vi' ? ind.nameVi : ind.nameEn}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <button
                    onClick={handleAnalyzeIdea}
                    disabled={Boolean(busyAction)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {tr(lang, 'Phân tích', 'Analyze')}
                  </button>
                  <button
                    onClick={handleLaunchRun}
                    disabled={!canOperate || Boolean(busyAction)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white px-2.5 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === 'launch' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    {tr(lang, 'Chạy DAG', 'Run DAG')}
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={useAiEnrich}
                    onChange={(e) => setUseAiEnrich(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>{tr(lang, 'Tăng cường Gemini AI (tùy chọn)', 'Enrich with Gemini AI (opt-in)')}</span>
                </label>
              </div>
            </div>

            {analyzedSpec && (
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{analyzedSpec.productName}</div>
                  <div className="text-slate-500 mt-0.5">{analyzedSpec.industryNameVi} · <span className="font-mono">{analyzedSpec.layoutArchetype}</span></div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                    {tr(lang, `Nghiên cứu: ${analyzedSpec.marketResearchMode} · Sinh mã: ${analyzedSpec.generationMode}`, `Research: ${analyzedSpec.marketResearchMode} · Mode: ${analyzedSpec.generationMode}`)}
                  </div>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  <div className="font-medium text-slate-900 dark:text-white">{tr(lang, 'Mô hình & Thực thể', 'Model & Entities')}</div>
                  <div className="mt-0.5">{analyzedSpec.businessModelVi}</div>
                  <div className="font-mono text-[11px] text-slate-500 mt-1">{analyzedSpec.entities.map((e) => e.tableName).join(', ')}</div>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  <div className="font-medium text-slate-900 dark:text-white">{tr(lang, 'Hệ thống thương hiệu', 'Brand Tokens')}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="inline-block w-4 h-4 rounded border border-slate-300" style={{ background: analyzedSpec.brand.lightAccent }} />
                    <span className="inline-block w-4 h-4 rounded border border-slate-300" style={{ background: analyzedSpec.brand.darkAccent }} />
                    <span className="font-mono text-[11px]">{analyzedSpec.brand.displayFont}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Layers className="w-4 h-4" />
                {tr(lang, 'Sơ đồ thực thi 18 AI Agent theo 6 Wave (không trùng lặp)', '18-Agent Execution DAG (6 Waves, Zero Duplicates)')}
              </div>
              {activeRun && (
                <div className="text-[11px] font-mono text-slate-500">
                  {activeRun.spec.productName} · {activeRun.progressPct}% · {activeRun.generationMode}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {waves.map((w) => (
                <div key={w} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="text-[11px] font-semibold font-mono text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-1">
                    WAVE {w}
                  </div>
                  {dagNodesToShow.filter((n) => n.wave === w).map((node) => (
                    <div key={node.id} className="text-xs space-y-0.5 pb-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800/60">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900 dark:text-white">
                          <span className="font-mono text-slate-500 mr-1">{node.agentCode}</span>
                          {node.agentNameVi}
                        </span>
                        <span className={`font-mono text-[10.5px] ${STATUS_STYLE[node.status] || 'text-slate-500'}`}>
                          {node.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">{node.taskTitleVi}</div>
                      {node.outputSummaryVi && (
                        <div className="text-[10.5px] text-slate-500 font-mono truncate">{node.outputSummaryVi}</div>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 3 CUSTOMER ZERO & LIVE PREVIEW */}
      {subTab === 'customer_zero' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {overview.customerZeroPresets.map((p) => {
              const existingRun = overview.state.runs.find((r) => r.customerZeroSlot === p.slot);
              return (
                <div key={p.slot} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{p.slot}</span>
                      <span className="text-[10.5px] font-medium text-amber-700 dark:text-amber-400">DEMO</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1">{p.productName}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{p.idea}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {existingRun ? (
                      <button
                        onClick={() => setSelectedRunId(existingRun.id)}
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {tr(lang, 'Xem preview', 'Open preview')}
                      </button>
                    ) : null}
                    <button
                      onClick={() => handleLaunchCustomerZero(p.slot)}
                      disabled={!canOperate || Boolean(busyAction)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white px-2.5 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {busyAction === `cz-${p.slot}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      {existingRun ? tr(lang, 'Mở lại', 'Re-open') : tr(lang, 'Khởi tạo', 'Generate')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {activeRun ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-medium text-slate-900 dark:text-white">
                  {activeRun.spec.productName} <span className="font-mono text-slate-500">({activeRun.spec.layoutArchetype})</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPreviewDevice('desktop')}
                    className={`p-1.5 rounded border cursor-pointer ${previewDevice === 'desktop' ? 'border-[#0B1E3B] dark:border-blue-400 text-slate-900 dark:text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
                    title="Desktop"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setPreviewDevice('mobile')}
                    className={`p-1.5 rounded border cursor-pointer ${previewDevice === 'mobile' ? 'border-[#0B1E3B] dark:border-blue-400 text-slate-900 dark:text-white' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
                    title="Mobile 390px"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={`/api/v400/runs/${encodeURIComponent(activeRun.id)}/preview-app`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline px-2"
                  >
                    {tr(lang, 'Mở riêng ↗', 'Open full ↗')}
                  </a>
                </div>
              </div>
              <div className="bg-slate-100 dark:bg-slate-950 p-3 flex justify-center">
                <iframe
                  title={`Preview ${activeRun.spec.productName}`}
                  src={`/api/v400/runs/${encodeURIComponent(activeRun.id)}/preview-app`}
                  sandbox="allow-scripts allow-forms allow-same-origin"
                  className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg transition-all ${
                    previewDevice === 'mobile' ? 'w-[390px] h-[660px]' : 'w-full h-[640px]'
                  }`}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
              {tr(lang, 'Hãy nhấn "Chạy đủ 3 Customer Zero" hoặc khởi tạo một ứng dụng để xem giao diện sống.', 'Launch a Customer Zero app to inspect its live isolated preview.')}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SIGNATURE GATE 95 & REAL QA */}
      {subTab === 'quality' && (
        <div className="space-y-4">
          {!activeRun ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs text-slate-500">
              {tr(lang, 'Chưa có phiên chạy V4.0 nào để hiển thị bằng chứng Signature Gate 95.', 'No V4.0 run selected yet.')}
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tr(lang, 'Signature Quality Gate 95/100 (Chỉ tính bằng chứng thực tế)', 'Signature Quality Gate 95/100 (Evidence-Only)')}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {tr(
                        lang,
                        'Trọng số: Thương hiệu/UI 20 • UX 20 • Nghiệp vụ 20 • Hiệu năng 10 • Bảo mật 15 • Responsive/A11y 10 • Tài liệu 5.',
                        'Weights: Brand/UI 20 • UX 20 • Business 20 • Perf 10 • Security 15 • Responsive/A11y 10 • Docs 5.'
                      )}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                      {activeRun.signatureGate.verifiedScore ?? 0}
                      <span className="text-xs text-slate-500">/{activeRun.signatureGate.evaluatedWeightPct}</span>
                    </div>
                    <div className={`text-[11px] font-mono ${
                      activeRun.signatureGate.disqualified
                        ? 'text-rose-600'
                        : activeRun.signatureGate.status === 'PASSED_SIGNATURE'
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : 'text-amber-700 dark:text-amber-400'
                    }`}>
                      {activeRun.signatureGate.status}
                    </div>
                  </div>
                </div>

                {activeRun.signatureGate.disqualifiersVi.length > 0 && (
                  <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                    {activeRun.signatureGate.disqualifiersVi.map((d, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        {d}
                      </div>
                    ))}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse min-w-[560px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                        <th className="py-2 pr-3 font-medium">{tr(lang, 'Tiêu chí', 'Criterion')}</th>
                        <th className="py-2 px-3 font-medium">{tr(lang, 'Trạng thái', 'Status')}</th>
                        <th className="py-2 px-3 font-medium text-right">{tr(lang, 'Điểm', 'Score')}</th>
                        <th className="py-2 pl-3 font-medium">{tr(lang, 'Bằng chứng', 'Evidence')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeRun.signatureGate.criteria.map((c) => (
                        <tr key={c.id} className="border-b border-slate-100 dark:border-slate-800/70">
                          <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{c.labelVi}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">{c.status}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right">
                            {c.score === null ? '—' : c.score}/{c.maxPoints}
                          </td>
                          <td className="py-2 pl-3 text-slate-500 font-mono text-[11px]">{c.evidenceRef || tr(lang, 'Chưa chạy kiểm thử trình duyệt', 'Awaiting browser evidence')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    {tr(lang, 'Kết quả QA thật', 'Real QA Output')}
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                    <div>node --check: {activeRun.qa.syntaxChecksPassed ? 'PASS' : 'FAIL'}</div>
                    <div>node --test: {activeRun.qa.unitTestsPassed ? 'PASS' : 'FAIL'}</div>
                    <div>API test: {activeRun.qa.apiTestsPassed ? 'PASS' : 'FAIL'}</div>
                    <div>Static security: {activeRun.qa.securityScanPassed ? 'PASS' : 'FAIL'}</div>
                    <div>RLS/Tenant: {activeRun.qa.rlsPolicyCheckPassed ? 'PASS' : 'FAIL'}</div>
                    <div>VI Localization: {activeRun.qa.localizationCheckPassed ? 'PASS' : 'FAIL'}</div>
                  </div>
                  <div className="text-[11px] text-slate-500">{activeRun.qa.tenantIsolationNoteVi}</div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {tr(lang, 'Log kiểm thử node --test', 'node --test snippet')}
                  </div>
                  <pre className="text-[10.5px] font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 overflow-x-auto max-h-40 whitespace-pre-wrap">
                    {activeRun.qa.unitTestOutputSnippet || '—'}
                  </pre>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: DURABLE ARTIFACT REGISTRY & QUEUE CONTROLS */}
      {subTab === 'artifacts' && (
        <div className="space-y-4">
          {!activeRun ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-xs text-slate-500">
              {tr(lang, 'Chưa có artifact nào. Hãy chạy một phiên V4.0 trước.', 'No artifacts yet.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {tr(lang, `Tệp bền vững (${activeRun.artifacts.length})`, `Durable Files (${activeRun.artifacts.length})`)}
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => handleControl('pause')} disabled={!canOperate} title="Pause" className="p-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-40"><Pause className="w-3 h-3" /></button>
                    <button onClick={() => handleControl('resume')} disabled={!canOperate} title="Resume" className="p-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-40"><Play className="w-3 h-3" /></button>
                    <button onClick={() => handleControl('cancel')} disabled={!canOperate} title="Cancel" className="p-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-40"><Square className="w-3 h-3" /></button>
                  </div>
                </div>
                <div className="space-y-1 max-h-80 overflow-y-auto">
                  {activeRun.artifacts.map((art) => (
                    <button
                      key={art.id}
                      onClick={() => loadArtifact(activeRun.id, art.relativePath)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs border cursor-pointer ${
                        artifactPath === art.relativePath
                          ? 'border-[#0B1E3B] dark:border-blue-500 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="font-mono text-[11px] truncate flex items-center gap-1.5">
                        <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        {art.relativePath}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                        {art.bytes}B · {art.sha256.slice(0, 10)}
                      </div>
                    </button>
                  ))}
                </div>
                <button
                  onClick={handleApprove}
                  disabled={!isOwner || Boolean(activeRun.ownerApprovedAt)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 text-white py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {activeRun.ownerApprovedAt
                    ? tr(lang, `Owner đã duyệt (${activeRun.ownerApprovedBy})`, `Approved (${activeRun.ownerApprovedBy})`)
                    : tr(lang, 'Owner Phê duyệt bàn giao Sandbox', 'Owner Approve Sandbox Handoff')}
                </button>
              </div>
              <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-medium text-slate-900 dark:text-white">{artifactPath}</span>
                  {artifactSource && <span className="font-mono text-[10.5px] text-slate-500">source: {artifactSource}</span>}
                </div>
                <pre className="text-[11px] font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 overflow-auto max-h-[420px] whitespace-pre">
                  {artifactContent || tr(lang, 'Chọn một tệp bên trái để xem nội dung thật.', 'Select a file on the left to inspect its real source.')}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: DEPLOYMENT & ONE-TIME SETUP */}
      {subTab === 'deploy' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                  <th className="py-2.5 px-4 font-medium">{tr(lang, 'Dịch vụ', 'Service')}</th>
                  <th className="py-2.5 px-3 font-medium">{tr(lang, 'Trạng thái thật', 'Live Status')}</th>
                  <th className="py-2.5 px-3 font-medium">{tr(lang, 'Gói miễn phí', 'Free Tier')}</th>
                  <th className="py-2.5 px-4 font-medium">{tr(lang, 'Ghi chú & Biến cần thiết', 'Note & Required Env')}</th>
                </tr>
              </thead>
              <tbody>
                {overview.serviceReadiness.map((s) => (
                  <tr key={s.id} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{s.name}</td>
                    <td className={`py-2.5 px-3 font-mono text-[11px] font-semibold ${STATUS_STYLE[s.liveStatus] || ''}`}>{s.liveStatus}</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{s.freeTierPlanVi}</td>
                    <td className="py-2.5 px-4 text-slate-500">
                      <div>{s.noteVi}</div>
                      <div className="font-mono text-[10.5px] mt-0.5">{s.requiredEnvNames.join(', ')}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Lock className="w-3.5 h-3.5" />
                {tr(lang, 'Kiểm tra biến môi trường an toàn (chỉ tên biến, không lộ giá trị)', 'Safe Env Readiness Check (Names Only)')}
              </div>
              <button
                onClick={handleCheckEnv}
                disabled={!canOperate || busyAction === 'env'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {tr(lang, 'Kiểm tra ngay', 'Check Now')}
              </button>
            </div>
            {envCheckResult && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                {envCheckResult.map((it) => (
                  <div key={it.name} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                    <div className="font-mono text-[11px] text-slate-900 dark:text-white">{it.name}</div>
                    <div className={`text-[11px] font-medium mt-0.5 ${it.present ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                      {it.present ? 'PRESENT' : 'MISSING'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: PORTFOLIO REPORTS (08:30/13:30/21:00 VN) & CONTINUOUS IMPROVEMENTS */}
      {subTab === 'portfolio' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {overview.reportSlotsVn.map((slot) => (
              <div key={slot.slotTimeVn} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {slot.labelVi}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">read-only</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{slot.summaryVi}</p>
                <button
                  onClick={() => handlePrepareSlot(slot.slotTimeVn)}
                  disabled={!canOperate || Boolean(busyAction)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {tr(lang, 'Tạo bản chụp ngay', 'Prepare Snapshot')}
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-slate-400" />
              {tr(lang, 'Đề xuất cải tiến liên tục (SM12 — chỉ áp dụng sandbox)', 'Continuous Improvement Proposals (SM12 — Sandbox Only)')}
            </div>
            {overview.state.improvements.length === 0 ? (
              <div className="text-xs text-slate-500">{tr(lang, 'Chưa có đề xuất nào. Hãy chạy một phiên V4.0 để tự sinh.', 'No proposals yet.')}</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.state.improvements.map((imp) => (
                  <div key={imp.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{imp.titleVi}</div>
                      <div className="text-slate-500 mt-0.5">{imp.rationaleVi}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[10.5px] text-slate-500 mr-1">{imp.status}</span>
                      <button
                        onClick={() => handleImprovementStatus(imp.id, 'applied_sandbox')}
                        disabled={!canOperate}
                        className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                      >
                        {tr(lang, 'Áp dụng sandbox', 'Apply sandbox')}
                      </button>
                      <button
                        onClick={() => handleImprovementStatus(imp.id, 'dismissed')}
                        disabled={!canOperate}
                        className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                      >
                        {tr(lang, 'Bỏ qua', 'Dismiss')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
