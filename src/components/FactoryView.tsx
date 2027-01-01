import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Bot,
  FileCode2,
  Cpu,
  Repeat,
  Wallet,
  Copy,
  Check,
  ArrowRight,
  Loader2,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  Palette,
  Workflow,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  AlertTriangle,
  RefreshCw,
  Clock,
  GitBranch,
  Database,
  Globe,
  Link2,
} from 'lucide-react';
import type {
  ConsolidatedPortfolioAuditReport,
  HubStore,
  Lang,
  ModeSpecificOutput,
  ModuleId,
  OneCommandMode,
  OneCommandRun,
  OneCommandScope,
  RoleId,
} from '../types.ts';
import { formatDateTime, tr } from '../i18n.ts';
import {
  ApiError,
  apiRequest,
  fetchFactoryProjectContext,
  reverifyOneCommandEvidence,
  runOneCommandV2,
  type OneCommandPreviewResponse,
} from '../api.ts';
import { AutomatedFixEnginePanel, PromptDiffPanel } from './Smp05Workbench.tsx';
import { PremiumFactoryPanel } from './PremiumFactoryPanel.tsx';
import { OneCommandWorkspace } from './OneCommandWorkspace.tsx';
import { DesignStudioView } from './DesignStudioView.tsx';
import { AutonomousFactoryCenter } from './AutonomousFactoryCenter.tsx';
import { FactoryV400View } from './FactoryV400View.tsx';

const ONE_CMD_MODES: Array<{
  id: OneCommandMode;
  labelVi: string;
  labelEn: string;
  requiresProject: boolean;
}> = [
  { id: 'new_project', labelVi: 'Tạo dự án mới', labelEn: 'NEW PROJECT', requiresProject: false },
  { id: 'upgrade_project', labelVi: 'Nâng cấp', labelEn: 'UPGRADE', requiresProject: false },
  { id: 'audit_project', labelVi: 'Kiểm toán (chỉ đọc)', labelEn: 'AUDIT (READ-ONLY)', requiresProject: false },
  { id: 'fix_project', labelVi: 'Sửa lỗi', labelEn: 'FIX', requiresProject: false },
  { id: 'golive_project', labelVi: 'GoLive', labelEn: 'GOLIVE', requiresProject: false },
  { id: 'operate_project', labelVi: 'Vận hành', labelEn: 'OPERATE', requiresProject: false },
];

const ONE_CMD_SCOPES: Array<{ id: OneCommandScope; labelVi: string; labelEn: string }> = [
  { id: 'SINGLE_PROJECT', labelVi: '1 dự án', labelEn: 'SINGLE_PROJECT' },
  { id: 'SELECTED_PROJECTS', labelVi: 'Chọn nhiều', labelEn: 'SELECTED_PROJECTS' },
  { id: 'ALL_ACTIVE_PROJECTS', labelVi: 'Toàn bộ Active', labelEn: 'ALL_ACTIVE_PROJECTS' },
  { id: 'NEW_PROJECT', labelVi: 'Dự án mới', labelEn: 'NEW_PROJECT' },
];

const PIPELINE_STEPS_VI: Array<{ label: string; gate?: string; agents: string }> = [
  { label: 'One Command 2.0', agents: 'Project Director' },
  { label: 'Live Context', agents: 'Research · Service Config' },
  { label: 'Blueprint', gate: 'GATE 01', agents: 'BA · Architect · UI/UX · DB' },
  { label: 'Super Mega Prompt', gate: 'GATE 02', agents: 'Prompt Engineer' },
  { label: 'AI Studio Handoff', agents: 'Coding Coordinator' },
  { label: 'GitHub & QA', gate: 'GATE 03', agents: 'Code Review · QA · Security' },
  { label: 'Readiness & GoLive', gate: 'GATE 04', agents: 'Compliance · Release · DevOps' },
  { label: 'Operations', agents: 'Monitoring · Cost · Docs' },
];

interface FactoryViewProps {
  store: HubStore;
  lang: Lang;
  role: RoleId;
  geminiConfigured: boolean;
  onRefresh: () => Promise<void>;
  onNavigate: (m: ModuleId, projectId?: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type FactoryTab = 'factory_v400' | 'autonomous_v392' | 'orchestrator_v39' | 'design_studio' | 'one_command' | 'agents' | 'dna_v39' | 'prompts' | 'fix_engine' | 'gateways' | 'iterations' | 'costs';

export const FactoryView: React.FC<FactoryViewProps> = ({
  store,
  lang,
  role,
  geminiConfigured,
  onRefresh,
  onNavigate,
  onNotify,
}) => {
  const [tab, setTab] = useState<FactoryTab>('factory_v400');

  // One Command state
  const [ideaText, setIdeaText] = useState(() => {
    try {
      const draft = sessionStorage.getItem('tim-factory-draft') || '';
      if (draft) sessionStorage.removeItem('tim-factory-draft');
      return draft;
    } catch {
      return '';
    }
  });
  const [runningOneCmd, setRunningOneCmd] = useState(false);
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [selectedMode, setSelectedMode] = useState<OneCommandMode | 'auto'>('auto');
  const [selectedScope, setSelectedScope] = useState<OneCommandScope>('SINGLE_PROJECT');
  const [targetProjectId, setTargetProjectId] = useState<string>('');
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [multiProjectSearch, setMultiProjectSearch] = useState<string>('');
  const [expandedAuditReportId, setExpandedAuditReportId] = useState<string | null>(null);
  const [reverifyingKey, setReverifyingKey] = useState<string | null>(null);
  const [latestModeOutput, setLatestModeOutput] = useState<ModeSpecificOutput | null>(null);
  const [latestConsolidated, setLatestConsolidated] = useState<ConsolidatedPortfolioAuditReport | null>(null);
  const [liveCtx, setLiveCtx] = useState<OneCommandPreviewResponse['context'] | null>(null);
  const [loadingCtx, setLoadingCtx] = useState(false);
  const [activeRun, setActiveRun] = useState<OneCommandRun | null>(() => {
    try {
      const savedId = sessionStorage.getItem('tim-onecmd-active-run');
      if (!savedId) return null;
      return (store.oneCommandRuns || []).find((r) => r.id === savedId) || null;
    } catch {
      return null;
    }
  });
  const [oneCmdError, setOneCmdError] = useState<{ message: string; code?: string; remediation?: string } | null>(null);
  const [runElapsedSec, setRunElapsedSec] = useState(0);

  // Prompt Engine state
  const [promptProjectId, setPromptProjectId] = useState<string>(store.projects.find((p) => !p.isDeleted)?.id || '');
  const [promptKind, setPromptKind] = useState<'super_mega_prompt' | 'ultra_prompt' | 'iteration_upgrade'>('super_mega_prompt');
  const [promptGoal, setPromptGoal] = useState('');
  const [generatingPrompt, setGeneratingPrompt] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Gateway & Iteration & Costs state
  const [testingGwId, setTestingGwId] = useState<string | null>(null);
  const [steppingIterId, setSteppingIterId] = useState<string | null>(null);

  const activeProjects = useMemo(() => store.projects.filter((p) => !p.isDeleted), [store.projects]);
  const trashedProjectsCount = useMemo(() => store.projects.filter((p) => p.isDeleted).length, [store.projects]);
  const filteredMultiProjects = useMemo(() => {
    const q = multiProjectSearch.trim().toLowerCase();
    if (!q) return activeProjects;
    return activeProjects.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.status || '').toLowerCase().includes(q) ||
        (p.resources?.registryClass || '').toLowerCase().includes(q)
    );
  }, [activeProjects, multiProjectSearch]);
  const totalAgentSpent = useMemo(
    () => store.factoryAgents.reduce((s, a) => s + a.spentUsd, 0),
    [store.factoryAgents]
  );
  const totalAgentBudget = useMemo(
    () => store.factoryAgents.reduce((s, a) => s + a.budgetUsd, 0),
    [store.factoryAgents]
  );
  const costChartData = useMemo(
    () =>
      store.costBudgets.map((c) => ({
        name: c.scopeLabel.length > 18 ? `${c.scopeLabel.slice(0, 16)}…` : c.scopeLabel,
        spent: c.spentUsd,
        cap: c.monthlyCapUsd,
      })),
    [store.costBudgets]
  );

  // Live timer while One Command is executing (cleared automatically on finish/unmount)
  React.useEffect(() => {
    if (!runningOneCmd) return;
    setRunElapsedSec(0);
    const id = setInterval(() => setRunElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [runningOneCmd]);

  // Keep activeRun synchronized after store reload/recovery
  React.useEffect(() => {
    if (!activeRun && store.oneCommandRuns?.length) {
      try {
        const savedId = sessionStorage.getItem('tim-onecmd-active-run');
        if (savedId) {
          const match = store.oneCommandRuns.find((r) => r.id === savedId);
          if (match) setActiveRun(match);
        }
      } catch {
        // ignore storage errors
      }
      return;
    }
    if (activeRun) {
      const latest = (store.oneCommandRuns || []).find((r) => r.id === activeRun.id);
      if (latest && latest.updatedAt !== activeRun.updatedAt) {
        setActiveRun(latest);
      }
    }
  }, [store.oneCommandRuns, activeRun]);

  // Load zero-token normalized Live Context when target project changes
  const refreshLiveContext = async (projId: string, forceRefresh = false) => {
    setLoadingCtx(true);
    try {
      const res = await fetchFactoryProjectContext(projId || null, forceRefresh);
      setLiveCtx(res.context);
    } catch {
      setLiveCtx(null);
    } finally {
      setLoadingCtx(false);
    }
  };

  React.useEffect(() => {
    if (tab === 'one_command') {
      void refreshLiveContext(targetProjectId, false);
    }
  }, [tab, targetProjectId]);

  const handleOneCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ideaText.trim().length < 10) {
      onNotify(tr(lang, 'Vui lòng mô tả ý tưởng hoặc yêu cầu tối thiểu 10 ký tự.', 'Please describe your request (min 10 chars).'), 'error');
      return;
    }
    if (selectedMode !== 'new_project' && selectedScope === 'SINGLE_PROJECT' && !targetProjectId) {
      onNotify(
        tr(
          lang,
          'Vui lòng chọn 1 dự án (hoặc chuyển Phạm vi sang "Toàn bộ Active" để kiểm toán toàn hệ sinh thái).',
          'Select a project (or switch Scope to ALL_ACTIVE_PROJECTS for ecosystem audits).'
        ),
        'error'
      );
      return;
    }
    const effectiveScope: OneCommandScope = selectedMode === 'new_project' ? 'NEW_PROJECT' : selectedScope;
    if (selectedMode !== 'new_project' && effectiveScope === 'SELECTED_PROJECTS' && selectedProjectIds.length === 0) {
      onNotify(
        tr(
          lang,
          'Vui lòng tích chọn ít nhất 1 dự án trong danh sách "Chọn nhiều" trước khi chạy.',
          'Please check at least 1 project in the multi-select list before running.'
        ),
        'error'
      );
      return;
    }
    setRunningOneCmd(true);
    setOneCmdError(null);
    try {
      const res = await runOneCommandV2({
        requestText: ideaText.trim(),
        mode: selectedMode === 'auto' ? null : selectedMode,
        scope: effectiveScope,
        targetProjectId: effectiveScope === 'SINGLE_PROJECT' ? (targetProjectId || null) : null,
        selectedProjectIds: effectiveScope === 'SELECTED_PROJECTS' ? selectedProjectIds : undefined,
      });
      setActiveRun(res.run);
      setLiveCtx(res.projectContext);
      setLatestModeOutput(res.modeOutput || res.run.modeOutput || null);
      setLatestConsolidated(res.consolidatedReport || res.run.consolidatedReport || null);
      setExpandedAuditReportId(null);
      try {
        sessionStorage.setItem('tim-onecmd-active-run', res.run.id);
      } catch {
        // ignore
      }
      setIdeaText('');
      await onRefresh();
      const elapsedSec = ((res.elapsedMs || 0) / 1000).toFixed(1);
      const isGate = Boolean(res.requiresGate01);
      onNotify(
        isGate
          ? tr(lang, `Hoàn tất Blueprint (${res.modelUsed || 'AI'}, ${elapsedSec}s) và đã chuyển GATE 01.`, `Completed Blueprint (${res.modelUsed || 'AI'}, ${elapsedSec}s) and queued GATE 01.`)
          : tr(lang, `Hoàn tất ${res.outputKind || res.mode.toUpperCase()} (${elapsedSec}s) — không tạo GATE 01, không tạo Blueprint trùng.`, `Completed ${res.outputKind || res.mode.toUpperCase()} (${elapsedSec}s) — no GATE 01 or duplicate Blueprint created.`)
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'One Command thất bại.';
      const apiErr = err instanceof ApiError ? err : null;
      const runFromErr = (apiErr?.data as { run?: OneCommandRun } | undefined)?.run;
      if (runFromErr) {
        setActiveRun(runFromErr);
        try {
          sessionStorage.setItem('tim-onecmd-active-run', runFromErr.id);
        } catch {
          // ignore
        }
      }
      setOneCmdError({
        message: msg,
        code: (apiErr?.data as { errorCode?: string } | undefined)?.errorCode || apiErr?.code,
        remediation: (apiErr?.data as { remediation?: string } | undefined)?.remediation,
      });
      onNotify(msg, 'error');
      await onRefresh().catch(() => {});
    } finally {
      setRunningOneCmd(false);
    }
  };

  const toggleMultiProjectId = (projectId: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    );
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredMultiProjects.map((p) => p.id);
    setSelectedProjectIds((prev) => [...new Set([...prev, ...filteredIds])]);
  };

  const handleSelectAllActiveOnly = () => {
    const activeOnlyIds = activeProjects
      .filter((p) => {
        const cls = p.resources?.registryClass;
        if (cls) return cls === 'active';
        return p.status !== 'ARCHIVED' && p.status !== 'PAUSED' && !p.isDeleted;
      })
      .map((p) => p.id);
    setSelectedProjectIds(activeOnlyIds);
  };

  const handleClearSelectedProjects = () => {
    setSelectedProjectIds([]);
  };

  const handleReverifyAudit = async (
    scope: 'SINGLE_PROJECT' | 'ALL_ACTIVE_PROJECTS',
    projectId?: string
  ) => {
    const key = scope === 'ALL_ACTIVE_PROJECTS' ? 'ALL_ACTIVE' : projectId || 'single';
    setReverifyingKey(key);
    try {
      const res = await reverifyOneCommandEvidence({
        scope,
        projectId: scope === 'SINGLE_PROJECT' ? projectId : null,
      });
      if (scope === 'ALL_ACTIVE_PROJECTS') {
        setLatestConsolidated(res.consolidatedReport);
        setExpandedAuditReportId(null);
      } else if (res.reports[0]) {
        const fresh = res.reports[0];
        setLatestConsolidated((prev) => {
          if (!prev) return res.consolidatedReport;
          const nextDetails = (prev.detailedReports || []).filter((r) => r.projectId !== fresh.projectId);
          nextDetails.push(fresh);
          return {
            ...prev,
            detailedReports: nextDetails,
            projectSummaries: prev.projectSummaries.map((ps) =>
              ps.projectId === fresh.projectId
                ? {
                    ...ps,
                    pass: fresh.machineEvidenceSummary.pass,
                    fail: fresh.machineEvidenceSummary.fail,
                    warning: fresh.machineEvidenceSummary.warning,
                    unknown: fresh.machineEvidenceSummary.unknown,
                    operationalReadiness: fresh.operationalReadiness,
                    evidenceFreshness: fresh.evidenceFreshness,
                    reportId: fresh.id,
                  }
                : ps
            ),
          };
        });
        setExpandedAuditReportId(fresh.id);
      }
      onNotify(
        scope === 'ALL_ACTIVE_PROJECTS'
          ? `Đã kiểm tra lại bằng chứng cho ${res.consolidatedReport.totalProjectsAudited} dự án Active (chỉ đọc).`
          : `Đã kiểm tra lại bằng chứng cho ${res.reports[0]?.projectCode || 'dự án'} (chỉ đọc).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Kiểm tra lại bằng chứng thất bại.', 'error');
    } finally {
      setReverifyingKey(null);
    }
  };

  const exportConsolidatedReport = (
    report: ConsolidatedPortfolioAuditReport,
    format: 'json' | 'csv'
  ) => {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    let content: string;
    let mime: string;
    let ext: string;
    if (format === 'csv') {
      const headers = [
        'projectCode',
        'projectName',
        'lifecycleStatus',
        'operationalReadiness',
        'pass',
        'fail',
        'warning',
        'unknown',
        'evidenceFreshness',
        'reportId',
      ];
      const rows = report.projectSummaries.map((p) =>
        [
          p.projectCode,
          p.projectName,
          p.lifecycleStatus,
          p.operationalReadiness,
          p.pass,
          p.fail,
          p.warning,
          p.unknown,
          p.evidenceFreshness,
          p.reportId,
        ]
          .map(esc)
          .join(',')
      );
      content = [headers.map(esc).join(','), ...rows].join('\n');
      mime = 'text/csv;charset=utf-8';
      ext = 'csv';
    } else {
      content = JSON.stringify(report, null, 2);
      mime = 'application/json;charset=utf-8';
      ext = 'json';
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tth-one-command-audit-${report.id}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePromote = async (bpId: string, isAttachExisting = false) => {
    setPromotingId(bpId);
    try {
      await apiRequest(`/api/factory/blueprints/${bpId}/promote`, { method: 'POST' });
      await onRefresh();
      onNotify(
        isAttachExisting
          ? tr(lang, 'Đã gắn Blueprint vào dự án hiện hữu (không tạo trùng Project 360).', 'Attached Blueprint to existing Project 360 without duplicating.')
          : tr(
              lang,
              'Đã tạo Project 360, bản nháp SMP01 và Durable Workflow dừng chờ Owner duyệt GATE 01.',
              'Created Project 360, draft SMP01, and workflow paused at GATE 01 awaiting Owner approval.'
            )
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Promote failed', 'error');
    } finally {
      setPromotingId(null);
    }
  };

  const handleToggleAgent = async (agentId: string, enabled: boolean) => {
    try {
      await apiRequest(`/api/factory/agents/${agentId}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled }),
      });
      await onRefresh();
      onNotify(tr(lang, enabled ? 'Đã kích hoạt agent.' : 'Đã tạm dừng agent.', enabled ? 'Agent enabled.' : 'Agent paused.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleUpdateAgentBudget = async (agentId: string, budgetUsd: number) => {
    try {
      await apiRequest(`/api/factory/agents/${agentId}`, {
        method: 'PUT',
        body: JSON.stringify({ budgetUsd }),
      });
      await onRefresh();
      onNotify(tr(lang, 'Đã cập nhật trần ngân sách agent.', 'Agent budget cap updated.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleGeneratePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptGoal.trim()) return;
    setGeneratingPrompt(true);
    try {
      await apiRequest('/api/factory/prompts/generate', {
        method: 'POST',
        body: JSON.stringify({
          projectId: promptProjectId || null,
          kind: promptKind,
          goal: promptGoal.trim(),
        }),
      });
      setPromptGoal('');
      await onRefresh();
      onNotify(tr(lang, 'Đã sinh phiên bản prompt mới bằng Gemini.', 'New versioned prompt generated via Gemini.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Prompt generation failed', 'error');
    } finally {
      setGeneratingPrompt(false);
    }
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
  };

  const handleTestGateway = async (gwId: string) => {
    setTestingGwId(gwId);
    try {
      const res = await apiRequest<{ lastCheckMessage: string }>(`/api/factory/dev-gateways/${gwId}/test`, {
        method: 'POST',
      });
      await onRefresh();
      onNotify(res.lastCheckMessage || 'Checked');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Test failed', 'error');
    } finally {
      setTestingGwId(null);
    }
  };

  const handleIterationStep = async (iterId: string, action: 'step' | 'pause' = 'step') => {
    setSteppingIterId(iterId);
    try {
      await apiRequest(`/api/factory/iterations/${iterId}/step`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await onRefresh();
      onNotify(
        action === 'pause'
          ? tr(lang, 'Đã tạm dừng vòng lặp cải tiến.', 'Iteration loop paused.')
          : tr(lang, 'Đã hoàn tất 1 vòng lặp mô phỏng có kiểm soát.', 'Completed 1 bounded simulated round.')
      );
    } catch (err) {
      await onRefresh();
      onNotify(err instanceof Error ? err.message : 'Stopped', 'error');
    } finally {
      setSteppingIterId(null);
    }
  };

  const handleToggleCostAutoStop = async (id: string, autoStopEnabled: boolean) => {
    try {
      await apiRequest(`/api/factory/costs/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ autoStopEnabled }),
      });
      await onRefresh();
      onNotify(tr(lang, 'Đã cập nhật cơ chế tự dừng ngân sách.', 'Budget auto-stop rule updated.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleUpdateCostCap = async (id: string, monthlyCapUsd: number) => {
    try {
      await apiRequest(`/api/factory/costs/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ monthlyCapUsd }),
      });
      await onRefresh();
      onNotify(tr(lang, 'Đã cập nhật trần ngân sách tháng.', 'Monthly budget cap updated.'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const tabs: Array<{ id: FactoryTab; labelVi: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'factory_v400', labelVi: 'Nhà máy V4.0', labelEn: 'Factory V4.0', icon: Sparkles },
    { id: 'autonomous_v392', labelVi: 'Nhà máy 16 bước', labelEn: '16-Stage Factory', icon: Workflow },
    { id: 'orchestrator_v39', labelVi: 'Orchestrator', labelEn: 'Orchestrator', icon: Cpu },
    { id: 'design_studio', labelVi: 'Design Studio', labelEn: 'Design Studio', icon: Palette },
    { id: 'one_command', labelVi: 'One Command 2.0', labelEn: 'One Command 2.0', icon: Sparkles },
    { id: 'agents', labelVi: `Agent (${store.factoryAgents.length})`, labelEn: `Agents (${store.factoryAgents.length})`, icon: Bot },
    { id: 'dna_v39', labelVi: 'Product DNA', labelEn: 'Product DNA', icon: ShieldCheck },
    { id: 'prompts', labelVi: 'Prompt & Diff', labelEn: 'Prompts & Diff', icon: FileCode2 },
    { id: 'fix_engine', labelVi: 'Fix Engine', labelEn: 'Fix Engine', icon: Wrench },
    { id: 'gateways', labelVi: 'Dev Gateway', labelEn: 'Dev Gateway', icon: Cpu },
    { id: 'iterations', labelVi: 'Auto Iteration', labelEn: 'Auto Iteration', icon: Repeat },
    { id: 'costs', labelVi: 'AI Cost', labelEn: 'AI Cost', icon: Wallet },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tr(lang, 'AI Software Factory · V4.0', 'AI Software Factory · V4.0')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr(
              lang,
              `Nhà máy tự hành V4.0 (20 ngành · 3 Customer Zero), V3.9.2, Orchestrator V3.9, Design Studio V3.9.1 & ${store.factoryAgents.length} AI Agent · Gemini: `,
              `V4.0 Factory (20 industries · 3 Customer Zero), V3.9.2, Orchestrator V3.9, Design Studio V3.9.1 & ${store.factoryAgents.length} AI Agents · Gemini: `
            )}
            <span className={geminiConfigured ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
              {geminiConfigured ? tr(lang, 'Sẵn sàng (Live)', 'Configured (Live)') : tr(lang, 'Chưa cấu hình', 'Not configured')}
            </span>
          </p>
        </div>
        <button
          onClick={() => onNavigate('release_center')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          {tr(lang, 'Mở cổng phê duyệt GATE 01–04', 'Open GATE 01–04 Center')}
        </button>
      </div>

      {/* Horizontal Single-Row Scrollable Tab Bar */}
      <div className="flex items-center gap-0.5 overflow-x-auto max-w-full p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-800">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {lang === 'vi' ? t.labelVi : t.labelEn}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ONE COMMAND 2.0 */}
      {tab === 'one_command' && (
        <div className="space-y-4">
          <form onSubmit={handleOneCommand} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr(lang, 'One Command 2.0 · Live Context Engine', 'One Command 2.0 · Live Context Engine')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr(
                    lang,
                    'Tự nhận diện 6 chế độ nghiệp vụ, nạp bằng chứng VERIFIED/INFERRED/UNKNOWN và chống tạo trùng Project 360.',
                    'Auto-detects 6 modes, attaches VERIFIED/INFERRED/UNKNOWN context, and prevents duplicate Project 360 records.'
                  )}
                </p>
              </div>
              <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                Gemini Flash · Live · Timeout 30s
              </span>
            </div>

            {/* Mode selector */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedMode('auto')}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  selectedMode === 'auto'
                    ? 'border-[#0B1E3B] bg-[#0B1E3B] text-white dark:border-blue-500 dark:bg-blue-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tr(lang, 'Tự nhận diện', 'Auto-detect')}
              </button>
              {ONE_CMD_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMode(m.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                    selectedMode === m.id
                      ? 'border-[#0B1E3B] bg-[#0B1E3B] text-white dark:border-blue-500 dark:bg-blue-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang === 'vi' ? m.labelVi : m.labelEn}
                </button>
              ))}
            </div>

            {/* Execution Scope selector (separated from Operation Mode — V3.8.0 Section A) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mr-1">
                {tr(lang, 'Phạm vi:', 'Scope:')}
              </span>
              {ONE_CMD_SCOPES.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setSelectedScope(sc.id);
                    if (sc.id === 'NEW_PROJECT') setSelectedMode('new_project');
                  }}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-mono cursor-pointer transition-colors ${
                    selectedScope === sc.id
                      ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang === 'vi' ? sc.labelVi : sc.labelEn}
                </button>
              ))}
            </div>

            {/* Multi-project checkbox selector — ALWAYS visible when scope === 'SELECTED_PROJECTS' regardless of mode! */}
            {selectedScope === 'SELECTED_PROJECTS' && (
              <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-3 space-y-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-blue-900 dark:text-blue-200">
                      {tr(lang, 'Chọn nhiều dự án thực thi', 'Select Multiple Projects')}
                    </span>
                    <span className="rounded border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                      Đã chọn: {selectedProjectIds.length} dự án
                    </span>
                    <span className="text-[10px] text-slate-500">
                      (Hiện hữu: {activeProjects.length} · Thùng rác tách riêng: {trashedProjectsCount})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSelectAllActiveOnly}
                      className="rounded border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 text-[10px] font-medium text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer"
                    >
                      Chọn tất cả Active
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectAllFiltered}
                      className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={handleClearSelectedProjects}
                      className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Bỏ chọn tất cả
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={multiProjectSearch}
                  onChange={(e) => setMultiProjectSearch(e.target.value)}
                  placeholder="Tìm mã TIMxxx, tên dự án, trạng thái..."
                  className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-900 dark:text-white"
                />
                <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
                  {filteredMultiProjects.map((p) => {
                    const checked = selectedProjectIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-start gap-2 rounded-md border px-2 py-1.5 cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-500 bg-blue-100/70 dark:bg-blue-900/40 dark:border-blue-600'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMultiProjectId(p.id)}
                          className="mt-0.5 rounded border-slate-300"
                        />
                        <span className="min-w-0">
                          <span className="block font-medium text-slate-900 dark:text-white truncate">
                            {p.code} — {p.name}
                          </span>
                          <span className="block font-mono text-[10px] text-slate-500 truncate">
                            {p.status} · {p.resources?.registryClass || 'active'}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Existing project picker + Live Context badge */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {selectedScope === 'ALL_ACTIVE_PROJECTS'
                    ? tr(lang, 'Áp dụng cho toàn bộ dự án Active (tự loại trừ phi phần mềm / đã lưu trữ)', 'Targets all canonical Active projects (excludes non-software / archived)')
                    : selectedScope === 'SELECTED_PROJECTS'
                    ? tr(lang, `Chế độ chọn nhiều đang hoạt động (${selectedProjectIds.length} dự án đã chọn)`, `Multi-project scope active (${selectedProjectIds.length} selected)`)
                    : tr(lang, `Liên kết dự án hiện hữu (${activeProjects.length} dự án)`, `Target existing project (${activeProjects.length})`)}
                </label>
                <select
                  value={targetProjectId}
                  onChange={(e) => setTargetProjectId(e.target.value)}
                  disabled={
                    selectedScope === 'ALL_ACTIVE_PROJECTS' ||
                    selectedScope === 'SELECTED_PROJECTS' ||
                    selectedScope === 'NEW_PROJECT'
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                >
                  <option value="">{tr(lang, '— Toàn hệ sinh thái / Khởi tạo mới —', '— Ecosystem / New Project —')}</option>
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name} ({p.status})
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Link2 className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                    {tr(lang, 'Live Context Snapshot', 'Live Context Snapshot')}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {loadingCtx
                      ? tr(lang, 'Đang tải context…', 'Loading context…')
                      : liveCtx
                      ? `${liveCtx.summaryLine}${liveCtx.cacheHit ? ' · cache' : ''}`
                      : tr(lang, 'Sẵn sàng nạp khi gửi lệnh', 'Ready on submit')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshLiveContext(targetProjectId, true)}
                  disabled={loadingCtx}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingCtx ? 'animate-spin' : ''}`} />
                  {tr(lang, 'Làm mới', 'Refresh')}
                </button>
              </div>
            </div>

            {liveCtx && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                {(['github', 'vercel', 'supabase', 'gemini'] as const).map((src) => {
                  const fact = liveCtx.facts.find((f) => f.source === src);
                  if (!fact) return null;
                  const Icon = src === 'github' ? GitBranch : src === 'vercel' ? Globe : src === 'supabase' ? Database : Sparkles;
                  const tone =
                    fact.confidence === 'VERIFIED'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : fact.confidence === 'INFERRED'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400';
                  return (
                    <div key={src} className="rounded-lg border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 bg-slate-50/40 dark:bg-slate-950/50">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold uppercase text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                          <Icon className="w-3 h-3" /> {src}
                        </span>
                        <span className={`font-mono text-[10px] font-medium ${tone}`}>{fact.confidence}</span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 truncate mt-1" title={fact.value}>
                        {fact.value}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <textarea
              value={ideaText}
              onChange={(e) => setIdeaText(e.target.value)}
              rows={3}
              placeholder={tr(
                lang,
                'Ví dụ: Nâng cấp TIM001 tối ưu tốc độ One Command, kiểm toán bảo mật RLS hoặc khởi tạo dự án mới…',
                'Example: Upgrade TIM001 to optimize One Command latency, audit RLS, or propose a new project…'
              )}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr(
                  lang,
                  'Không nhập mật khẩu, OTP hoặc API key. Secret không bao giờ được gửi vào AI.',
                  'Never enter passwords, OTPs, or API keys. Secrets are never sent to AI.'
                )}
              </p>
              <button
                type="submit"
                disabled={runningOneCmd || role === 'viewer'}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {runningOneCmd ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {runningOneCmd
                  ? tr(lang, `Đang xử lý… (${runElapsedSec}s)`, `Processing… (${runElapsedSec}s)`)
                  : tr(lang, 'Phân tích & Chạy One Command', 'Analyze & Run One Command')}
              </button>
            </div>
          </form>

          {/* Honest error panel */}
          {oneCmdError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                {oneCmdError.code ? `[${oneCmdError.code}] ` : ''}{oneCmdError.message}
              </p>
              {oneCmdError.remediation && (
                <p className="text-rose-700/90 dark:text-rose-300/80">{oneCmdError.remediation}</p>
              )}
            </div>
          )}

          {/* V3.8.0 Mode-Specific Output Renderer (Section L — NEVER renders Blueprint fields for Technical Audits) */}
          {(() => {
            const shownOut = latestModeOutput || activeRun?.modeOutput || store.oneCommandRuns?.find((r) => r.modeOutput)?.modeOutput || null;
            const shownCons = latestConsolidated || activeRun?.consolidatedReport || null;
            if (!shownOut && !shownCons) return null;

            return (
              <div className="space-y-3">
                {shownCons && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {tr(lang, `Báo cáo Kiểm toán Tổng hợp (${shownCons.scope})`, `Consolidated Portfolio Audit (${shownCons.scope})`)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {shownCons.honestyBannerVi}
                        </p>
                        {shownCons.reconciliationNoteVi && (
                          <p className="text-[11px] font-mono text-blue-700 dark:text-blue-300 mt-0.5">
                            {shownCons.reconciliationNoteVi}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mr-1">
                          {shownCons.totalProjectsAudited} kiểm toán · loại trừ {Math.max(0, shownCons.excludedCount - (shownCons.trashedCount || 0))} · thùng rác {shownCons.trashedCount ?? (shownCons.excludedReasonsSummary.deleted || 0)}
                        </span>
                        <button
                          type="button"
                          disabled={role === 'viewer' || reverifyingKey === 'ALL_ACTIVE'}
                          onClick={() => void handleReverifyAudit('ALL_ACTIVE_PROJECTS')}
                          className="inline-flex items-center gap-1 rounded border border-emerald-300 dark:border-emerald-800 px-2 py-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${reverifyingKey === 'ALL_ACTIVE' ? 'animate-spin' : ''}`} />
                          Kiểm tra lại toàn bộ Active
                        </button>
                        <button
                          type="button"
                          onClick={() => exportConsolidatedReport(shownCons, 'json')}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => exportConsolidatedReport(shownCons, 'csv')}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          CSV
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono tabular-nums">
                      <div className="rounded-lg border border-emerald-200/70 dark:border-emerald-900/50 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-400">PASS: {shownCons.totals.pass}</div>
                      <div className="rounded-lg border border-rose-200/70 dark:border-rose-900/50 px-2.5 py-1.5 text-rose-700 dark:text-rose-400">FAIL: {shownCons.totals.fail}</div>
                      <div className="rounded-lg border border-amber-200/70 dark:border-amber-900/50 px-2.5 py-1.5 text-amber-700 dark:text-amber-400">WARN: {shownCons.totals.warning}</div>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-slate-600 dark:text-slate-400">UNKNOWN: {shownCons.totals.unknown}</div>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-slate-500">N/A: {shownCons.totals.notApplicable}</div>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Bấm vào từng dòng dự án để xem chi tiết tiêu chí PASS / FAIL / WARN / UNKNOWN.
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                            <th className="py-1.5 pr-1 w-5"></th>
                            <th className="py-1.5 pr-2">Dự án</th>
                            <th className="py-1.5 pr-2">Vòng đời</th>
                            <th className="py-1.5 pr-2">Sẵn sàng VH</th>
                            <th className="py-1.5 pr-2">PASS/FAIL/WARN/UNK</th>
                            <th className="py-1.5 pr-2">Độ mới</th>
                            <th className="py-1.5 text-right">Bằng chứng</th>
                          </tr>
                        </thead>
                        <tbody>
                          {shownCons.projectSummaries.map((ps) => {
                            const expanded = expandedAuditReportId === ps.reportId;
                            const detail =
                              (shownCons.detailedReports || []).find((r) => r.id === ps.reportId || r.projectId === ps.projectId) ||
                              null;
                            return (
                              <React.Fragment key={ps.reportId}>
                                <tr
                                  onClick={() => setExpandedAuditReportId(expanded ? null : ps.reportId)}
                                  className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                                >
                                  <td className="py-1.5 pr-1 text-slate-400">
                                    {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                  </td>
                                  <td className="py-1.5 pr-2 font-medium text-slate-800 dark:text-slate-200">
                                    {ps.projectCode} — {ps.projectName}
                                  </td>
                                  <td className="py-1.5 pr-2 font-mono text-slate-500">{ps.lifecycleStatus}</td>
                                  <td className="py-1.5 pr-2 font-mono">{ps.operationalReadiness}</td>
                                  <td className="py-1.5 pr-2 font-mono tabular-nums">{ps.pass}/{ps.fail}/{ps.warning}/{ps.unknown}</td>
                                  <td className="py-1.5 pr-2 font-mono text-slate-500">{ps.evidenceFreshness}</td>
                                  <td className="py-1.5 text-right" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      disabled={role === 'viewer' || reverifyingKey === ps.projectId}
                                      onClick={() => void handleReverifyAudit('SINGLE_PROJECT', ps.projectId)}
                                      className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                                    >
                                      <RefreshCw className={`w-2.5 h-2.5 ${reverifyingKey === ps.projectId ? 'animate-spin' : ''}`} />
                                      Kiểm tra lại
                                    </button>
                                  </td>
                                </tr>
                                {expanded && (
                                  <tr className="bg-slate-50/80 dark:bg-slate-950/60">
                                    <td colSpan={7} className="p-3">
                                      {detail ? (
                                        <div className="space-y-1.5">
                                          {detail.findings.map((f) => (
                                            <div key={f.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 border-b border-slate-200/60 dark:border-slate-800 pb-1 text-[11px]">
                                              <span
                                                className={`md:col-span-1 font-mono font-semibold ${
                                                  f.status === 'PASS'
                                                    ? 'text-emerald-700 dark:text-emerald-400'
                                                    : f.status === 'FAIL'
                                                      ? 'text-rose-700 dark:text-rose-400'
                                                      : f.status === 'WARNING'
                                                        ? 'text-amber-700 dark:text-amber-400'
                                                        : 'text-slate-500'
                                                }`}
                                              >
                                                {f.status}
                                              </span>
                                              <span className="md:col-span-3 font-medium text-slate-800 dark:text-slate-200">{f.title}</span>
                                              <span className="md:col-span-5 text-slate-600 dark:text-slate-400">
                                                {f.detail} <span className="font-mono text-[10px] text-slate-400">[{f.source}]</span>
                                              </span>
                                              <span className="md:col-span-3 text-slate-500">{f.nextAction}</span>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-[11px] text-slate-500">
                                          Báo cáo chi tiết chưa đính kèm — nhấn <strong>Kiểm tra lại</strong> để nạp bằng chứng mới nhất.
                                        </p>
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {shownOut && shownOut.outputKind === 'TECHNICAL_AUDIT' && (
                  <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {tr(lang, `Báo cáo Kiểm toán Kỹ thuật: ${shownOut.projectCode} — ${shownOut.projectName}`, `Technical Audit Report: ${shownOut.projectCode}`)}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr(lang, `Chỉ đọc · KHÔNG tạo GATE 01 · KHÔNG tạo Blueprint · Vòng đời=${shownOut.lifecycleStatus} · Sẵn sàng vận hành=${shownOut.operationalReadiness}`, `Read-only · NO GATE 01 · NO Blueprint · Lifecycle=${shownOut.lifecycleStatus} · Readiness=${shownOut.operationalReadiness}`)}
                        </p>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">
                        {shownOut.evidenceProvenance === 'machine_only' ? 'MACHINE_ONLY' : `MACHINE+AI (${shownOut.aiAnalysisModel})`} · {shownOut.evidenceFreshness}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono tabular-nums">
                      <div className="rounded border border-emerald-200/70 dark:border-emerald-900/50 px-2 py-1 text-emerald-700 dark:text-emerald-400">PASS: {shownOut.machineEvidenceSummary.pass}</div>
                      <div className="rounded border border-rose-200/70 dark:border-rose-900/50 px-2 py-1 text-rose-700 dark:text-rose-400">FAIL: {shownOut.machineEvidenceSummary.fail}</div>
                      <div className="rounded border border-amber-200/70 dark:border-amber-900/50 px-2 py-1 text-amber-700 dark:text-amber-400">WARN: {shownOut.machineEvidenceSummary.warning}</div>
                      <div className="rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-slate-600 dark:text-slate-400">UNKNOWN: {shownOut.machineEvidenceSummary.unknown}</div>
                      <div className="rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-slate-500">STALE: {shownOut.machineEvidenceSummary.stale}</div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                            <th className="py-1.5 pr-2">Trạng thái</th>
                            <th className="py-1.5 pr-2">Bằng chứng</th>
                            <th className="py-1.5 pr-2">Hạng mục kiểm toán</th>
                            <th className="py-1.5 pr-2">Chi tiết / Nguồn</th>
                            <th className="py-1.5">Hành động tiếp theo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {shownOut.findings.map((f) => (
                            <tr key={f.id} className="border-b border-slate-100 dark:border-slate-800/60 align-top">
                              <td className={`py-1.5 pr-2 font-mono font-semibold whitespace-nowrap ${
                                f.status === 'PASS' ? 'text-emerald-700 dark:text-emerald-400'
                                : f.status === 'FAIL' ? 'text-rose-700 dark:text-rose-400'
                                : f.status === 'WARNING' ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-500'
                              }`}>{f.status}</td>
                              <td className="py-1.5 pr-2 font-mono text-slate-500 whitespace-nowrap">{f.evidenceClass}</td>
                              <td className="py-1.5 pr-2 font-medium text-slate-800 dark:text-slate-200">{f.title}</td>
                              <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-400">{f.detail} <span className="font-mono text-[10px] text-slate-400">[{f.source}]</span></td>
                              <td className="py-1.5 text-slate-600 dark:text-slate-300">{f.nextAction}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {shownOut.aiAnalysisNote && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-[11px] text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">Nhận xét bổ sung của AI (tách riêng bằng chứng máy): </span>
                        {shownOut.aiAnalysisNote}
                      </div>
                    )}
                  </div>
                )}

                {shownOut && (shownOut.outputKind === 'UPGRADE_GAP_PLAN' || shownOut.outputKind === 'INCIDENT_FIX_PLAN' || shownOut.outputKind === 'GOLIVE_ASSESSMENT' || shownOut.outputKind === 'OPERATIONAL_REPORT') && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {shownOut.outputKind} — {shownOut.projectCode} ({shownOut.projectName})
                      </p>
                      <span className="font-mono text-[10px] text-slate-500">{shownOut.evidenceProvenance}</span>
                    </div>
                    {shownOut.outputKind === 'UPGRADE_GAP_PLAN' && (
                      <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <p>{shownOut.currentStateSummary}</p>
                        <ul className="list-disc pl-4 space-y-0.5">{shownOut.upgradeSteps.map((s, i) => <li key={i}>{s}</li>)}</ul>
                      </div>
                    )}
                    {shownOut.outputKind === 'INCIDENT_FIX_PLAN' && (
                      <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <p>Sự cố phát hiện: <strong>{shownOut.detectedIncidents.length}</strong> · Dry-run mặc định</p>
                        <ul className="list-disc pl-4 space-y-0.5">{shownOut.isolatedRepairSteps.map((s, i) => <li key={i}>{s}</li>)}</ul>
                        <p className="text-slate-500">Rollback: {shownOut.rollbackPlan}</p>
                      </div>
                    )}
                    {shownOut.outputKind === 'GOLIVE_ASSESSMENT' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                        {shownOut.dimensions.map((d) => (
                          <div key={d.key} className="rounded border border-slate-200 dark:border-slate-800 px-2.5 py-1.5">
                            <div className="flex justify-between font-mono text-[10px]">
                              <span className="font-sans font-medium text-slate-700 dark:text-slate-200">{d.labelVi}</span>
                              <span>{d.status}</span>
                            </div>
                            <p className="text-slate-500 mt-0.5 truncate" title={d.detail}>{d.detail}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    {shownOut.outputKind === 'OPERATIONAL_REPORT' && (
                      <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <p>Trạng thái: <strong className="font-mono">{shownOut.healthStatus}</strong> · Sự cố mở: {shownOut.activeIncidentsCount}</p>
                        <p className="text-slate-500">Chi phí API: {shownOut.costTelemetry.status} — {shownOut.costTelemetry.note}</p>
                        <ul className="list-disc pl-4 space-y-0.5">{shownOut.optimizationActions.map((s, i) => <li key={i}>{s}</li>)}</ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Durable Step-by-Step Progress Log (survives reload!) */}
          {(activeRun || (store.oneCommandRuns && store.oneCommandRuns.length > 0)) && (() => {
            const shownRun = activeRun || store.oneCommandRuns![0];
            return (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {tr(lang, 'Tiến độ One Command gần nhất', 'Latest One Command Run')}
                    </span>{' '}
                    <span className="font-mono text-slate-500">
                      ({shownRun.mode.toUpperCase()}{shownRun.targetProjectCode ? ` → ${shownRun.targetProjectCode}` : ''})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {shownRun.modelUsed && <span>{shownRun.modelUsed}</span>}
                    {typeof shownRun.elapsedMs === 'number' && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {(shownRun.elapsedMs / 1000).toFixed(1)}s
                      </span>
                    )}
                    <span className={
                      shownRun.status === 'awaiting_approval' || shownRun.status === 'completed'
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : shownRun.status === 'failed'
                        ? 'text-rose-700 dark:text-rose-400 font-semibold'
                        : 'text-blue-700 dark:text-blue-400 font-semibold'
                    }>
                      {shownRun.status === 'awaiting_approval'
                        ? tr(lang, 'CHỜ DUYỆT GATE 01', 'AWAITING GATE 01')
                        : shownRun.status === 'failed'
                        ? tr(lang, 'THẤT BẠI', 'FAILED')
                        : shownRun.status === 'running'
                        ? tr(lang, 'ĐANG CHẠY', 'RUNNING')
                        : tr(lang, 'HOÀN TẤT', 'COMPLETED')}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                  {shownRun.steps.map((st) => (
                    <div
                      key={st.id}
                      className={`rounded-lg border p-2 text-[11px] ${
                        st.status === 'completed'
                          ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : st.status === 'failed'
                          ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20'
                          : st.status === 'running'
                          ? 'border-blue-200 dark:border-blue-900/50 bg-blue-50/40 dark:bg-blue-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-medium text-slate-800 dark:text-slate-100">
                        <span className="inline-flex items-center gap-1 truncate">
                          {st.status === 'completed' ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          ) : st.status === 'failed' ? (
                            <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                          ) : st.status === 'running' ? (
                            <Loader2 className="w-3 h-3 text-blue-600 animate-spin shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate">{st.label.split(' ')[0]} {st.label.split(' ')[1]}</span>
                        </span>
                        {typeof st.durationMs === 'number' && (
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">{st.durationMs}ms</span>
                        )}
                      </div>
                      {st.detail && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2" title={st.detail}>
                          {st.detail}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="space-y-4">
            {store.factoryBlueprints.map((bp) => {
              const isExistingMode = Boolean(bp.mode && bp.mode !== 'new_project');
              return (
                <div key={bp.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {bp.code}
                        {bp.mode ? ` · ${bp.mode.toUpperCase()}` : ''} · {bp.modelUsed}
                        {typeof bp.elapsedMs === 'number' ? ` · ${(bp.elapsedMs / 1000).toFixed(1)}s` : ''} · {formatDateTime(bp.createdAt, lang)} ·{' '}
                        <span className={bp.status === 'promoted' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                          {bp.status === 'promoted'
                            ? isExistingMode
                              ? tr(lang, 'Đã gắn Project 360 hiện hữu', 'Attached to existing Project 360')
                              : tr(lang, 'Đã chuyển thành Project 360', 'Promoted to Project 360')
                            : tr(lang, 'Chờ duyệt GATE 01', 'Awaiting GATE 01')}
                        </span>
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1">{bp.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{bp.summary}</p>
                      {bp.contextSummary && (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                          Context: {bp.contextSummary}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {bp.status !== 'promoted' ? (
                        <button
                          onClick={() => handlePromote(bp.id, isExistingMode)}
                          disabled={promotingId === bp.id || role === 'viewer'}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          {promotingId === bp.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                          {isExistingMode
                            ? tr(lang, 'Gắn vào Project 360 hiện hữu', 'Attach to Existing Project')
                            : tr(lang, 'Duyệt & Tạo Project 360', 'Approve & Create Project')}
                        </button>
                      ) : (
                        <button
                          onClick={() => onNavigate('projects', bp.linkedProjectId || undefined)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {tr(lang, 'Mở Project 360', 'Open Project 360')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white mb-1">{tr(lang, 'Thị trường & Khách hàng', 'Market & Customers')}</p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{bp.market} {bp.customers}</p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white mb-1">{tr(lang, 'Đối thủ & Định vị', 'Competitors & Positioning')}</p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{bp.competitors} {bp.positioning}</p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white mb-1">{tr(lang, 'Mô hình kinh doanh & Chi phí', 'Business Model & Est. Cost')}</p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                        {bp.businessModel} · <span className="font-mono font-semibold text-slate-900 dark:text-white">~${bp.estimatedCostUsd}/mo</span>
                      </p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white mb-1">{tr(lang, 'Kiến trúc nghiệp vụ & kỹ thuật', 'Business & Tech Architecture')}</p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{bp.businessArch} — {bp.techArch}</p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white mb-1">{tr(lang, 'Phạm vi tính năng & UI/UX', 'Feature Scope & UI/UX')}</p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{bp.features.join(' · ')}. {bp.uiUxPlan}</p>
                    </div>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white mb-1">{tr(lang, 'Rủi ro & Tiêu chí nghiệm thu', 'Risks & Acceptance')}</p>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{bp.risks.join(' · ')} / {bp.acceptanceCriteria.join(' · ')}</p>
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                    Stack: {bp.recommendedStack.join(', ')} · Services: {bp.recommendedServices.join(', ')} · Roadmap: {bp.roadmap.join(' → ')}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-AGENT ORCHESTRATION */}
      {tab === 'agents' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr(lang, 'Agent đang bật', 'Enabled Agents')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {store.factoryAgents.filter((a) => a.enabled).length}/{store.factoryAgents.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr(lang, 'Chi phí ước tính đã dùng', 'Estimated Spend')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                ${totalAgentSpent.toFixed(2)} <span className="text-sm font-normal text-slate-400">/ ${totalAgentBudget}</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr(lang, 'Nguyên tắc an toàn', 'Safety Policy')}</p>
              <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                {tr(lang, 'Least-privilege · Không tự push Production · Chặn lộ bí mật', 'Least-privilege · No auto prod push · Zero secret access')}
              </p>
            </div>
          </div>

          {/* Canonical 18-Agent Factory Pipeline Assignment */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Chuỗi điều phối AI Software Factory (không chồng lấn nhiệm vụ)', 'Canonical AI Software Factory Pipeline (zero overlap)')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {PIPELINE_STEPS_VI.map((ps, idx) => (
                <div key={ps.label} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-2">
                  <p className="text-[10px] font-mono text-slate-400">
                    {idx + 1}{ps.gate ? ` · ${ps.gate}` : ''}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 leading-tight mt-0.5">{ps.label}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">{ps.agents}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-3 px-4">{tr(lang, 'Agent & Nhiệm vụ', 'Agent & Mission')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Phạm vi quyền', 'Permission Scope')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Token / Chi phí', 'Tokens / Spend')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Trần ngân sách', 'Budget Cap')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Trạng thái', 'Status')}</th>
                  <th className="py-3 px-4 text-right">{tr(lang, 'Điều khiển', 'Control')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {store.factoryAgents.map((agent) => (
                  <tr key={agent.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 max-w-xs">
                      <p className="font-semibold text-slate-900 dark:text-white">{agent.name}</p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{agent.mission}</p>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5">{agent.lastTask}</p>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-[190px]">{agent.permissionScope}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {agent.tokenUsage.toLocaleString()} tok<br />
                      <span className="text-slate-500">${agent.spentUsd.toFixed(2)}</span>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        defaultValue={agent.budgetUsd}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val !== agent.budgetUsd) {
                            handleUpdateAgentBudget(agent.id, val);
                          }
                        }}
                        disabled={role === 'viewer'}
                        className="w-20 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 font-mono tabular-nums text-xs"
                      />
                    </td>
                    <td className={`py-3 px-3 font-medium ${
                      agent.status === 'budget_stopped'
                        ? 'text-rose-700 dark:text-rose-400'
                        : agent.enabled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500'
                    }`}>
                      {agent.status === 'budget_stopped'
                        ? tr(lang, 'Dừng do ngân sách', 'Budget stopped')
                        : agent.enabled
                        ? tr(lang, 'Sẵn sàng', 'Ready')
                        : tr(lang, 'Tạm dừng', 'Paused')}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleToggleAgent(agent.id, !agent.enabled)}
                        disabled={role === 'viewer'}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium disabled:opacity-40 cursor-pointer"
                      >
                        {agent.enabled ? tr(lang, 'Tạm dừng', 'Pause') : tr(lang, 'Bật lại', 'Enable')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PROMPT ENGINE */}
      {tab === 'prompts' && (
        <div className="space-y-5">
          <form onSubmit={handleGeneratePrompt} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">{tr(lang, 'Dự án liên kết', 'Project')}</label>
                <select
                  value={promptProjectId}
                  onChange={(e) => setPromptProjectId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="">{tr(lang, 'Toàn hệ sinh thái TIM', 'Entire TIM ecosystem')}</option>
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">{tr(lang, 'Loại Prompt', 'Prompt Kind')}</label>
                <select
                  value={promptKind}
                  onChange={(e) => setPromptKind(e.target.value as typeof promptKind)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="super_mega_prompt">Super Mega Prompt (SMP)</option>
                  <option value="ultra_prompt">Ultra Prompt</option>
                  <option value="iteration_upgrade">Iteration Upgrade Prompt</option>
                </select>
              </div>
            </div>
            <textarea
              value={promptGoal}
              onChange={(e) => setPromptGoal(e.target.value)}
              rows={2}
              placeholder={tr(lang, 'Mục tiêu phiên bản mới (tự kế thừa Knowledge Base & điều kiện bảo toàn tính năng cũ)...', 'Goal for next version (inherits Knowledge Base and preservation rules)...')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={generatingPrompt || role === 'viewer'}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
              >
                {generatingPrompt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCode2 className="w-3.5 h-3.5" />}
                {tr(lang, 'Sinh phiên bản SMP mới (Live Gemini)', 'Generate Next SMP Version')}
              </button>
            </div>
          </form>

          <div className="space-y-4">
            {store.promptVersions.map((pv) => (
              <div key={pv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-blue-700 dark:text-blue-400">
                      {pv.versionTag} · {pv.kind} · {pv.modelUsed} · {formatDateTime(pv.createdAt, lang)}
                    </p>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{pv.title}</h3>
                  </div>
                  <button
                    onClick={() => copyText(pv.id, pv.content)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedId === pv.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === pv.id ? tr(lang, 'Đã sao chép', 'Copied') : tr(lang, 'Sao chép', 'Copy')}
                  </button>
                </div>
                <pre className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-mono leading-relaxed max-h-64 overflow-y-auto">
                  {pv.content}
                </pre>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(lang, 'Điều kiện bảo toàn: ', 'Preservation rules: ')}
                  {pv.preservationConstraints.join(' · ')}
                </p>
              </div>
            ))}
          </div>
          <PromptDiffPanel
            prompts={store.promptVersions}
            lang={lang}
            role={role}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* TAB 3B: SMP05 AUTOMATED FIX ENGINE & EXECUTION LOGS */}
      {tab === 'fix_engine' && (
        <AutomatedFixEnginePanel
          store={store}
          lang={lang}
          role={role}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      {/* TAB 4: DEV GATEWAY */}
      {tab === 'gateways' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {store.devGateways.map((gw) => (
            <div key={gw.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{gw.name}</h3>
                  <span className={`text-xs font-medium ${
                    gw.status === 'server_configured'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : gw.status === 'manual_handoff'
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-slate-500'
                  }`}>
                    {gw.status === 'server_configured'
                      ? tr(lang, 'Sẵn sàng phía máy chủ', 'Server Configured')
                      : gw.status === 'manual_handoff'
                      ? tr(lang, 'Chuyển giao thủ công', 'Manual Handoff')
                      : tr(lang, 'Chưa kết nối', 'Not Connected')}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{gw.endpointNote}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {gw.handoffGuide}
                </p>
                {gw.lastCheckMessage && (
                  <p className="text-[11px] font-mono text-slate-500">{gw.lastCheckMessage}</p>
                )}
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => handleTestGateway(gw.id)}
                  disabled={testingGwId === gw.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {testingGwId === gw.id ? tr(lang, 'Đang kiểm tra...', 'Checking...') : tr(lang, 'Kiểm tra trung thực', 'Test Honestly')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: AUTO ITERATION ENGINE */}
      {tab === 'iterations' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            {tr(
              lang,
              'Chế độ mô phỏng có giới hạn (Bounded Loop): không bao giờ chạy vô hạn. Hệ thống tự dừng khi đạt số vòng tối đa, chạm trần ngân sách, gặp lỗi chặn hoặc chờ quyết định GATE 02.',
              'Bounded simulated loop: never runs infinitely. Auto-stops on max rounds, budget cap, blocking error, or GATE 02 decision.'
            )}
          </div>
          {store.iterationRuns.map((run) => (
            <div key={run.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-slate-500 tabular-nums">
                    {tr(lang, 'Vòng', 'Round')} {run.currentRound}/{run.maxRounds} · ${run.spentUsd.toFixed(2)}/${run.budgetCapUsd} · {tr(lang, 'Mô phỏng', 'Simulated')}
                  </p>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{run.title}</h3>
                  {run.stopReason && (
                    <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">{run.stopReason}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleIterationStep(run.id, 'pause')}
                    disabled={steppingIterId === run.id || role === 'viewer'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    {tr(lang, 'Tạm dừng', 'Pause')}
                  </button>
                  <button
                    onClick={() => handleIterationStep(run.id, 'step')}
                    disabled={steppingIterId === run.id || role === 'viewer'}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B1E3B] dark:bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {tr(lang, 'Chạy thêm 1 vòng', 'Run 1 Round')}
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {run.rounds.map((r) => (
                  <div key={r.round} className="py-3 text-xs space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white font-mono">
                      Round #{r.round} · {r.stageSummary} ·{' '}
                      {r.costUsd !== null ? `$${r.costUsd.toFixed(2)}` : 'cost: NOT_AVAILABLE'} ·{' '}
                      {r.tokens !== null ? `${r.tokens.toLocaleString()} tok` : 'tokens: NOT_AVAILABLE'}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{r.requirementsDiff}</p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {tr(lang, 'Bảo mật:', 'Security:')} {r.securityNotes.join(' · ')}
                      {r.errorsFound.length > 0 ? ` · ${tr(lang, 'Lỗi:', 'Errors:')} ${r.errorsFound.join('; ')}` : ''}
                    </p>
                    <p className="text-blue-700 dark:text-blue-400 font-mono">{r.upgradePrompt}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: PREMIUM PRODUCT DNA & V3.9 AUTONOMOUS FACTORY FOUNDATION */}
      {tab === 'orchestrator_v39' && (
        <OneCommandWorkspace lang={lang} role={role} onNotify={onNotify} onRefresh={onRefresh} />
      )}
      {tab === 'dna_v39' && <PremiumFactoryPanel lang={lang} />}

      {/* TAB 6: AI COST CONTROLLER */}
      {tab === 'costs' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Phân bổ chi phí & trần ngân sách AI (USD/tháng)', 'AI Spend vs Monthly Cap (USD)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
              {tr(
                lang,
                'Số liệu demo/ước tính nội bộ. Hệ thống tuyệt đối không tự mua thêm quota hoặc nâng cấp gói trả phí.',
                'Estimated/demo metrics. System never auto-purchases quota or upgrades paid tiers.'
              )}
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid rgba(148,163,184,0.3)',
                      background: '#0F172A',
                      color: '#F8FAFC',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="spent" name="Spent ($)" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="cap" name="Cap ($)" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-3 px-4">{tr(lang, 'Phạm vi', 'Scope')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Loại', 'Type')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Đã dùng', 'Spent')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Token / Worker', 'Tokens / Worker')}</th>
                  <th className="py-3 px-3">{tr(lang, 'Trần tháng ($)', 'Monthly Cap ($)')}</th>
                  <th className="py-3 px-4 text-right">{tr(lang, 'Tự dừng', 'Auto-Stop')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {store.costBudgets.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{c.scopeLabel}</td>
                    <td className="py-3 px-3 capitalize text-slate-500">{c.scopeType}</td>
                    <td className="py-3 px-3 font-mono tabular-nums">${c.spentUsd.toFixed(2)}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-500">
                      {c.tokenCount.toLocaleString()} tok · {c.workerMinutes}m
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        defaultValue={c.monthlyCapUsd}
                        disabled={role !== 'owner' && role !== 'administrator'}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v !== c.monthlyCapUsd) {
                            handleUpdateCostCap(c.id, v);
                          }
                        }}
                        className="w-20 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 font-mono tabular-nums text-xs"
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleToggleCostAutoStop(c.id, !c.autoStopEnabled)}
                        disabled={role !== 'owner' && role !== 'administrator'}
                        className={`font-medium cursor-pointer disabled:opacity-40 ${
                          c.autoStopEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {c.autoStopEnabled ? tr(lang, 'Đang bật', 'Enabled') : tr(lang, 'Đã tắt', 'Disabled')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'design_studio' && (
        <DesignStudioView
          store={store}
          lang={lang}
          role={role}
          onRefresh={onRefresh}
          onNotify={onNotify}
          onSendToOrchestrator={(draft, linkedProjectCode) => {
            setIdeaText(draft);
            if (linkedProjectCode) {
              const found = store.projects.find((p) => p.code === linkedProjectCode || p.id === linkedProjectCode);
              if (found) setTargetProjectId(found.id);
            }
            setTab('orchestrator_v39');
            onNotify(tr(lang, 'Đã chuyển bản thiết kế sang Orchestrator V3.9.', 'Sent design brief to Orchestrator V3.9.'));
          }}
        />
      )}
      {tab === 'factory_v400' && (
        <FactoryV400View
          lang={lang}
          role={role}
          onRefreshHub={onRefresh}
          onNotify={onNotify}
          onNavigate={onNavigate}
        />
      )}
      {tab === 'autonomous_v392' && (
        <AutonomousFactoryCenter
          lang={lang}
          role={role}
          onRefreshHub={onRefresh}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
