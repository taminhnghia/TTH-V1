import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  Layers,
  Loader2,
  Lock,
  Palette,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  DesignBrandKit,
  DesignIndustryId,
  DesignStudioState,
  HubStore,
  Lang,
  RoleId,
} from '../types.ts';
import {
  auditDesignQualityApi,
  fetchDesignOverview,
  generateDesignKitApi,
  improveDesignLoopApi,
  type DesignOverviewResponse,
} from '../api.ts';
import { formatDateTime, tr } from '../i18n.ts';

interface DesignStudioViewProps {
  store: HubStore;
  lang: Lang;
  role: RoleId;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
  onSendToOrchestrator: (idea: string, projectId?: string) => void;
}

type StudioSubTab = 'brand' | 'tokens' | 'industries' | 'preview' | 'gate' | 'assets_agents' | 'history';

const SUB_TABS: Array<{ id: StudioSubTab; labelVi: string; labelEn: string }> = [
  { id: 'brand', labelVi: 'Brand Kit', labelEn: 'Brand Kit' },
  { id: 'tokens', labelVi: 'Design System', labelEn: 'Design System' },
  { id: 'industries', labelVi: '12 Ngành nghề', labelEn: '12 Industries' },
  { id: 'preview', labelVi: 'UI Preview', labelEn: 'UI Preview' },
  { id: 'gate', labelVi: 'Quality Gate (95/100)', labelEn: 'Quality Gate (95/100)' },
  { id: 'assets_agents', labelVi: 'Assets & Agents (8/18)', labelEn: 'Assets & Agents (8/18)' },
  { id: 'history', labelVi: 'Lịch sử cải tiến', labelEn: 'Improvement Runs' },
];

export const DesignStudioView: React.FC<DesignStudioViewProps> = ({
  store,
  lang,
  role,
  onRefresh,
  onNotify,
  onSendToOrchestrator,
}) => {
  const [overview, setOverview] = useState<DesignOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<StudioSubTab>('brand');

  const [idea, setIdea] = useState('');
  const [projectId, setProjectId] = useState('');
  const [industryId, setIndustryId] = useState<DesignIndustryId | ''>('');
  const [preserveExistingCip, setPreserveExistingCip] = useState(false);
  const [existingAccentHex, setExistingAccentHex] = useState('');

  const [generating, setGenerating] = useState(false);
  const [improving, setImproving] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [copiedCss, setCopiedCss] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);

  const [maxIterations, setMaxIterations] = useState(3);
  const [tokenBudget, setTokenBudget] = useState(12000);
  const [flagSecurity, setFlagSecurity] = useState(false);
  const [flagFunctional, setFlagFunctional] = useState(false);
  const [flagDataLoss, setFlagDataLoss] = useState(false);

  const canMutate = role === 'owner' || role === 'administrator' || role === 'operator';

  const loadOverview = async () => {
    setLoading(true);
    try {
      const data = await fetchDesignOverview();
      setOverview(data);
      if (data.latestPreviewHtml) setPreviewHtml(data.latestPreviewHtml);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : tr(lang, 'Không tải được Design Studio.', 'Failed to load Design Studio.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const projects = useMemo(
    () => store.projects.filter((p) => !p.isDeleted).sort((a, b) => a.code.localeCompare(b.code)),
    [store.projects]
  );

  const studioState: DesignStudioState | null = overview?.state || null;
  const activeKit: DesignBrandKit | null = studioState?.brandKits[0] || null;
  const activeDs = activeKit ? studioState?.designSystems.find((d) => d.brandKitId === activeKit.id) || null : null;
  const activeUx = activeKit ? studioState?.uxReports.find((u) => u.industryId === activeKit.industryId) || studioState?.uxReports[0] || null : null;
  const activeAssets = activeKit ? studioState?.assetPlans.find((a) => a.brandKitId === activeKit.id) || studioState?.assetPlans[0] || null : null;
  const latestAudit = studioState?.qualityReports[0] || null;

  const handleSelectProject = (val: string) => {
    setProjectId(val);
    if (val) {
      setPreserveExistingCip(true);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) {
      onNotify(tr(lang, 'Vai trò hiện tại chỉ có quyền xem.', 'Current role is read-only.'), 'error');
      return;
    }
    const cleanIdea = idea.trim();
    if (cleanIdea.length < 4) {
      onNotify(tr(lang, 'Vui lòng nhập mô tả sản phẩm tối thiểu 4 ký tự.', 'Enter at least 4 characters describing the product.'), 'error');
      return;
    }
    setGenerating(true);
    try {
      const res = await generateDesignKitApi({
        idea: cleanIdea,
        projectId: projectId || null,
        industryId: industryId || null,
        preserveExistingCip,
        existingAccentHex: existingAccentHex.trim() || null,
      });
      setPreviewHtml(res.previewHtml);
      await loadOverview();
      await onRefresh();
      setSubTab('brand');
      onNotify(tr(lang, `Đã sinh Brand Kit & Design System ngành ${res.brandKit.industryNameVi}.`, `Generated Brand Kit & Design System (${res.brandKit.industryId}).`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : tr(lang, 'Không thể sinh thiết kế.', 'Generation failed.'), 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleImprove = async () => {
    if (!activeKit) {
      onNotify(tr(lang, 'Hãy tạo Brand Kit trước khi chạy vòng lặp cải tiến.', 'Generate a Brand Kit before running the improvement loop.'), 'error');
      return;
    }
    setImproving(true);
    try {
      const res = await improveDesignLoopApi({
        brandKitId: activeKit.id,
        maxIterations,
        tokenBudget,
      });
      await loadOverview();
      await onRefresh();
      setSubTab('history');
      onNotify(tr(lang, `Đã chạy ${res.run.iterationsCompleted}/${res.run.maxIterations} vòng cải tiến (${res.run.tokensUsed.toLocaleString()} tokens).`, `Completed ${res.run.iterationsCompleted}/${res.run.maxIterations} iterations.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : tr(lang, 'Vòng lặp cải tiến lỗi.', 'Improvement loop failed.'), 'error');
    } finally {
      setImproving(false);
    }
  };

  const handleAudit = async () => {
    setAuditing(true);
    try {
      const res = await auditDesignQualityApi({
        criticalSecurityIssue: flagSecurity,
        criticalFunctionalIssue: flagFunctional,
        dataLossRisk: flagDataLoss,
      });
      await loadOverview();
      await onRefresh();
      setSubTab('gate');
      onNotify(
        tr(
          lang,
          `Signature Gate: ${res.evaluation.status}${res.evaluation.disqualified ? ' (bị loại trực tiếp)' : ' (không tự tạo điểm khi thiếu bằng chứng)'}.`,
          `Signature Gate: ${res.evaluation.status}.`
        ),
        res.evaluation.disqualified ? 'error' : 'info'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : tr(lang, 'Kiểm định chất lượng thất bại.', 'Quality audit failed.'), 'error');
    } finally {
      setAuditing(false);
    }
  };

  const handleCopyCss = async () => {
    if (!activeDs) return;
    try {
      await navigator.clipboard.writeText(activeDs.cssVariables);
      setCopiedCss(true);
      setTimeout(() => setCopiedCss(false), 1800);
    } catch {
      onNotify(tr(lang, 'Không thể sao chép vào clipboard.', 'Clipboard copy unavailable.'), 'error');
    }
  };

  const renderPaletteRow = (label: string, palette: DesignBrandKit['lightPalette']) => (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {(Object.entries(palette) as Array<[string, string]>).map(([k, hex]) => (
          <div key={k} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 bg-white dark:bg-slate-900">
            <div className="h-7 w-full rounded border border-slate-200/80 dark:border-slate-700" style={{ backgroundColor: hex }} />
            <p className="mt-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">{k}</p>
            <p className="font-mono text-[11px] text-slate-900 dark:text-white tabular-nums">{hex}</p>
          </div>
        ))}
      </div>
    </div>
  );

  if (loading && !overview) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        {tr(lang, 'Đang tải Signature Design Engine V3.9.1...', 'Loading Signature Design Engine V3.9.1...')}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Metrics */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#0B1E3B] dark:text-blue-400 shrink-0" />
              {tr(lang, 'Signature Premium Design Engine · V3.9.1', 'Signature Premium Design Engine · V3.9.1')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl">
              {tr(
                lang,
                'Sinh bản sắc thương hiệu riêng cho 12 ngành nghề, bảo toàn CIP chính thức, xuất token Light/Dark và kiểm định trung thực theo thang Signature 95/100 (dùng lại 8 vai trò trên 18 AI Agent hiện hữu).',
                'Domain-native brand kits for 12 industries, CIP lock protection, dual Light/Dark tokens, and honest Signature 95/100 gating mapped onto the 18 canonical agents.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {tr(lang, 'Làm mới', 'Refresh')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {[
            { label: tr(lang, 'Hệ thiết kế ngành', 'Industry Rules'), value: `${overview?.industries.length || 12}` },
            { label: tr(lang, 'Vai trò Design (trên 18)', 'Design Roles (of 18)'), value: `${overview?.reviewAgents.length || 8} / 18` },
            { label: tr(lang, 'Mục tiêu Signature', 'Signature Target'), value: `${overview?.targetScore || 95} / 100` },
            {
              label: tr(lang, 'Sinh ảnh tự động', 'Image Generation'),
              value: overview?.imageGenerationCapability === 'CONFIGURED_NOT_LIVE_VERIFIED' ? tr(lang, 'Chưa kích hoạt', 'Not Active') : tr(lang, 'Thủ công', 'Manual'),
            },
          ].map((m) => (
            <div key={m.label} className="rounded-lg border border-slate-200/80 dark:border-slate-800 px-3 py-2 bg-slate-50/70 dark:bg-slate-950/50">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</p>
              <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{m.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Generator Form */}
      <form onSubmit={handleGenerate} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6 space-y-1">
            <label htmlFor="design-idea-input" className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
              {tr(lang, 'Ý tưởng / yêu cầu sản phẩm', 'Product idea / brief')}
            </label>
            <input
              id="design-idea-input"
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder={tr(lang, 'Ví dụ: Nền tảng đặt tour du lịch cao cấp & quản trị lịch trình cho NTRIP...', 'e.g. Premium travel booking platform and itinerary manager...')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="lg:col-span-3 space-y-1">
            <label htmlFor="design-project-select" className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
              {tr(lang, 'Gắn dự án hiện hữu (tùy chọn)', 'Link existing project (optional)')}
            </label>
            <select
              id="design-project-select"
              value={projectId}
              onChange={(e) => handleSelectProject(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">{tr(lang, '— Sản phẩm mới —', '— New product —')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-3 space-y-1">
            <label htmlFor="design-industry-select" className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
              {tr(lang, 'Ngành nghề (12 chuẩn riêng)', 'Industry (12 distinct profiles)')}
            </label>
            <select
              id="design-industry-select"
              value={industryId}
              onChange={(e) => setIndustryId(e.target.value as DesignIndustryId | '')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">{tr(lang, 'Tự nhận diện theo nội dung', 'Auto-detect from brief')}</option>
              {(overview?.industries || []).map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {lang === 'vi' ? ind.nameVi : ind.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={preserveExistingCip}
                onChange={(e) => setPreserveExistingCip(e.target.checked)}
                className="rounded border-slate-300"
              />
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              {tr(lang, 'Bảo toàn CIP & logo chính thức', 'Preserve existing CIP & logo')}
            </label>
            {preserveExistingCip && (
              <input
                value={existingAccentHex}
                onChange={(e) => setExistingAccentHex(e.target.value)}
                placeholder="#0B1E3B"
                aria-label={tr(lang, 'Mã màu chính thức', 'Official accent hex')}
                className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] font-mono text-slate-900 dark:text-white"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!canMutate || generating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {tr(lang, 'Sinh Brand Kit & Design System', 'Generate Brand Kit & System')}
            </button>
            <button
              type="button"
              disabled={!canMutate || improving || !activeKit}
              onClick={() => void handleImprove()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {improving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
              {tr(lang, 'Chạy vòng lặp cải tiến', 'Run Improvement Loop')}
            </button>
            <button
              type="button"
              onClick={() => {
                const draft = idea.trim() || (activeKit ? `Triển khai thiết kế Signature cho ${activeKit.productName} (${activeKit.industryNameVi})` : '');
                if (!draft) {
                  onNotify(tr(lang, 'Hãy nhập ý tưởng trước khi gửi sang Orchestrator.', 'Enter a brief before sending to Orchestrator.'), 'error');
                  return;
                }
                onSendToOrchestrator(draft, projectId || activeKit?.projectCode || undefined);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {tr(lang, 'Gửi sang Orchestrator', 'Send to Orchestrator')}
            </button>
          </div>
        </div>
      </form>

      {/* Single-row scrollable Sub-tabs */}
      <div className="flex items-center gap-1 overflow-x-auto max-w-full p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-800">
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'vi' ? t.labelVi : t.labelEn}
            </button>
          );
        })}
      </div>

      {/* Sub-tab: Brand Kit */}
      {subTab === 'brand' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          {!activeKit ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                {tr(lang, 'Chưa có Brand Kit nào được tạo', 'No Brand Kit generated yet')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr(lang, 'Nhập ý tưởng ở khung trên và nhấn "Sinh Brand Kit & Design System" để khởi tạo.', 'Enter a product brief above and generate a domain-native Brand Kit.')}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {activeKit.projectCode || 'NEW'} · {activeKit.industryNameVi} · {formatDateTime(activeKit.createdAt, lang)}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">{activeKit.productName}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{activeKit.positioningVi}</p>
                </div>
                <span className="font-mono text-[11px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0">
                  {activeKit.logoLocked ? 'CIP LOCKED' : 'UNIQUE PALETTE'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">{tr(lang, 'Đối tượng & Cá tính', 'Audience & Personality')}</p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{activeKit.targetAudienceVi}</p>
                  <p className="font-mono text-[11px] text-slate-500 pt-1">{activeKit.personalityVi.join(' · ')}</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">{tr(lang, 'Typography (Quy tắc 2+1)', 'Typography (2+1 Rule)')}</p>
                  <p className="text-slate-600 dark:text-slate-300">Display: <strong className="text-slate-900 dark:text-white">{activeKit.typography.displayFont}</strong></p>
                  <p className="text-slate-600 dark:text-slate-300">Body: <strong className="text-slate-900 dark:text-white">{activeKit.typography.bodyFont}</strong></p>
                  <p className="text-slate-600 dark:text-slate-300">Mono: <strong className="font-mono text-slate-900 dark:text-white">{activeKit.typography.monoFont}</strong></p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">{tr(lang, 'Logo & Hướng ảnh', 'Logo & Photography')}</p>
                  <p className="text-slate-600 dark:text-slate-300">{activeKit.logoConceptVi}</p>
                  <p className="text-slate-500 dark:text-slate-400 pt-1">{activeKit.photographyDirectionVi}</p>
                </div>
              </div>

              {renderPaletteRow(tr(lang, 'Bảng màu Light Mode (60-30-10)', 'Light Mode Palette (60-30-10)'), activeKit.lightPalette)}
              {renderPaletteRow(tr(lang, 'Bảng màu Dark Mode', 'Dark Mode Palette'), activeKit.darkPalette)}

              {activeUx && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white mb-1">{tr(lang, 'UX Intelligence & Kiến trúc thông tin', 'UX Intelligence & IA')}</p>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {activeUx.informationArchitectureVi.map((x) => <li key={x}>{x}</li>)}
                      {activeUx.oneScreenRulesVi.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white mb-1">{tr(lang, 'Nguyên tắc thương hiệu & A11y', 'Brand Guidelines & A11y')}</p>
                    <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {activeKit.guidelinesVi.map((x) => <li key={x}>{x}</li>)}
                      {activeUx.accessibilityChecksVi.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Sub-tab: Design System Tokens */}
      {subTab === 'tokens' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          {!activeDs ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {tr(lang, 'Chưa có Design System. Hãy tạo Brand Kit trước.', 'No Design System yet. Generate a Brand Kit first.')}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{tr(lang, 'CSS Design Tokens (Light + Dark)', 'CSS Design Tokens (Light + Dark)')}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Radius: outer {activeDs.radiusMath.outerPx}px / inner {activeDs.radiusMath.innerPx}px · Padding {activeDs.radiusMath.containerPaddingPx}px · Breakpoints: {Object.values(activeDs.breakpointsPx).join(' / ')}px
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCss()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copiedCss ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCss ? tr(lang, 'Đã sao chép', 'Copied') : tr(lang, 'Sao chép CSS', 'Copy CSS')}
                </button>
              </div>
              <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                {activeDs.cssVariables}
              </pre>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="font-semibold text-slate-900 dark:text-white mb-1.5">{tr(lang, 'Chuẩn Component Contracts', 'Component Contracts')}</p>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {activeDs.componentsVi.map((c) => <li key={c}>{c}</li>)}
                  </ul>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white mb-1">{tr(lang, 'One-Screen Layout Pattern', 'One-Screen Layout Pattern')}</p>
                    <p className="text-slate-600 dark:text-slate-300">{activeDs.oneScreenPatternVi}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white mb-1">{tr(lang, 'Trạng thái tương tác bắt buộc', 'Required Interaction States')}</p>
                    <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">{activeDs.interactionStatesVi.join(' · ')}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Sub-tab: 12 Industries */}
      {subTab === 'industries' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {(overview?.industries || []).map((ind) => (
            <div key={ind.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] text-slate-400 uppercase">{ind.id}</p>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">{lang === 'vi' ? ind.nameVi : ind.nameEn}</h4>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="w-4 h-4 rounded border border-slate-300/70" title={ind.lightPalette.canvas} style={{ backgroundColor: ind.lightPalette.canvas }} />
                  <span className="w-4 h-4 rounded border border-slate-300/70" title={ind.lightPalette.accent} style={{ backgroundColor: ind.lightPalette.accent }} />
                  <span className="w-4 h-4 rounded border border-slate-700" title={ind.darkPalette.canvas} style={{ backgroundColor: ind.darkPalette.canvas }} />
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{ind.positioningArchetypeVi}</p>
              <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {ind.displayFont} / {ind.bodyFont} / {ind.monoFont}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIndustryId(ind.id);
                  if (!idea.trim()) setIdea(`Sản phẩm chuẩn Signature cho ngành ${ind.nameVi}`);
                  onNotify(tr(lang, `Đã chọn ngành ${ind.nameVi} vào biểu mẫu.`, `Selected ${ind.nameEn}.`));
                }}
                className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {tr(lang, 'Áp dụng ngành này →', 'Apply industry →')}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Sub-tab: UI Preview */}
      {subTab === 'preview' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
              <Eye className="w-3.5 h-3.5" />
              {tr(lang, 'Xem trước tĩnh cô lập (iframe sandbox)', 'Isolated static preview (sandboxed iframe)')}
            </span>
            {activeKit && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {activeKit.industryId} · {activeKit.typography.displayFont}
              </span>
            )}
          </div>
          {previewHtml ? (
            <iframe
              title="Signature Design System Preview"
              sandbox=""
              srcDoc={previewHtml}
              className="w-full h-[520px] border-0 bg-slate-50 dark:bg-slate-950"
            />
          ) : (
            <p className="text-xs text-slate-500 py-12 text-center">
              {tr(lang, 'Chưa có bản xem trước. Hãy tạo Brand Kit trước.', 'No preview available yet. Generate a Brand Kit first.')}
            </p>
          )}
        </div>
      )}

      {/* Sub-tab: Honest Signature Quality Gate (95/100) */}
      {subTab === 'gate' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0B1E3B] dark:text-blue-400" />
                {tr(lang, 'Signature Quality Gate (100 điểm · Chuẩn 95/100)', 'Signature Quality Gate (100 pts · Target 95/100)')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tr(
                  lang,
                  'Không tự tạo điểm PASS. Mọi tiêu chí thiếu evidenceRef sẽ ở trạng thái NOT_EVALUATED. Lỗi bảo mật/chức năng/mất dữ liệu nghiêm trọng bị LOẠI TRỰC TIẾP.',
                  'Never fabricates PASS. Missing evidenceRef stays NOT_EVALUATED. Critical security, functional, or data-loss issues disqualify directly.'
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={!canMutate || auditing}
              onClick={() => void handleAudit()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
            >
              {auditing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
              {tr(lang, 'Chạy kiểm định trung thực', 'Run Honest Audit')}
            </button>
          </div>

          <div className="flex flex-wrap gap-4 text-xs border-y border-slate-100 dark:border-slate-800 py-2.5">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={flagSecurity} onChange={(e) => setFlagSecurity(e.target.checked)} />
              {tr(lang, 'Lỗi bảo mật nghiêm trọng', 'Critical security issue')}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={flagFunctional} onChange={(e) => setFlagFunctional(e.target.checked)} />
              {tr(lang, 'Lỗi chức năng nghiêm trọng', 'Critical functional issue')}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={flagDataLoss} onChange={(e) => setFlagDataLoss(e.target.checked)} />
              {tr(lang, 'Nguy cơ mất dữ liệu', 'Data-loss risk')}
            </label>
          </div>

          {latestAudit && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/60 space-y-1 text-xs">
              <p className="font-mono font-semibold text-slate-900 dark:text-white">
                STATUS: {latestAudit.status} · SCORE: {latestAudit.verifiedScore ?? 'N/A'} / {latestAudit.totalMaxPoints} · EVALUATED: {latestAudit.evaluatedWeightPct}%
              </p>
              {latestAudit.disqualifiersVi.map((d) => (
                <p key={d} className="text-rose-700 dark:text-rose-400 font-medium">{d}</p>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">{tr(lang, 'Tiêu chí', 'Criterion')}</th>
                  <th className="py-2 px-3">{tr(lang, 'Trọng số', 'Weight')}</th>
                  <th className="py-2 px-3">{tr(lang, 'Trạng thái mới nhất', 'Latest Status')}</th>
                  <th className="py-2 pl-3">{tr(lang, 'Bằng chứng bắt buộc', 'Required Evidence')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(overview?.rubric || []).map((c) => {
                  const item = latestAudit?.items.find((x) => x.criterionId === c.id);
                  return (
                    <tr key={c.id}>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{lang === 'vi' ? c.labelVi : c.labelEn}</td>
                      <td className="py-2 px-3 font-mono tabular-nums">{c.maxPoints}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item ? `${item.status}${item.score !== null ? ` (${item.score}/${item.maxPoints})` : ''}` : 'NOT_EVALUATED'}
                      </td>
                      <td className="py-2 pl-3 text-slate-600 dark:text-slate-300">{c.evidenceRequiredVi}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab: Visual Assets & 8/18 Design Review Agents */}
      {subTab === 'assets_agents' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0B1E3B] dark:text-blue-400" />
              {tr(lang, '8 Vai trò Design Review (ánh xạ trên 18 AI Agent hiện hữu — 0 trùng lặp)', '8 Design Review Roles (mapped onto 18 canonical agents — 0 duplicates)')}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 px-3">Agent</th>
                    <th className="py-2 px-3">{tr(lang, 'Trọng tâm', 'Focus')}</th>
                    <th className="py-2 pl-3">{tr(lang, 'Bằng chứng đầu ra', 'Required Output')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(overview?.reviewAgents || []).map((ag) => (
                    <tr key={ag.roleKey}>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">{ag.titleVi}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {ag.mappedAgentId} ({ag.mappedAgentCode})
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{ag.focusVi}</td>
                      <td className="py-2 pl-3 text-slate-500 dark:text-slate-400">{ag.evidenceRequiredVi}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Kế hoạch tài nguyên hình ảnh (Visual Asset Engine)', 'Visual Asset Plan')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {activeAssets?.honestNoteVi ||
                tr(
                  lang,
                  'Chưa giả lập sinh ảnh tự động. Ưu tiên logo/ảnh chính thức có bản quyền và vector SVG/WebP.',
                  'Does not fake automatic image generation. Prefers official assets and clean SVG/WebP.'
                )}
            </p>
            {activeAssets && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {activeAssets.slots.map((slot) => (
                  <div key={slot.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white">{slot.labelVi}</p>
                    <p className="font-mono text-[10px] text-slate-500">{slot.format} · loading={slot.loading} · {slot.status}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab: Bounded Improvement Runs History */}
      {subTab === 'history' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
              {tr(lang, 'Giới hạn vòng lặp:', 'Max iterations:')}
              <input
                type="number"
                min={1}
                max={5}
                value={maxIterations}
                onChange={(e) => setMaxIterations(Number(e.target.value) || 3)}
                className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 font-mono tabular-nums"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
              {tr(lang, 'Ngân sách token:', 'Token budget:')}
              <input
                type="number"
                min={2000}
                max={80000}
                step={1000}
                value={tokenBudget}
                onChange={(e) => setTokenBudget(Number(e.target.value) || 12000)}
                className="w-24 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 font-mono tabular-nums"
              />
            </label>
            <span className="font-mono text-[11px] text-slate-500">autoUpgradeAllowed: false</span>
          </div>

          {!studioState?.improvementRuns.length ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {tr(lang, 'Chưa có lượt chạy cải tiến nào.', 'No improvement runs yet.')}
            </p>
          ) : (
            <div className="space-y-3">
              {studioState.improvementRuns.map((run) => (
                <div key={run.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {run.id} · {run.iterationsCompleted}/{run.maxIterations} iter · {run.tokensUsed.toLocaleString()}/{run.tokenBudget.toLocaleString()} tok
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {run.stopReason} · {run.finalStatus}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {run.iterations.map((it) => (
                      <div key={it.checkpointId} className="text-[11px] text-slate-600 dark:text-slate-300 border-l-2 border-slate-200 dark:border-slate-700 pl-2.5">
                        <span className="font-mono">#{it.iteration} [{it.checkpointId}]</span> · {it.phasesCompleted.join(' → ')} — {it.noteVi}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
