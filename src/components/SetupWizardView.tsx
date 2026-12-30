import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  Loader2,
  Sparkles,
  Layers,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Download,
  Search,
  UserCheck,
} from 'lucide-react';
import type {
  AutomationCheckpoint,
  AutomationJob,
  BatchResolutionItem,
  HubStore,
  Lang,
  MappingChangeLogEntry,
  OwnerDecisionKind,
  OwnerResolutionQueueItem,
  ProjectRegistryClass,
  RepositoryRecord,
} from '../types.ts';
import { formatDateTime, tr } from '../i18n.ts';
import {
  analyzeBatchSetup,
  apiRequest,
  cancelAutomationJob,
  confirmBatchCandidates,
  confirmVercelProject,
  fetchAutomationCheckpoints,
  fetchAutomationJobs,
  fetchCanonicalRegistry,
  fetchGithubRepositories,
  fetchMappingChangeLog,
  fetchOwnerResolutionQueue,
  fetchProjectResources,
  investigateProjectVercel404,
  lookupGithubRepositoryById,
  resolveAutomationCheckpoint,
  resolveProjectCandidate,
  resumeAutomationJob,
  retryFailedJob,
  reverseLookupVercelProject,
  rollbackMappingChange,
  runBatchSetup,
  runOneClickSetup,
  submitOwnerDecision,
  syncProjectResources,
  updateProjectSharedPlatform,
  verifyProjectResources,
  type ProjectResourcesResponse,
} from '../api.ts';

const REGISTRY_CLASS_LABEL: Record<ProjectRegistryClass, string> = {
  active: 'Đang hoạt động',
  consolidated: 'Hợp nhất (Pro bảo toàn)',
  historical: 'Lịch sử',
  no_source: 'Chưa có mã nguồn',
  non_software: 'Phi phần mềm',
};

interface SetupWizardProps {
  store: HubStore;
  lang: Lang;
  initialProjectId?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const RESOURCE_LABEL: Record<'github' | 'vercel' | 'supabase' | 'gemini', string> = {
  github: 'GitHub Repository',
  vercel: 'Vercel Project',
  supabase: 'Supabase Project',
  gemini: 'Gemini AI Gateway',
};

const RESOURCE_STATUS_STYLE: Record<string, string> = {
  verified: 'text-emerald-700 dark:text-emerald-400',
  linked_unverified: 'text-amber-700 dark:text-amber-400',
  failed: 'text-rose-700 dark:text-rose-400',
  unlinked: 'text-slate-500 dark:text-slate-400',
};

const RESOURCE_STATUS_LABEL = (status: string, lang: Lang) => {
  switch (status) {
    case 'verified':
      return tr(lang, 'Đã xác minh live', 'Live Verified');
    case 'linked_unverified':
      return tr(lang, 'Đã gắn, chưa xác minh', 'Linked (Unverified)');
    case 'failed':
      return tr(lang, 'Xác minh thất bại', 'Verification Failed');
    default:
      return tr(lang, 'Chưa liên kết', 'Unlinked');
  }
};

const REPORT_MODE_LABEL = (mode: string | undefined, lang: Lang) => {
  switch (mode) {
    case 'live_verified':
      return {
        text: tr(lang, 'XÁC MINH LIVE', 'LIVE VERIFIED'),
        cls: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'partial_verified':
      return {
        text: tr(lang, 'XÁC MINH MỘT PHẦN', 'PARTIAL VERIFIED'),
        cls: 'text-amber-700 dark:text-amber-400',
      };
    default:
      return {
        text: tr(lang, 'CHƯA XÁC MINH LIVE', 'UNVERIFIED / SIMULATED'),
        cls: 'text-slate-500 dark:text-slate-400',
      };
  }
};

export const SetupWizardView: React.FC<SetupWizardProps> = ({
  store,
  lang,
  initialProjectId,
  onRefresh,
  onNotify,
}) => {
  const activeProjects = useMemo(
    () => store.projects.filter((p) => !p.isDeleted),
    [store.projects]
  );

  const [wizardMode, setWizardMode] = useState<'quick' | 'batch' | 'owner_center' | 'advanced'>('quick');
  const [step, setStep] = useState(1);
  const [projectId, setProjectId] = useState(initialProjectId || activeProjects[0]?.id || '');
  const [serviceIds, setServiceIds] = useState<string[]>(['github', 'vercel', 'supabase', 'gemini']);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [approvedPlan, setApprovedPlan] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingRes, setLoadingRes] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [resourceData, setResourceData] = useState<ProjectResourcesResponse | null>(null);
  const [liveResults, setLiveResults] = useState<
    Record<string, { ok: boolean; status: string; message: string }> | null
  >(null);
  const [syncNotes, setSyncNotes] = useState<string[]>([]);

  // V3.4.0 / V3.4.1 Quick One-Click Connect & Smart Batch Resolution state
  const [dryRun, setDryRun] = useState(true); // TH81: Dry-run ON by default
  const [runningOneClick, setRunningOneClick] = useState(false);
  const [activeJob, setActiveJob] = useState<AutomationJob | null>(null);
  const [pipelineStages, setPipelineStages] = useState<string[]>([
    'DISCOVER',
    'MATCH',
    'VALIDATE',
    'PLAN',
    'AUTHORIZE',
    'CONNECT',
    'CONFIGURE',
    'VERIFY',
    'SYNC',
    'REPORT',
  ]);
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [checkpoints, setCheckpoints] = useState<AutomationCheckpoint[]>([]);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resumingJobId, setResumingJobId] = useState<string | null>(null);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [runningBatch, setRunningBatch] = useState(false);
  const [analyzingBatch, setAnalyzingBatch] = useState(false);
  const [batchItems, setBatchItems] = useState<BatchResolutionItem[]>([]);
  const [batchFilter, setBatchFilter] = useState<string>('ACTIVE_FIRST');
  const [repoOverrides, setRepoOverrides] = useState<Record<string, string>>({});
  const [batchReport, setBatchReport] = useState<
    Array<{ projectId: string; projectCode?: string; status: string; resolutionStatus?: string; message: string }>
  >([]);
  const [lastBatchJob, setLastBatchJob] = useState<AutomationJob | null>(null);
  const [batchVercelMeta, setBatchVercelMeta] = useState<{ count?: number; diagnosisCode?: string | null } | null>(null);
  const [canonicalCounts, setCanonicalCounts] = useState<Record<string, number> | null>(null);
  const [canonicalCandidateCount, setCanonicalCandidateCount] = useState<number>(0);
  const [changeLogs, setChangeLogs] = useState<MappingChangeLogEntry[]>([]);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  // V3.5.2 Active Projects First & Bulk Confirm Priority Candidates state
  const [activeSummary, setActiveSummary] = useState<{
    activeTotal: number;
    activeVerified: number;
    activeReady: number;
    activeNeedsOwner: number;
    activeUnknown: number;
    nonSoftwareCount: number;
    historicalCount: number;
    consolidatedCount: number;
    noSourceCount: number;
    notRequiredCount: number;
  } | null>(null);
  const [showBulkConfirm, setShowBulkConfirm] = useState(false);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([]);
  const [bulkPreview, setBulkPreview] = useState<Array<{ projectId: string; projectCode: string; repoFullName: string; action: string; reason: string }> | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  // V3.5.3 One-Click Setup live progress & job control state
  const [liveProgress, setLiveProgress] = useState<{
    active: boolean;
    processed: number;
    total: number;
    currentCode: string;
    currentService: string;
    startedAt: number;
    elapsedSec: number;
  } | null>(null);
  const [retryingFailedId, setRetryingFailedId] = useState<string | null>(null);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);
  // V3.5.4 Owner Resolution Center & Searchable Paginated Repository Picker state
  const [ownerQueue, setOwnerQueue] = useState<OwnerResolutionQueueItem[]>([]);
  const [ownerWaitingCount, setOwnerWaitingCount] = useState<number>(0);
  const [showResolvedQueue, setShowResolvedQueue] = useState<boolean>(false);
  const [loadingOwnerQueue, setLoadingOwnerQueue] = useState<boolean>(false);
  const [pickerProject, setPickerProject] = useState<{ id: string; code: string; name: string } | null>(null);
  const [pickerQuery, setPickerQuery] = useState<string>('');
  const [pickerPage, setPickerPage] = useState<number>(1);
  const [pickerLoading, setPickerLoading] = useState<boolean>(false);
  const [pickerResult, setPickerResult] = useState<{
    items: RepositoryRecord[];
    total: number;
    page: number;
    totalPages: number;
    hasMore: boolean;
    totalInventory: number;
  } | null>(null);
  const [pickerIdInput, setPickerIdInput] = useState<string>('');
  const [pickerIdBusy, setPickerIdBusy] = useState<boolean>(false);

  useEffect(() => {
    if (!liveProgress?.active) return;
    const timer = setInterval(() => {
      setLiveProgress((prev) =>
        prev && prev.active ? { ...prev, elapsedSec: Math.max(0, Math.floor((Date.now() - prev.startedAt) / 1000)) } : prev
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [liveProgress?.active]);

  const project = activeProjects.find((p) => p.id === projectId) || activeProjects[0];

  const loadOwnerQueue = useCallback(async (includeResolved = showResolvedQueue) => {
    setLoadingOwnerQueue(true);
    try {
      const qRes = await fetchOwnerResolutionQueue(includeResolved);
      setOwnerQueue(qRes.items || []);
      setOwnerWaitingCount(qRes.waitingCount ?? 0);
    } catch {
      // Keep UI usable even if optional queue fails
    } finally {
      setLoadingOwnerQueue(false);
    }
  }, [showResolvedQueue]);

  const loadAutomationState = useCallback(async () => {
    try {
      const [jobsRes, chkRes, regRes, logRes, qRes] = await Promise.all([
        fetchAutomationJobs(),
        fetchAutomationCheckpoints(),
        fetchCanonicalRegistry().catch(() => null),
        fetchMappingChangeLog().catch(() => null),
        fetchOwnerResolutionQueue(showResolvedQueue).catch(() => null),
      ]);
      setJobs(jobsRes.jobs || []);
      setCheckpoints(chkRes.checkpoints || []);
      if (regRes) {
        setCanonicalCounts(regRes.classCounts || null);
        setCanonicalCandidateCount(regRes.candidateCount || 0);
      }
      if (logRes) {
        setChangeLogs(logRes.entries || []);
      }
      if (qRes) {
        setOwnerQueue(qRes.items || []);
        setOwnerWaitingCount(qRes.waitingCount ?? 0);
      }
    } catch {
      // Keep UI usable even if optional endpoints are unavailable
    }
  }, [showResolvedQueue]);

  useEffect(() => {
    void loadAutomationState();
  }, [loadAutomationState]);

  const loadResources = useCallback(async (pid: string) => {
    if (!pid) return;
    setLoadingRes(true);
    try {
      const data = await fetchProjectResources(pid);
      setResourceData(data);
    } catch {
      setResourceData(null);
    } finally {
      setLoadingRes(false);
    }
  }, []);

  useEffect(() => {
    if (project?.id) {
      setLiveResults(null);
      setSyncNotes([]);
      void loadResources(project.id);
    }
  }, [project?.id, loadResources]);

  const missingEnvs = useMemo(
    () =>
      store.envVars.filter(
        (e) => e.projectId === project?.id && e.status === 'missing'
      ),
    [store.envVars, project]
  );

  const resourceSummaryRows = useMemo(() => {
    if (!resourceData) return [];
    const { resources, systemStatus } = resourceData;
    return [
      {
        key: 'github' as const,
        sysState: systemStatus.github.state,
        prjStatus: resources.github.status,
        target: resources.github.repoFullName
          ? `${resources.github.repoFullName}@${resources.github.branch || 'main'}`
          : tr(lang, 'Chưa gắn repository', 'No repository linked'),
        error: resources.github.lastError,
      },
      {
        key: 'vercel' as const,
        sysState: systemStatus.vercel.state,
        prjStatus: resources.vercel.status,
        target:
          resources.vercel.projectName || resources.vercel.productionUrl || tr(lang, 'Chưa gắn Vercel project', 'No Vercel project linked'),
        error: resources.vercel.lastError,
      },
      {
        key: 'supabase' as const,
        sysState: systemStatus.supabase.state,
        prjStatus: resources.supabase.status,
        target: resources.supabase.projectRef || tr(lang, 'Chưa gắn project ref', 'No project ref linked'),
        error: resources.supabase.lastError,
      },
      {
        key: 'gemini' as const,
        sysState: systemStatus.gemini.state,
        prjStatus: resources.gemini.status,
        target: resources.gemini.model || systemStatus.gemini.activeModelLabel || 'gemini',
        error: resources.gemini.lastError,
      },
    ];
  }, [resourceData, lang]);

  const verifiedResourceCount = resourceSummaryRows.filter((r) => r.prjStatus === 'verified').length;

  const checklist = useMemo(() => {
    const items = [
      { id: 'chk-scope', label: tr(lang, 'Xác nhận phạm vi môi trường (Preview trước Production)', 'Confirm environment scope (Preview before Production)') },
      { id: 'chk-perms', label: tr(lang, 'Cấp quyền OAuth/API tối thiểu (chỉ đọc metadata & kiểm tra kết nối)', 'Grant least-privilege OAuth/API scopes') },
      { id: 'chk-secret', label: tr(lang, 'Lưu secret trên hạ tầng máy chủ / biến môi trường bảo mật', 'Store secrets securely on server env vars') },
    ];
    serviceIds.forEach((sid) => {
      const svc = store.services.find((s) => s.id === sid);
      if (svc) {
        items.push({
          id: `chk-${sid}`,
          label: tr(
            lang,
            `Xác minh điều kiện tích hợp cho ${svc.name}`,
            `Verify integration prerequisites for ${svc.name}`
          ),
        });
      }
    });
    return items;
  }, [serviceIds, store.services, lang]);

  const completedCount = checklist.filter((i) => checkedItems[i.id]).length;

  const toggleService = (id: string) => {
    setServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleVerifyLive = async () => {
    if (!project) return;
    setVerifying(true);
    try {
      const targets = (['github', 'vercel', 'supabase', 'gemini'] as const).filter((t) =>
        serviceIds.includes(t)
      );
      const res = await verifyProjectResources(
        project.id,
        targets.length > 0 ? targets : ['github', 'vercel', 'supabase', 'gemini']
      );
      setLiveResults(res.results);
      setResourceData((prev) =>
        prev
          ? { ...prev, resources: res.resources, systemStatus: res.systemStatus }
          : null
      );
      await onRefresh();
      const passed = Object.values(res.results).filter((r) => r.ok).length;
      onNotify(
        tr(
          lang,
          `Đã kiểm tra live ${Object.keys(res.results).length} dịch vụ cho ${project.code}: ${passed} xác minh thành công.`,
          `Live check complete for ${project.code}: ${passed}/${Object.keys(res.results).length} verified.`
        ),
        passed > 0 ? 'info' : 'error'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Verify failed', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleSyncLive = async () => {
    if (!project) return;
    setSyncing(true);
    try {
      const res = await syncProjectResources(project.id);
      setSyncNotes(res.notes || []);
      setResourceData((prev) =>
        prev
          ? { ...prev, resources: res.resources, systemStatus: res.systemStatus }
          : null
      );
      await onRefresh();
      onNotify(
        tr(
          lang,
          `Đã đồng bộ metadata dự án ${project.code} (${res.notes?.length || 0} ghi chú).`,
          `Synced resource metadata for ${project.code}.`
        )
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleAccept = async () => {
    if (!project) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ mode?: string; evidenceSummary?: string }>(
        '/api/wizard/accept',
        {
          method: 'POST',
          body: JSON.stringify({
            projectId: project.id,
            serviceIds,
            checklistCompleted: completedCount,
            checklistTotal: checklist.length,
            missingEnvCount: missingEnvs.length,
          }),
        }
      );
      await onRefresh();
      const modeInfo = REPORT_MODE_LABEL(res?.mode, lang);
      onNotify(
        tr(
          lang,
          `Đã lưu báo cáo nghiệm thu [${modeInfo.text}] cho ${project.code}.`,
          `Saved acceptance report [${modeInfo.text}] for ${project.code}.`
        )
      );
      setStep(5);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOneClickRun = async (retryJobId?: string) => {
    if (!project) return;
    setRunningOneClick(true);
    try {
      const targets = (['github', 'vercel', 'supabase', 'gemini'] as const).filter((t) =>
        serviceIds.includes(t)
      );
      const res = await runOneClickSetup({
        projectId: project.id,
        services: targets.length > 0 ? targets : ['github', 'vercel', 'supabase', 'gemini'],
        dryRun,
        retryJobId,
      });
      setActiveJob(res.job);
      if (res.stages?.length) setPipelineStages(res.stages);
      await Promise.all([loadResources(project.id), loadAutomationState(), onRefresh()]);
      onNotify(res.job.summary, res.job.status === 'failed' ? 'error' : 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Thiết lập tự động thất bại', 'error');
    } finally {
      setRunningOneClick(false);
    }
  };

  const handleResolveCheckpoint = async (checkpointId: string, decision: 'approved' | 'rejected') => {
    setResolvingId(checkpointId);
    try {
      await resolveAutomationCheckpoint(checkpointId, decision);
      await Promise.all([loadAutomationState(), onRefresh()]);
      onNotify(
        decision === 'approved'
          ? tr(lang, 'Đã phê duyệt điểm dừng xác thực.', 'Checkpoint approved.')
          : tr(lang, 'Đã từ chối điểm dừng xác thực.', 'Checkpoint rejected.')
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xử lý điểm dừng thất bại', 'error');
    } finally {
      setResolvingId(null);
    }
  };

  const handleAnalyzeBatch = async () => {
    setAnalyzingBatch(true);
    try {
      const res = await analyzeBatchSetup({
        projectIds: batchIds.length > 0 ? batchIds : [],
        repoOverrides,
        includeLiveInventory: true,
      });
      setBatchItems(res.items || []);
      setActiveSummary(res.activeSummary || null);
      setBatchVercelMeta({
        count: res.vercelInventoryCount,
        diagnosisCode: res.vercelDiagnosisCode ?? null,
      });
      const vcInfo =
        typeof res.vercelInventoryCount === 'number'
          ? ` · Vercel inventory: ${res.vercelInventoryCount} project`
          : '';
      const activeInfo = res.activeSummary ? ` · Active: ${res.activeSummary.activeTotal}` : '';
      onNotify(`Đã làm mới tài nguyên ${res.total} dự án${activeInfo}${vcInfo}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Làm mới tài nguyên thất bại', 'error');
    } finally {
      setAnalyzingBatch(false);
    }
  };

  const bulkCandidates = useMemo(
    () =>
      batchItems.filter(
        (i) => Boolean(i.candidateRepo) && !i.preservedVerified && i.currentRepo.toLowerCase() !== i.candidateRepo?.toLowerCase()
      ),
    [batchItems]
  );

  const handleOpenBulkConfirm = async () => {
    let items = batchItems;
    if (items.length === 0) {
      setAnalyzingBatch(true);
      try {
        const res = await analyzeBatchSetup({ projectIds: [], repoOverrides, includeLiveInventory: false });
        items = res.items || [];
        setBatchItems(items);
        setActiveSummary(res.activeSummary || null);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Không tải được danh sách ứng viên', 'error');
        return;
      } finally {
        setAnalyzingBatch(false);
      }
    }
    const eligible = items
      .filter((i) => Boolean(i.candidateRepo) && !i.preservedVerified && i.currentRepo.toLowerCase() !== i.candidateRepo?.toLowerCase())
      .map((i) => i.projectId);
    setBulkSelectedIds(eligible);
    setBulkPreview(null);
    setShowBulkConfirm(true);
  };

  const handleRunBulkConfirm = async (isDryRun: boolean) => {
    const confirmations = bulkCandidates
      .filter((c) => bulkSelectedIds.includes(c.projectId) && c.candidateRepo)
      .map((c) => ({ projectId: c.projectId, repoFullName: c.candidateRepo! }));
    if (confirmations.length === 0) {
      onNotify('Hãy chọn ít nhất 1 ứng viên repository để xác nhận.', 'error');
      return;
    }
    setBulkBusy(true);
    try {
      const res = await confirmBatchCandidates({ confirmations, dryRun: isDryRun });
      setBulkPreview(res.planned);
      if (isDryRun) {
        onNotify(`[Dry-run] Sẽ liên kết ${res.willLinkCount} repo · bỏ qua ${res.skippedCount} (không ghi dữ liệu).`);
      } else {
        onNotify(`Đã xác nhận liên kết ${res.appliedCount} repository ưu tiên (linked_unverified).`);
        await Promise.all([loadAutomationState(), onRefresh(), handleAnalyzeBatch()]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xác nhận hàng loạt thất bại', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRowReverseLookup = async (item: BatchResolutionItem) => {
    setRowBusyId(item.projectId);
    try {
      const res = await reverseLookupVercelProject(item.projectId, {
        vercelProjectNameOrId: item.vercelReverseLookupHint || item.vercelProjectName || undefined,
        apply: false,
        dryRun,
      });
      onNotify(
        `${dryRun ? '[Dry-run] ' : ''}${res.evidence}${res.discoveredCandidate ? ` · Sẵn sàng nhấn "Xác nhận repository tìm được".` : ''}`,
        res.found ? 'info' : 'error'
      );
      if (!dryRun && res.found) {
        await Promise.all([loadAutomationState(), onRefresh(), handleAnalyzeBatch()]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Truy ngược Vercel thất bại', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleConfirmDiscoveredRepo = async (
    targetProjectId: string,
    vercelHint?: string | null,
    expectedRepo?: string | null
  ) => {
    setRowBusyId(targetProjectId);
    try {
      const res = await reverseLookupVercelProject(targetProjectId, {
        vercelProjectNameOrId: vercelHint || undefined,
        apply: !dryRun,
        dryRun,
      });
      if (dryRun) {
        onNotify(
          `[Dry-run] Sẽ xác nhận ${res.repoFullName || expectedRepo || 'repository'} (không ghi dữ liệu). Tắt Dry-run để áp dụng.`,
          res.found ? 'info' : 'error'
        );
      } else if (res.applied) {
        onNotify(`Đã xác nhận repository ${res.repoFullName} (linked_unverified).`);
        await Promise.all([loadAutomationState(), onRefresh(), batchItems.length > 0 ? handleAnalyzeBatch() : Promise.resolve()]);
      } else {
        onNotify(res.evidence, 'error');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xác nhận repository tìm được thất bại', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleConfirmSharedPlatform = async (targetProjectId: string, partnerCode: string) => {
    setRowBusyId(targetProjectId);
    try {
      const res = await updateProjectSharedPlatform(targetProjectId, {
        sharedPlatformWith: partnerCode,
        confirmed: true,
        dryRun,
      });
      if (dryRun) {
        onNotify(`[Dry-run · chưa ghi] Sẽ xác nhận dùng chung nền tảng ${partnerCode}.`);
      } else {
        onNotify(`[Đã lưu] Xác nhận dùng chung nền tảng kỹ thuật ${res.sharedPlatformWith} (không nhân bản deployment/DB).`);
        await Promise.all([loadAutomationState(), onRefresh(), loadOwnerQueue(showResolvedQueue), batchItems.length > 0 ? handleAnalyzeBatch() : Promise.resolve()]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xác nhận dùng chung nền tảng thất bại', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleConfirmVercelProject = async (
    targetProjectId: string,
    vc: {
      id: string;
      name: string;
      teamId?: string | null;
      teamSlug?: string | null;
      productionUrl?: string | null;
      domains?: string[];
    }
  ) => {
    setRowBusyId(targetProjectId);
    try {
      const primaryDomain = vc.domains?.[0] || null;
      const res = await confirmVercelProject(targetProjectId, {
        vercelProjectId: vc.id,
        projectName: vc.name,
        teamId: vc.teamId || null,
        teamSlug: vc.teamSlug || null,
        productionUrl: vc.productionUrl || null,
        domain: primaryDomain,
        dryRun,
      });
      if (dryRun) {
        onNotify(`[Dry-run · chưa ghi] ${res.evidence}`);
      } else {
        onNotify(`[Đã lưu] ${res.evidence}`);
        await Promise.all([loadAutomationState(), onRefresh(), loadOwnerQueue(showResolvedQueue), batchItems.length > 0 ? handleAnalyzeBatch() : Promise.resolve()]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xác nhận Vercel project thất bại', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleOwnerDecision = async (
    targetProjectId: string,
    decision: OwnerDecisionKind,
    options?: { note?: string; repoFullName?: string; githubRepoId?: number | null; sharedPlatformWith?: string | null }
  ) => {
    setRowBusyId(targetProjectId);
    try {
      const res = await submitOwnerDecision(targetProjectId, {
        decision,
        note: options?.note,
        repoFullName: options?.repoFullName,
        githubRepoId: options?.githubRepoId,
        sharedPlatformWith: options?.sharedPlatformWith,
        dryRun,
      });
      if (dryRun) {
        onNotify(`[Dry-run] Sẽ ghi nhận quyết định "${decision}" (không ghi dữ liệu).`);
      } else {
        const label =
          decision === 'deferred'
            ? 'Đã tạm hoãn (giữ nguyên tài nguyên hiện hữu).'
            : decision === 'no_source'
            ? 'Đã đánh dấu tạm chưa có mã nguồn.'
            : decision === 'pending'
            ? 'Đã mở lại yêu cầu xử lý.'
            : `Đã ghi nhận quyết định "${decision}".`;
        onNotify(label);
        await Promise.all([loadAutomationState(), onRefresh(), batchItems.length > 0 ? handleAnalyzeBatch() : Promise.resolve()]);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể ghi nhận quyết định của Owner', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const loadPickerRepos = useCallback(async (q: string, page: number) => {
    setPickerLoading(true);
    try {
      const res = await fetchGithubRepositories({ q, page, pageSize: 30 });
      setPickerResult({
        items: res.items || [],
        total: res.total || 0,
        page: res.page || 1,
        totalPages: res.totalPages || 1,
        hasMore: Boolean(res.hasMore),
        totalInventory: res.totalInventory || 0,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không tải được danh sách repository', 'error');
    } finally {
      setPickerLoading(false);
    }
  }, [onNotify]);

  const openRepoPicker = (target: { id: string; code: string; name: string }, initialQuery = '') => {
    setPickerProject(target);
    setPickerQuery(initialQuery);
    setPickerPage(1);
    setPickerIdInput(/^\d+$/.test(initialQuery.trim()) ? initialQuery.trim() : '');
    void loadPickerRepos(initialQuery, 1);
  };

  const handleLookupRepoById = async () => {
    const num = Number(pickerIdInput.replace(/^#/, '').trim());
    if (!Number.isInteger(num) || num <= 0) {
      onNotify('Nhập GitHub repository ID là số nguyên dương (ví dụ: 1514710143).', 'error');
      return;
    }
    setPickerIdBusy(true);
    try {
      const res = await lookupGithubRepositoryById(num, { addToCache: !dryRun, dryRun });
      onNotify(res.evidence, res.found ? 'info' : 'error');
      if (res.found && res.repository) {
        setPickerQuery(String(res.repository.githubRepoId));
        setPickerPage(1);
        await loadPickerRepos(String(res.repository.githubRepoId), 1);
        if (!dryRun && res.addedToCache) await onRefresh();
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tra cứu GitHub ID thất bại', 'error');
    } finally {
      setPickerIdBusy(false);
    }
  };

  const handleRowInvestigate404 = async (item: BatchResolutionItem) => {
    setRowBusyId(item.projectId);
    try {
      const res = await investigateProjectVercel404(item.projectId);
      onNotify(`[${res.causeCode}] ${res.diagnosis} ${res.remediation}`, res.matchedElsewhere ? 'info' : 'error');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Điều tra Vercel 404 thất bại', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleRowFreshCi = async (item: BatchResolutionItem) => {
    setRowBusyId(item.projectId);
    try {
      const res = await verifyProjectResources(item.projectId, ['github'], { forceFreshCi: true });
      const msg = res.results.github?.message || 'Đã kiểm tra CI mới.';
      onNotify(msg, res.results.github?.ok ? 'info' : 'error');
      await Promise.all([onRefresh(), handleAnalyzeBatch()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Kiểm tra CI mới thất bại', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleRowResolveCandidate = async (item: BatchResolutionItem) => {
    setRowBusyId(item.projectId);
    try {
      const res = await resolveProjectCandidate(item.projectId, !dryRun, dryRun);
      onNotify(
        `${dryRun ? '[Dry-run] ' : ''}[${res.status}] ${res.evidence}${res.checkpointInstruction ? ` ${res.checkpointInstruction}` : ''}`,
        res.status === 'FOUND_SINGLE' ? 'info' : 'error'
      );
      await Promise.all([loadAutomationState(), onRefresh(), batchItems.length > 0 ? handleAnalyzeBatch() : Promise.resolve()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rà soát ứng viên thất bại', 'error');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleRetryFailedJob = async (jobId: string) => {
    setRetryingFailedId(jobId);
    try {
      const res = await retryFailedJob(jobId);
      if (res.job?.type === 'batch_setup') setLastBatchJob(res.job);
      await Promise.all([loadAutomationState(), onRefresh(), project?.id ? loadResources(project.id) : Promise.resolve()]);
      onNotify(
        res.message || `Đã thử lại ${res.retriedCount} dự án lỗi · khắc phục: ${res.resolvedCount}.`,
        (res.stillFailed?.length || 0) > 0 ? 'error' : 'info'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể thử lại dự án lỗi', 'error');
    } finally {
      setRetryingFailedId(null);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    setCancellingJobId(jobId);
    try {
      const res = await cancelAutomationJob(jobId);
      if (res.job?.type === 'batch_setup') setLastBatchJob(res.job);
      await loadAutomationState();
      onNotify(`Đã hủy tác vụ ${jobId}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể hủy tác vụ', 'error');
    } finally {
      setCancellingJobId(null);
    }
  };

  const handleBatchRun = async (modeOverride?: 'preview' | 'link_safe' | 'verify_and_sync' | 'auto_complete') => {
    const defaultActiveIds =
      batchItems.length > 0
        ? batchItems.filter((i) => i.registryClass === 'active').map((i) => i.projectId)
        : activeProjects.map((p) => p.id);
    const targetIds = batchIds.length > 0 ? batchIds : modeOverride === 'auto_complete' ? defaultActiveIds : activeProjects.map((p) => p.id);
    if (targetIds.length === 0) return;
    const effectiveMode = modeOverride ?? (dryRun ? 'preview' : 'auto_complete');
    const isDryRun = effectiveMode === 'preview';
    const firstProj = activeProjects.find((p) => p.id === targetIds[0]);
    setRunningBatch(true);
    setLiveProgress({
      active: true,
      processed: 0,
      total: targetIds.length,
      currentCode: firstProj?.code || 'BATCH',
      currentService: effectiveMode === 'link_safe' ? 'GitHub/Vercel Safe Link' : 'GitHub · Vercel · Runtime · CI',
      startedAt: Date.now(),
      elapsedSec: 0,
    });
    try {
      const targets = (['github', 'vercel', 'supabase', 'gemini'] as const).filter((t) =>
        serviceIds.includes(t)
      );
      const res = await runBatchSetup({
        projectIds: targetIds,
        services: targets.length > 0 ? targets : ['github', 'vercel', 'supabase', 'gemini'],
        dryRun: isDryRun,
        mode: effectiveMode,
        verifyLive: effectiveMode === 'verify_and_sync' || effectiveMode === 'auto_complete',
        repoOverrides,
      });
      setBatchReport(res.report || []);
      setLastBatchJob(res.job);
      if (res.items) setBatchItems(res.items);
      setLiveProgress((prev) =>
        prev
          ? {
              ...prev,
              active: false,
              processed: res.job.executionMetrics?.processedCount ?? targetIds.length,
              total: res.job.executionMetrics?.totalCount ?? targetIds.length,
              currentService: 'REPORT',
            }
          : null
      );
      await Promise.all([
        loadAutomationState(),
        onRefresh(),
        project?.id ? loadResources(project.id) : Promise.resolve(),
      ]);
      onNotify(res.job.summary, res.job.status === 'failed' ? 'error' : 'info');
    } catch (err) {
      setLiveProgress(null);
      onNotify(err instanceof Error ? err.message : 'Chạy thiết lập hàng loạt thất bại', 'error');
    } finally {
      setRunningBatch(false);
    }
  };

  const handleExportBatchReport = async () => {
    // Always export full 44-project snapshot regardless of active UI filter
    let exportItems = batchItems;
    let exportActiveSummary = activeSummary;
    if (exportItems.length < activeProjects.length) {
      try {
        const full = await analyzeBatchSetup({ projectIds: [], repoOverrides, includeLiveInventory: false });
        exportItems = full.items || batchItems;
        exportActiveSummary = full.activeSummary || activeSummary;
      } catch {
        // Fallback to current batch items
      }
    }
    const payload = {
      schemaVersion: '3.8.2.1',
      exportedAt: new Date().toISOString(),
      job: lastBatchJob,
      executionMetrics: lastBatchJob?.executionMetrics || null,
      stageResults: lastBatchJob?.stageResults || [],
      canonicalClassCounts: canonicalCounts,
      activeSummary: exportActiveSummary,
      totalItems: exportItems.length,
      items: exportItems,
      report: batchReport,
      mappingChangeLog: changeLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tth-v354-batch-report-${exportItems.length}-projects-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify(`Đã xuất báo cáo đầy đủ ${exportItems.length} dự án (.json).`);
  };

  const handleRollbackChange = async (logId: string) => {
    setRollingBackId(logId);
    try {
      const res = await rollbackMappingChange(logId);
      await Promise.all([loadAutomationState(), onRefresh(), project?.id ? loadResources(project.id) : Promise.resolve()]);
      onNotify(`Đã hoàn tác liên kết cho ${res.project.code} (không xóa tài nguyên bên ngoài).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Hoàn tác liên kết thất bại.', 'error');
    } finally {
      setRollingBackId(null);
    }
  };

  const handleResumeJob = async (jobId: string) => {
    setResumingJobId(jobId);
    try {
      const res = await resumeAutomationJob(jobId);
      setLastBatchJob(res.job.type === 'batch_setup' ? res.job : lastBatchJob);
      await Promise.all([
        loadAutomationState(),
        onRefresh(),
        project?.id ? loadResources(project.id) : Promise.resolve(),
      ]);
      onNotify(`Đã tiếp tục tại chỗ job ${jobId} (giữ ${res.skippedCompleted.length} bước hoàn tất).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể tiếp tục job', 'error');
    } finally {
      setResumingJobId(null);
    }
  };

  const steps = [
    tr(lang, '1. Dự án & Liên kết', '1. Project & Links'),
    tr(lang, '2. Checklist & Env', '2. Checklist & Env'),
    tr(lang, '3. Kiểm tra kế hoạch', '3. Review Plan'),
    tr(lang, '4. Xác minh & Đồng bộ', '4. Live Verify & Sync'),
    tr(lang, '5. Nghiệm thu', '5. Acceptance'),
  ];

  const waitingCheckpoints = checkpoints.filter((c) => c.status === 'waiting_owner');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            {tr(lang, 'Thiết lập & Kết nối Tự động (One-Click Connect)', 'One-Click Setup & Connect')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {tr(
              lang,
              'Thiết lập một lần · Kết nối một chạm · Chỉ dừng lại khi cần xác thực hoặc duyệt chi phí.',
              'One-time setup · One-click connect · Human by exception.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setWizardMode('quick')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              wizardMode === 'quick'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {tr(lang, 'Quick Setup', 'Quick Setup')}
          </button>
          <button
            type="button"
            onClick={() => setWizardMode('batch')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              wizardMode === 'batch'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {tr(lang, 'Batch Setup', 'Batch Setup')}
          </button>
          <button
            type="button"
            onClick={() => {
              setWizardMode('owner_center');
              void loadOwnerQueue(showResolvedQueue);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              wizardMode === 'owner_center'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            {tr(lang, 'Owner Center', 'Owner Center')} ({ownerWaitingCount})
          </button>
          <button
            type="button"
            onClick={() => setWizardMode('advanced')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              wizardMode === 'advanced'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            {tr(lang, 'Advanced Setup', 'Advanced Setup')}
          </button>
        </div>
      </div>

      {/* QUICK SETUP (Default One-Click Connect) */}
      {wizardMode === 'quick' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  1. {tr(lang, 'Chọn dự án', 'Select project')}
                </span>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name} ({p.status})
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                  2. {tr(lang, 'Chọn dịch vụ kết nối', 'Select services')}
                </span>
                <div className="flex flex-wrap gap-2">
                  {(['github', 'vercel', 'supabase', 'gemini'] as const).map((sid) => {
                    const selected = serviceIds.includes(sid);
                    return (
                      <button
                        type="button"
                        key={sid}
                        onClick={() => toggleService(sid)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium uppercase cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sid}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                  className="accent-blue-700"
                />
                <span>{tr(lang, 'Chạy Dry-run (chỉ kiểm tra kế hoạch, không thay đổi trạng thái)', 'Dry-run mode (plan check only)')}</span>
              </label>
              <button
                type="button"
                data-testid="wizard-oneclick-btn"
                onClick={() => handleOneClickRun()}
                disabled={runningOneClick || !project}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {runningOneClick ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {runningOneClick
                  ? tr(lang, 'Đang chạy pipeline...', 'Running pipeline...')
                  : tr(lang, '3. TỰ ĐỘNG THIẾT LẬP', '3. AUTO SETUP')}
              </button>
            </div>

            {/* 10-Stage Pipeline */}
            <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
              {pipelineStages.map((stage, i) => {
                const isCurrent = activeJob?.stage === stage;
                const isCompleted = activeJob?.status === 'completed';
                return (
                  <span
                    key={stage}
                    className={`px-2 py-1 rounded border ${
                      isCurrent
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold'
                        : isCompleted
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500'
                    }`}
                  >
                    {i + 1}.{stage}
                  </span>
                );
              })}
            </div>

            {/* Active Job Progress */}
            {activeJob && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{activeJob.summary}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      Job {activeJob.id} · {activeJob.status.toUpperCase()} · {activeJob.progressPct}%
                      {activeJob.dryRun ? ' · DRY-RUN' : ''}
                    </p>
                  </div>
                  {activeJob.steps.some((s) => s.status === 'failed') && (
                    <button
                      type="button"
                      onClick={() => handleOneClickRun(activeJob.id)}
                      disabled={runningOneClick}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {tr(lang, 'Thử lại bước lỗi', 'Retry failed steps')}
                    </button>
                  )}
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  {activeJob.steps.map((s) => (
                    <div key={s.service} className="px-3.5 py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold uppercase text-slate-900 dark:text-white">{s.service}</p>
                        <p className="text-[11px] text-slate-500">{s.message}</p>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-semibold shrink-0 ${
                          s.status === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : s.status === 'checkpoint'
                            ? 'text-amber-700 dark:text-amber-400'
                            : s.status === 'failed'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {s.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Human Authentication Checkpoints */}
          {waitingCheckpoints.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/20 p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {tr(lang, `Điểm dừng chờ Owner xử lý (${waitingCheckpoints.length})`, `Human Checkpoints (${waitingCheckpoints.length})`)}
              </h2>
              <div className="divide-y divide-amber-200/70 dark:divide-amber-900/60 rounded-lg border border-amber-200 dark:border-amber-900 bg-white dark:bg-slate-900">
                {waitingCheckpoints.map((chk) => (
                  <div key={chk.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-slate-900 dark:text-white">{chk.title}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">{chk.instructions}</p>
                      <p className="text-[10px] font-mono text-slate-500 uppercase">
                        {chk.provider} · {chk.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={resolvingId === chk.id}
                        onClick={() => handleResolveCheckpoint(chk.id, 'approved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {tr(lang, 'Phê duyệt', 'Approve')}
                      </button>
                      <button
                        type="button"
                        disabled={resolvingId === chk.id}
                        onClick={() => handleResolveCheckpoint(chk.id, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-medium disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {tr(lang, 'Từ chối', 'Reject')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Automation Jobs */}
          {jobs.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr(lang, 'Lịch sử tác vụ gần đây', 'Recent Automation Jobs')}
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.slice(0, 6).map((j) => (
                  <div key={j.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">
                        {j.projectCode || 'BATCH'} · {j.summary}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {formatDateTime(j.createdAt, lang)} {j.dryRun ? '· DRY-RUN' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {(j.status === 'waiting_checkpoint' || j.status === 'partial_success' || j.status === 'failed') && (
                        <button
                          type="button"
                          onClick={() => handleResumeJob(j.id)}
                          disabled={resumingJobId === j.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-[11px] font-medium text-amber-800 dark:text-amber-300 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Tiếp tục
                        </button>
                      )}
                      <span className="font-mono text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                        {j.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SMART BATCH RESOLUTION CENTER (TH81) */}
      {wizardMode === 'batch' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr(lang, 'Trung tâm xử lý hàng loạt (Smart Batch Resolution)', 'Smart Batch Resolution Center')}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {tr(
                  lang,
                  'Dry-run bật mặc định. UNKNOWN không bao giờ hiển thị là sẵn sàng. Hỗ trợ chọn repository chính thức ngay tại bảng.',
                  'Dry-run enabled by default. UNKNOWN items are never marked ready.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                  className="accent-blue-700"
                />
                <span>Dry-run (mặc định bật)</span>
              </label>
              <button
                type="button"
                onClick={handleAnalyzeBatch}
                disabled={analyzingBatch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 font-medium cursor-pointer disabled:opacity-50"
              >
                {analyzingBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Làm mới toàn bộ tài nguyên
              </button>
              <button
                type="button"
                data-testid="batch-auto-complete-btn"
                onClick={() => handleBatchRun('auto_complete')}
                disabled={runningBatch}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {runningBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Tự động hoàn tất thiết lập
              </button>
              <button
                type="button"
                onClick={() => handleBatchRun('link_safe')}
                disabled={runningBatch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-medium cursor-pointer disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5" />
                Tự kết nối an toàn
              </button>
              <button
                type="button"
                onClick={handleOpenBulkConfirm}
                disabled={analyzingBatch || bulkBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-medium cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Xác nhận hàng loạt
              </button>
              <button
                type="button"
                onClick={handleExportBatchReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Xuất báo cáo toàn bộ ({activeProjects.length})
              </button>
            </div>
          </div>

          {liveProgress?.active && (
            <div className="rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-blue-900 dark:text-blue-200">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  Đang xử lý dự án <strong>{liveProgress.processed}/{liveProgress.total}</strong> ({liveProgress.currentCode}) · Dịch vụ: <strong className="font-mono">{liveProgress.currentService}</strong>
                </span>
              </div>
              <span className="font-mono text-blue-800 dark:text-blue-300">
                Thời gian: {liveProgress.elapsedSec}s
              </span>
            </div>
          )}

          {activeSummary && (
            <div className="rounded-lg border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/20 px-3.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-indigo-900 dark:text-indigo-200">
                <span className="font-semibold">Active Projects First ({activeSummary.activeTotal}):</span>
                <span className="font-mono">Đã xác minh: <strong>{activeSummary.activeVerified}</strong></span>
                <span className="font-mono">Sẵn sàng: <strong>{activeSummary.activeReady}</strong></span>
                <span className="font-mono">Chờ Owner: <strong>{activeSummary.activeNeedsOwner}</strong></span>
                <span className="font-mono">Chưa rõ: <strong>{activeSummary.activeUnknown}</strong></span>
              </div>
              <span className="font-mono text-slate-600 dark:text-slate-400">
                Không bắt buộc (phi PM/lịch sử): <strong>{activeSummary.notRequiredCount}</strong>
              </span>
            </div>
          )}

          {showBulkConfirm && (
            <div className="rounded-lg border border-indigo-300 dark:border-indigo-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white text-xs">
                    Xác nhận hàng loạt repository ưu tiên ({bulkSelectedIds.length}/{bulkCandidates.length})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Mọi liên kết xác nhận được gắn trạng thái linked_unverified (source=owner_confirmed), không giả mạo VERIFIED và không ghi đè 5 liên kết đã xác minh.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkConfirm(false)}
                  className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              {bulkCandidates.length === 0 ? (
                <p className="text-[11px] text-slate-500">Không có ứng viên ưu tiên mới nào cần xác nhận.</p>
              ) : (
                <>
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded border border-slate-200 dark:border-slate-800">
                    {bulkCandidates.map((cand) => (
                      <label key={cand.projectId} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] cursor-pointer">
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={bulkSelectedIds.includes(cand.projectId)}
                            onChange={() =>
                              setBulkSelectedIds((prev) =>
                                prev.includes(cand.projectId) ? prev.filter((id) => id !== cand.projectId) : [...prev, cand.projectId]
                              )
                            }
                            className="accent-indigo-700"
                          />
                          <span className="font-mono font-semibold">{cand.projectCode}</span>
                          <span className="truncate text-slate-700 dark:text-slate-300">{cand.projectName}</span>
                        </span>
                        <span className="font-mono text-indigo-700 dark:text-indigo-300 shrink-0">{cand.candidateRepo}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleRunBulkConfirm(true)}
                      disabled={bulkBusy}
                      className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                    >
                      Xem trước Dry-run
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunBulkConfirm(false)}
                      disabled={bulkBusy}
                      className="px-3 py-1.5 rounded-md bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {bulkBusy ? 'Đang lưu...' : `Xác nhận liên kết (${bulkSelectedIds.length})`}
                    </button>
                  </div>
                </>
              )}
              {bulkPreview && (
                <div className="rounded bg-slate-50 dark:bg-slate-950/60 p-2 text-[11px] font-mono space-y-0.5 max-h-32 overflow-y-auto">
                  {bulkPreview.map((p) => (
                    <div key={`${p.projectId}-${p.repoFullName}`} className="flex justify-between gap-2">
                      <span>{p.projectCode} → {p.repoFullName}</span>
                      <span className={p.action === 'will_link' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}>{p.action}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {canonicalCounts && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/30 px-3.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-800 dark:text-slate-100">Canonical Registry ({activeProjects.length}):</span>
                {(['active', 'consolidated', 'historical', 'no_source', 'non_software'] as ProjectRegistryClass[]).map((cls) => (
                  <span key={cls} className="font-mono">
                    {REGISTRY_CLASS_LABEL[cls]}: <strong>{canonicalCounts[cls] ?? 0}</strong>
                  </span>
                ))}
              </div>
              <span className="text-slate-500">
                Ứng viên ưu tiên (chưa mặc định xác minh): <strong>{canonicalCandidateCount}</strong> · Bảo toàn: <strong>5</strong>
              </span>
            </div>
          )}

          {batchVercelMeta && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-300">
                Vercel Inventory đã quét: <span className="font-mono font-semibold">{batchVercelMeta.count ?? 0}</span> project
                {batchVercelMeta.diagnosisCode ? ` · Mã chẩn đoán: ${batchVercelMeta.diagnosisCode}` : ''}
              </span>
              <span className="text-slate-500">Không tự gán project chỉ theo tên tương tự.</span>
            </div>
          )}

          {lastBatchJob && (() => {
            const jobTotal = lastBatchJob.executionMetrics?.totalCount ?? lastBatchJob.checkpointData?.totalTargetCount ?? (batchItems.length || lastBatchJob.processedCount || 0);
            const jobProcessed = lastBatchJob.executionMetrics?.processedCount ?? lastBatchJob.processedCount ?? 0;
            const jobProcessingPct = lastBatchJob.executionMetrics?.processingProgressPct ?? (jobTotal > 0 ? Math.round((jobProcessed / jobTotal) * 100) : 0);
            const jobVerified = lastBatchJob.executionMetrics?.verifiedCount ?? lastBatchJob.verifiedCount ?? 0;
            const jobNotRequired = lastBatchJob.executionMetrics?.notRequiredCount ?? 0;
            const jobEligible = lastBatchJob.executionMetrics?.eligibleCount ?? Math.max(0, jobTotal - jobNotRequired);
            const jobVerifPct = lastBatchJob.executionMetrics?.verificationRatePct ?? (jobEligible > 0 ? Math.round((jobVerified / jobEligible) * 100) : 0);
            const jobOwnerWait = lastBatchJob.checkpointCount ?? 0;
            return (
            <div className="rounded-lg border border-blue-200 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>{lastBatchJob.summary}</span>
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                        lastBatchJob.dryRun
                          ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      {lastBatchJob.dryRun ? 'DRY-RUN (chưa ghi)' : 'ĐÃ LƯU'}
                    </span>
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    Job {lastBatchJob.id} · Trạng thái: {lastBatchJob.status.toUpperCase()}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {(lastBatchJob.failedProjectIds?.length || lastBatchJob.failedCount || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => handleRetryFailedJob(lastBatchJob.id)}
                      disabled={retryingFailedId === lastBatchJob.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Chỉ thử lại dự án lỗi
                    </button>
                  )}
                  {(lastBatchJob.status === 'waiting_checkpoint' ||
                    lastBatchJob.status === 'partial_success' ||
                    lastBatchJob.status === 'failed' ||
                    Boolean(lastBatchJob.checkpointData?.remainingProjectIds?.length)) && (
                    <button
                      type="button"
                      onClick={() => handleResumeJob(lastBatchJob.id)}
                      disabled={resumingJobId === lastBatchJob.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Tiếp tục tác vụ chưa hoàn thành
                    </button>
                  )}
                  {lastBatchJob.status !== 'cancelled' && lastBatchJob.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => handleCancelJob(lastBatchJob.id)}
                      disabled={cancellingJobId === lastBatchJob.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-3 h-3" />
                      Hủy tác vụ
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="rounded border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 px-3 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300">Tiến độ xử lý (Batch)</span>
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                    {jobProcessingPct}% ({jobProcessed}/{jobTotal})
                  </span>
                </div>
                <div className="rounded border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 px-3 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-300">Xác minh liên kết (đủ điều kiện)</span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {jobVerifPct}% ({jobVerified}/{jobEligible})
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                <span>Đã xác minh liên kết: <strong>{jobVerified}</strong></span>
                <span>Liên kết an toàn: <strong>{lastBatchJob.executionMetrics?.unverifiedLinkedCount ?? 0}</strong></span>
                <span>Sẵn sàng: <strong>{lastBatchJob.readyCount ?? 0}</strong></span>
                <span>Không bắt buộc: <strong>{jobNotRequired}</strong></span>
                <span>Chờ Owner (Job / Center): <strong>{jobOwnerWait} / {ownerWaitingCount}</strong></span>
                <span>Lỗi: <strong>{lastBatchJob.failedCount ?? 0}</strong></span>
              </div>
              {lastBatchJob.stageResults && lastBatchJob.stageResults.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono">
                  {lastBatchJob.stageResults.map((st) => {
                    const stCls =
                      st.status === 'completed'
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                        : st.status === 'failed'
                        ? 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400'
                        : st.status === 'skipped'
                        ? 'border-slate-200 dark:border-slate-800 text-slate-400'
                        : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400';
                    return (
                      <span key={st.stage} title={st.evidence || st.stage} className={`px-2 py-0.5 rounded border ${stCls}`}>
                        {st.stage}: {st.status.toUpperCase()} ({st.durationMs}ms)
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
            );
          })()}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBatchIds(activeProjects.map((p) => p.id))}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Chọn tất cả ({activeProjects.length})
            </button>
            <button
              type="button"
              onClick={() => setBatchIds([])}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Bỏ chọn
            </button>
            {batchItems.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setBatchFilter('ACTIVE_FIRST')}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    batchFilter === 'ACTIVE_FIRST'
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                  }`}
                >
                  Active ưu tiên ({batchItems.filter((i) => i.registryClass === 'active').length})
                </button>
                <button
                  type="button"
                  onClick={() => setBatchFilter('OWNER_ONLY')}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    batchFilter === 'OWNER_ONLY'
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  Chỉ xem dự án cần Owner ({batchItems.filter((i) => i.status === 'NEEDS_OWNER_RESOLUTION' || i.status === 'NEEDS_AUTHORIZATION' || i.status === 'UNKNOWN').length})
                </button>
                <button
                  type="button"
                  onClick={() => setBatchFilter('FAILED_ONLY')}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    batchFilter === 'FAILED_ONLY'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  Chỉ xem dự án lỗi ({batchItems.filter((i) => i.status === 'FAILED' || i.executionStatus === 'failed').length})
                </button>
                <button
                  type="button"
                  onClick={() => setBatchFilter('CANDIDATES')}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    batchFilter === 'CANDIDATES'
                      ? 'border-indigo-700 bg-indigo-700 text-white'
                      : 'border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-300'
                  }`}
                >
                  Ứng viên ưu tiên ({batchItems.filter((i) => Boolean(i.candidateRepo) && !i.preservedVerified).length})
                </button>
                <button
                  type="button"
                  onClick={() => setBatchFilter('PRESERVED')}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    batchFilter === 'PRESERVED'
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  Bảo toàn ({batchItems.filter((i) => ['TIM001', 'TIM003', 'TIM005', 'TIM006', 'TIM009'].includes(i.projectCode.toUpperCase())).length})
                </button>
                {(['ALL', 'VERIFIED', 'READY_FOR_ONE_CLICK', 'NEEDS_OWNER_RESOLUTION', 'NEEDS_AUTHORIZATION', 'UNKNOWN', 'NOT_REQUIRED'] as const).map((st) => {
                  const count = st === 'ALL' ? batchItems.length : batchItems.filter((i) => i.status === st).length;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setBatchFilter(st);
                        if (st !== 'ALL') {
                          setBatchIds(batchItems.filter((i) => i.status === st).map((i) => i.projectId));
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md border font-mono text-[11px] cursor-pointer ${
                        batchFilter === st
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st} ({count})
                    </button>
                  );
                })}
              </>
            )}
          </div>

          {batchItems.length > 0 ? (
            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
              {batchItems
                .filter((i) => {
                  if (batchFilter === 'ALL') return true;
                  if (batchFilter === 'ACTIVE_FIRST') return i.registryClass === 'active';
                  if (batchFilter === 'OWNER_ONLY') {
                    return i.status === 'NEEDS_OWNER_RESOLUTION' || i.status === 'NEEDS_AUTHORIZATION' || i.status === 'UNKNOWN';
                  }
                  if (batchFilter === 'FAILED_ONLY') {
                    return i.status === 'FAILED' || i.executionStatus === 'failed';
                  }
                  if (batchFilter === 'CANDIDATES') {
                    return Boolean(i.candidateRepo) && !i.preservedVerified;
                  }
                  if (batchFilter === 'PRESERVED') {
                    return ['TIM001', 'TIM003', 'TIM005', 'TIM006', 'TIM009'].includes(i.projectCode.toUpperCase());
                  }
                  return i.status === batchFilter;
                })
                .map((item) => {
                  const checked = batchIds.includes(item.projectId);
                  const tone =
                    item.status === 'VERIFIED'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : item.status === 'READY_FOR_ONE_CLICK'
                      ? 'text-blue-700 dark:text-blue-400'
                      : item.status === 'NOT_REQUIRED'
                      ? 'text-slate-500 dark:text-slate-400'
                      : item.status === 'NEEDS_OWNER_RESOLUTION' || item.status === 'NEEDS_AUTHORIZATION'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-700 dark:text-rose-400';
                  return (
                    <div key={item.projectId} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setBatchIds((prev) =>
                              prev.includes(item.projectId) ? prev.filter((id) => id !== item.projectId) : [...prev, item.projectId]
                            )
                          }
                          className="accent-blue-700 mt-0.5"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                            <span className="font-mono">{item.projectCode}</span> · {item.projectName}
                            {item.registryClass && (
                              <span className="text-[10px] font-normal text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                {REGISTRY_CLASS_LABEL[item.registryClass]}
                              </span>
                            )}
                            {item.platformPreference === 'unified' && (
                              <span className="text-[10px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 px-1.5 py-0.5 rounded">
                                Ưu tiên Unified
                              </span>
                            )}
                            {item.platformPreference === 'pro_preserved' && (
                              <span className="text-[10px] font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                Pro bảo toàn
                              </span>
                            )}
                            {item.preservedVerified && (
                              <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                                Bảo toàn xác minh
                              </span>
                            )}
                            {item.paymentProvider === 'payos' && (
                              <span className="text-[10px] font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 px-1.5 py-0.5 rounded">
                                PayOS (chỉ đọc)
                              </span>
                            )}
                            {item.versionMismatch && (
                              <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5 rounded">
                                Lệch phiên bản
                              </span>
                            )}
                            {item.sharedPlatformWith && (
                              <span className="text-[10px] font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/40 px-1.5 py-0.5 rounded">
                                {item.inheritedFrom
                                  ? `Kế thừa từ ${item.inheritedFrom}${item.inheritedRepo ? ` (${item.inheritedRepo})` : ''}`
                                  : `Dùng chung: ${item.sharedPlatformWith}${item.sharedPlatformConfirmed ? ' (đã xác nhận)' : ' (gợi ý)'}`}
                              </span>
                            )}
                            {item.linkVerified && (
                              <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                                Liên kết đã xác minh
                              </span>
                            )}
                            {item.fullOperationalVerified && (
                              <span className="text-[10px] font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.5 rounded">
                                Nghiệm thu 7/7
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500">{item.incompleteReason || item.evidenceNote}</p>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-2 gap-y-0.5">
                            <span>GH: {item.currentRepo || (item.inheritedRepo ? `(kế thừa) ${item.inheritedRepo}` : item.candidateRepo ? `(ứng viên) ${item.candidateRepo}` : '—')}</span>
                            <span>VC: {item.vercelProjectName || item.vercelMatchStatus || '—'}{item.vercelMatchRule ? ` (${item.vercelMatchRule})` : ''}</span>
                            <span>DB: {item.databaseProvider} ({item.databaseStatus})</span>
                            <span>AI: {item.aiMode}{item.aiProvider && item.aiProvider !== 'none' ? `/${item.aiProvider}` : ''}</span>
                            {item.verificationMatrix && (
                              <span>Vận hành: {item.verificationMatrix.verifiedDimensionCount}/7 chiều</span>
                            )}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-2 gap-y-0.5">
                            <span>Hồ sơ: v{item.profileVersion || '—'}</span>
                            <span>Mã nguồn: v{item.sourceVersion || '—'}</span>
                            <span>Deploy: {item.deploymentVersion || '—'}</span>
                            <span>CI: {item.ciStatus || 'unknown'}</span>
                            <span>Health: {item.runtimeHealth || 'unknown'}</span>
                            {item.domain ? <span>· {item.domain}</span> : null}
                          </p>
                        </div>
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {item.discoveredCandidate?.repoFullName && !item.currentRepo && (
                          <button
                            type="button"
                            onClick={() =>
                              handleConfirmDiscoveredRepo(
                                item.projectId,
                                item.discoveredCandidate?.vercelProjectName || item.vercelReverseLookupHint,
                                item.discoveredCandidate?.repoFullName
                              )
                            }
                            disabled={rowBusyId === item.projectId}
                            className="px-2 py-1 rounded border border-emerald-500 bg-emerald-600 text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Xác nhận repository tìm được
                          </button>
                        )}
                        {item.sharedPlatformWith && !item.sharedPlatformConfirmed && (
                          <button
                            type="button"
                            onClick={() => handleConfirmSharedPlatform(item.projectId, item.sharedPlatformWith!)}
                            disabled={rowBusyId === item.projectId}
                            className="px-2 py-1 rounded border border-violet-500 bg-violet-600 text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Xác nhận dùng chung nền tảng {item.sharedPlatformWith}
                          </button>
                        )}
                        {item.vercelMatchStatus === 'ambiguous' && item.candidateVercel.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {item.candidateVercel.slice(0, 3).map((vc) => (
                              <button
                                key={`vc-${item.projectId}-${vc.id}`}
                                type="button"
                                onClick={() => void handleConfirmVercelProject(item.projectId, vc)}
                                disabled={rowBusyId === item.projectId}
                                title={`ID: ${vc.id}${vc.teamSlug || vc.teamId ? ` · Team: ${vc.teamSlug || vc.teamId}` : ''}${vc.productionUrl ? ` · ${vc.productionUrl}` : ''}${vc.readyState ? ` · ${vc.readyState}` : ''}`}
                                className="px-2 py-1 rounded border border-sky-500 bg-sky-600 text-white text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Chọn Vercel: {vc.name}
                              </button>
                            ))}
                          </div>
                        )}
                        {item.vercelReverseLookupHint && (
                          <button
                            type="button"
                            onClick={() => handleRowReverseLookup(item)}
                            disabled={rowBusyId === item.projectId}
                            className="px-2 py-1 rounded border border-violet-300 dark:border-violet-800 text-[10px] font-medium text-violet-800 dark:text-violet-300 cursor-pointer disabled:opacity-50"
                          >
                            Truy ngược Vercel
                          </button>
                        )}
                        {(item.projectCode.toUpperCase() === 'TIM005' || /404/.test(item.accessError || '')) && (
                          <button
                            type="button"
                            onClick={() => handleRowInvestigate404(item)}
                            disabled={rowBusyId === item.projectId}
                            className="px-2 py-1 rounded border border-rose-300 dark:border-rose-800 text-[10px] font-medium text-rose-700 dark:text-rose-300 cursor-pointer disabled:opacity-50"
                          >
                            Điều tra 404
                          </button>
                        )}
                        {(item.projectCode.toUpperCase() === 'TIM003' || item.currentRepo) && (
                          <button
                            type="button"
                            onClick={() => handleRowFreshCi(item)}
                            disabled={rowBusyId === item.projectId}
                            className="px-2 py-1 rounded border border-emerald-300 dark:border-emerald-800 text-[10px] font-medium text-emerald-800 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
                          >
                            CI mới
                          </button>
                        )}
                        {item.status === 'UNKNOWN' && !item.candidateRepo && item.registryClass !== 'non_software' && (
                          <button
                            type="button"
                            onClick={() => handleRowResolveCandidate(item)}
                            disabled={rowBusyId === item.projectId}
                            className="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 text-[10px] font-medium text-amber-800 dark:text-amber-300 cursor-pointer disabled:opacity-50"
                          >
                            Rà soát ứng viên
                          </button>
                        )}
                        {!item.preservedVerified &&
                          (item.status === 'UNKNOWN' || item.status === 'NEEDS_OWNER_RESOLUTION' || item.status === 'NEEDS_AUTHORIZATION') && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOwnerDecision(item.projectId, 'deferred')}
                                disabled={rowBusyId === item.projectId}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-50"
                              >
                                Tạm hoãn
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOwnerDecision(item.projectId, 'no_source')}
                                disabled={rowBusyId === item.projectId}
                                className="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 text-[10px] font-medium text-amber-800 dark:text-amber-300 cursor-pointer disabled:opacity-50"
                              >
                                Chưa có mã nguồn
                              </button>
                            </>
                          )}
                        {item.status !== 'NOT_REQUIRED' && (item.candidateRepos.length > 0 || item.status === 'UNKNOWN' || item.status === 'NEEDS_OWNER_RESOLUTION') && (
                          <>
                            <select
                              value={repoOverrides[item.projectId] || ''}
                              onChange={(e) =>
                                setRepoOverrides((prev) => ({
                                  ...prev,
                                  [item.projectId]: e.target.value,
                                }))
                              }
                              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] max-w-[210px]"
                            >
                              <option value="">Chọn repo chính thức ({store.repositories.length})...</option>
                              {item.candidateRepos.map((opt) => (
                                <option key={`cand-${opt.repositoryId}-${opt.fullName}`} value={opt.fullName}>
                                  ★ {opt.fullName} ({opt.confidence}%)
                                </option>
                              ))}
                              {store.repositories
                                .filter((r) => !item.candidateRepos.some((c) => c.fullName.toLowerCase() === r.fullName.toLowerCase()))
                                .map((r) => (
                                  <option key={r.id} value={r.fullName}>
                                    {r.fullName}{r.githubRepoId ? ` (#${r.githubRepoId})` : ''}
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => openRepoPicker({ id: item.projectId, code: item.projectCode, name: item.projectName }, item.discoveredCandidate?.githubRepoId ? String(item.discoveredCandidate.githubRepoId) : '')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              <Search className="w-3 h-3" />
                              Tìm repo
                            </button>
                          </>
                        )}
                        <span className={`font-mono text-[11px] font-semibold uppercase ${tone}`}>
                          {item.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {activeProjects.map((p) => {
                const checked = batchIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer ${
                      checked
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setBatchIds((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                        )
                      }
                      className="accent-blue-700"
                    />
                    <span className="truncate">
                      <span className="font-mono font-semibold">{p.code}</span> · {p.name}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {/* V3.5.2 Mapping Change Log & Undo/Rollback */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900 dark:text-white text-xs">
                Nhật ký thay đổi &amp; Hoàn tác liên kết ({changeLogs.length})
              </p>
              <span className="text-[11px] text-slate-500">Hoàn tác chỉ khôi phục liên kết nội bộ — không xóa tài nguyên bên ngoài.</span>
            </div>
            {changeLogs.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Chưa có thay đổi liên kết nào được ghi nhận trong phiên hiện tại. Dry-run không bao giờ ghi thay đổi.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {changeLogs.slice(0, 20).map((entry) => (
                  <div key={entry.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-slate-900 dark:text-white">
                        <span className="font-mono font-semibold">{entry.projectCode}</span> · {entry.action} ·{' '}
                        <span className="text-slate-500">{formatDateTime(entry.at, lang)}</span>
                        {entry.rolledBackAt && (
                          <span className="ml-2 text-amber-700 dark:text-amber-400">(Đã hoàn tác)</span>
                        )}
                      </p>
                      <p className="font-mono text-slate-500 truncate">
                        {entry.before.repository || '(trống)'} → {entry.after.repository || '(trống)'} · VC: {entry.before.vercelProjectName || '(trống)'} → {entry.after.vercelProjectName || '(trống)'}
                      </p>
                      <p className="text-slate-400">{entry.reason}</p>
                    </div>
                    {entry.action !== 'rollback' && !entry.rolledBackAt && (
                      <button
                        type="button"
                        onClick={() => handleRollbackChange(entry.id)}
                        disabled={rollingBackId === entry.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-medium cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Hoàn tác liên kết
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-slate-500">
              {tr(lang, `Đã chọn ${batchIds.length || activeProjects.length} dự án`, `Selected ${batchIds.length || activeProjects.length} projects`)}
              {Object.values(repoOverrides).filter(Boolean).length > 0 &&
                ` · ${Object.values(repoOverrides).filter(Boolean).length} repo đã chọn trực tiếp`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleBatchRun('preview')}
                disabled={runningBatch}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-medium disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Xem trước thay đổi
              </button>
              <button
                type="button"
                onClick={() => handleBatchRun('link_safe')}
                disabled={runningBatch}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-medium disabled:opacity-50 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                Áp dụng liên kết an toàn
              </button>
              <button
                type="button"
                onClick={() => handleBatchRun('verify_and_sync')}
                disabled={runningBatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                {runningBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Xác minh và đồng bộ
              </button>
            </div>
          </div>
          {batchReport.length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
              {batchReport.map((item) => (
                <div key={item.projectId} className="px-3.5 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {item.projectCode || item.projectId}
                    </span>
                    <p className="text-[11px] text-slate-500">{item.message}</p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300 shrink-0">
                    {item.resolutionStatus || item.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* V3.5.4 OWNER RESOLUTION CENTER */}
      {wizardMode === 'owner_center' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                Owner Resolution Center · {ownerWaitingCount} hồ sơ đang chờ xác nhận
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tập trung duy nhất các hồ sơ cần quyết định của Owner. Không yêu cầu xác nhận lại các liên kết đã duyệt hoặc đã xác minh.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                  className="accent-blue-700"
                />
                Dry-run (không ghi)
              </label>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showResolvedQueue}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setShowResolvedQueue(checked);
                    void loadOwnerQueue(checked);
                  }}
                  className="accent-blue-700"
                />
                Hiện cả đã xử lý
              </label>
              <button
                type="button"
                onClick={() => void loadOwnerQueue(showResolvedQueue)}
                disabled={loadingOwnerQueue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium cursor-pointer disabled:opacity-50"
              >
                {loadingOwnerQueue ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Làm mới
              </button>
            </div>
          </div>

          {ownerQueue.length === 0 ? (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/20 px-4 py-6 text-center text-xs text-emerald-800 dark:text-emerald-300">
              Không còn hồ sơ nào đang chờ quyết định của Owner.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
              {ownerQueue.map((item) => (
                <div key={item.projectId} className="p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{item.projectCode}</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{item.projectName}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {REGISTRY_CLASS_LABEL[item.registryClass]}
                      </span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
                        {item.status}
                      </span>
                      {item.ownerDecision !== 'pending' && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300">
                          Quyết định: {item.ownerDecision}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-rose-700 dark:text-rose-400">
                      <strong>Nguyên nhân vướng mắc:</strong> {item.blockerReason}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      <strong>Bằng chứng:</strong> {item.evidence}
                    </p>
                    {item.discoveredCandidate && (
                      <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                        Tìm thấy: {item.discoveredCandidate.repoFullName}
                        {item.discoveredCandidate.githubRepoId ? ` (#${item.discoveredCandidate.githubRepoId})` : ''}
                        {item.discoveredCandidate.vercelProjectName ? ` ← Vercel ${item.discoveredCandidate.vercelProjectName}` : ''}
                        {` [${item.discoveredCandidate.accessStatus}]`}
                      </p>
                    )}
                    <p className="text-[11px] text-blue-800 dark:text-blue-300">
                      <strong>Phương án đề xuất:</strong> {item.proposedAction}
                    </p>
                    {item.inheritedFrom && (
                      <p className="text-[11px] font-mono text-violet-700 dark:text-violet-400">
                        Kế thừa nền tảng kỹ thuật từ {item.inheritedFrom}
                        {item.inheritedRepo ? ` (${item.inheritedRepo})` : ''} — không nhân bản deployment/DB.
                      </p>
                    )}
                    {item.vercelAmbiguousReason && (
                      <p className="text-[11px] text-sky-700 dark:text-sky-400">
                        <strong>Vercel cần chọn chính xác:</strong> {item.vercelAmbiguousReason}
                      </p>
                    )}
                    {item.verificationMatrix && (
                      <p className="text-[11px] font-mono text-slate-500">
                        Nghiệm thu vận hành: {item.verificationMatrix.verifiedDimensionCount}/7 chiều
                        {item.currentRepo ? ` · Repo hiện tại: ${item.currentRepo}` : ''}
                      </p>
                    )}
                    {!item.verificationMatrix && item.currentRepo && (
                      <p className="text-[11px] font-mono text-slate-500">Repo hiện tại: {item.currentRepo}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.allowedActions.includes('confirm_discovered') && item.discoveredCandidate && (
                      <button
                        type="button"
                        onClick={() =>
                          handleConfirmDiscoveredRepo(
                            item.projectId,
                            item.discoveredCandidate?.vercelProjectName || item.vercelReverseLookupHint,
                            item.discoveredCandidate?.repoFullName
                          )
                        }
                        disabled={rowBusyId === item.projectId}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Xác nhận repository tìm được
                      </button>
                    )}
                    {item.vercelReverseLookupHint && !item.discoveredCandidate && (
                      <button
                        type="button"
                        onClick={() =>
                          reverseLookupVercelProject(item.projectId, {
                            vercelProjectNameOrId: item.vercelReverseLookupHint || undefined,
                            apply: false,
                            dryRun,
                          })
                            .then((res) => {
                              onNotify(res.evidence, res.found ? 'info' : 'error');
                              if (!dryRun && res.found) void loadOwnerQueue(showResolvedQueue);
                            })
                            .catch((err) => onNotify(err instanceof Error ? err.message : 'Lỗi truy ngược Vercel', 'error'))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-violet-300 dark:border-violet-800 text-violet-800 dark:text-violet-300 text-[11px] font-medium cursor-pointer"
                      >
                        Truy ngược Vercel
                      </button>
                    )}
                    {item.allowedActions.includes('confirm_shared_platform') && item.sharedPlatformWith && (
                      <button
                        type="button"
                        onClick={() => handleConfirmSharedPlatform(item.projectId, item.sharedPlatformWith!)}
                        disabled={rowBusyId === item.projectId}
                        className="px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Xác nhận dùng chung nền tảng {item.sharedPlatformWith}
                      </button>
                    )}
                    {item.allowedActions.includes('confirm_vercel_project') && (item.candidateVercel || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {(item.candidateVercel || []).slice(0, 4).map((vc) => (
                          <button
                            key={`oc-vc-${item.projectId}-${vc.id}`}
                            type="button"
                            onClick={() => void handleConfirmVercelProject(item.projectId, vc)}
                            disabled={rowBusyId === item.projectId}
                            title={`ID: ${vc.id}${vc.teamSlug || vc.teamId ? ` · Team: ${vc.teamSlug || vc.teamId}` : ''}${vc.productionUrl ? ` · ${vc.productionUrl}` : ''}${vc.readyState ? ` · ${vc.readyState}` : ''}`}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Chọn Vercel: {vc.name} ({vc.domains?.[0] || vc.teamSlug || vc.id.slice(0, 8)})
                          </button>
                        ))}
                      </div>
                    )}
                    {item.allowedActions.includes('assign_repo') && (
                      <button
                        type="button"
                        onClick={() =>
                          openRepoPicker(
                            { id: item.projectId, code: item.projectCode, name: item.projectName },
                            item.discoveredCandidate?.githubRepoId ? String(item.discoveredCandidate.githubRepoId) : ''
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-medium cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Chọn / tìm repo
                      </button>
                    )}
                    {item.allowedActions.includes('defer') && (
                      <button
                        type="button"
                        onClick={() => handleOwnerDecision(item.projectId, 'deferred')}
                        disabled={rowBusyId === item.projectId}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                      >
                        Tạm hoãn
                      </button>
                    )}
                    {item.allowedActions.includes('mark_no_source') && (
                      <button
                        type="button"
                        onClick={() => handleOwnerDecision(item.projectId, 'no_source')}
                        disabled={rowBusyId === item.projectId}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                      >
                        Chưa có mã nguồn
                      </button>
                    )}
                    {item.allowedActions.includes('reopen') && (
                      <button
                        type="button"
                        onClick={() => handleOwnerDecision(item.projectId, 'pending')}
                        disabled={rowBusyId === item.projectId}
                        className="px-2.5 py-1.5 rounded-lg border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                      >
                        Mở lại
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* V3.5.4 Searchable & Paginated GitHub Repository Picker Modal */}
      {pickerProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tìm repository cho {pickerProject.code} · {pickerProject.name}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tìm theo tên, URL hoặc GitHub repository ID (không giới hạn 60 repo). Hỗ trợ tra cứu trực tiếp qua GitHub API khi repo chưa có trong cache.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerProject(null)}
                className="text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setPickerPage(1);
                      void loadPickerRepos(pickerQuery, 1);
                    }
                  }}
                  placeholder="Tìm tên repo, URL hoặc ID..."
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPickerPage(1);
                    void loadPickerRepos(pickerQuery, 1);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-medium cursor-pointer"
                >
                  Tìm
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pickerIdInput}
                  onChange={(e) => setPickerIdInput(e.target.value)}
                  placeholder="Tra cứu trực tiếp GitHub ID (vd: 1514710143)"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleLookupRepoById()}
                  disabled={pickerIdBusy}
                  className="px-3 py-1.5 rounded-lg border border-emerald-400 text-emerald-800 dark:text-emerald-300 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {pickerIdBusy ? 'Đang tìm...' : 'Tra ID live'}
                </button>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
              {pickerLoading ? (
                <div className="p-6 text-center text-xs text-slate-500">Đang tải danh sách repository...</div>
              ) : !pickerResult || pickerResult.items.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Không tìm thấy repository trong cache. Thử nhập GitHub ID và nhấn <strong>Tra ID live</strong>.
                </div>
              ) : (
                pickerResult.items.map((repo) => (
                  <div key={repo.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-slate-900 dark:text-white truncate">
                        {repo.fullName}
                        {repo.githubRepoId ? <span className="ml-2 text-slate-400 font-normal">#{repo.githubRepoId}</span> : null}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">{repo.url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRepoOverrides((prev) => ({ ...prev, [pickerProject.id]: repo.fullName }));
                        if (wizardMode === 'owner_center') {
                          void handleOwnerDecision(pickerProject.id, 'confirmed', {
                            repoFullName: repo.fullName,
                            githubRepoId: repo.githubRepoId ?? null,
                          });
                        } else {
                          onNotify(`Đã chọn ${repo.fullName} cho ${pickerProject.code}.`);
                        }
                        setPickerProject(null);
                      }}
                      className="px-2.5 py-1 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-medium cursor-pointer shrink-0"
                    >
                      {wizardMode === 'owner_center' ? 'Xác nhận repo' : 'Chọn'}
                    </button>
                  </div>
                ))
              )}
            </div>

            {pickerResult && (
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Trang {pickerResult.page}/{pickerResult.totalPages} · {pickerResult.total} kết quả / {pickerResult.totalInventory} repo trong cache
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={pickerPage <= 1 || pickerLoading}
                    onClick={() => {
                      const next = Math.max(1, pickerPage - 1);
                      setPickerPage(next);
                      void loadPickerRepos(pickerQuery, next);
                    }}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={!pickerResult.hasMore || pickerLoading}
                    onClick={() => {
                      const next = pickerPage + 1;
                      setPickerPage(next);
                      void loadPickerRepos(pickerQuery, next);
                    }}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer disabled:opacity-40"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADVANCED 5-STEP WIZARD (Preserved) */}
      {wizardMode === 'advanced' && (
      <>
      {/* Stepper */}
      <div className="flex flex-wrap gap-2">
        {steps.map((label, idx) => {
          const n = idx + 1;
          const active = step === n;
          const done = step > n;
          return (
            <button
              key={label}
              onClick={() => setStep(n)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : done
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-5">
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {tr(lang, 'Chọn dự án cần thiết lập / xác minh', 'Select target project')}
              </span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name} ({p.status})
                  </option>
                ))}
              </select>
            </label>

            {/* Live System vs Project resource snapshot */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {tr(lang, 'Trạng thái Hệ thống vs Dự án', 'System vs Project Status')} · {project?.code}
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  {loadingRes ? tr(lang, 'Đang tải...', 'Loading...') : `${verifiedResourceCount}/4 verified`}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {resourceSummaryRows.map((row) => (
                  <div key={row.key} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{RESOURCE_LABEL[row.key]}</p>
                      <p className="text-[11px] font-mono text-slate-500 break-all">{row.target}</p>
                      {row.error && <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">{row.error}</p>}
                    </div>
                    <div className="text-left sm:text-right shrink-0 space-y-0.5 font-mono text-[11px]">
                      <p className="text-slate-500">
                        {tr(lang, 'Hệ thống', 'System')}: <span className="text-slate-800 dark:text-slate-200">{row.sysState}</span>
                      </p>
                      <p className={RESOURCE_STATUS_STYLE[row.prjStatus] || 'text-slate-500'}>
                        {tr(lang, 'Dự án', 'Project')}: {RESOURCE_STATUS_LABEL(row.prjStatus, lang)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {tr(lang, 'Chọn dịch vụ đưa vào phạm vi kiểm tra', 'Select services in scope')}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {store.services.map((svc) => {
                  const selected = serviceIds.includes(svc.id);
                  return (
                    <button
                      type="button"
                      key={svc.id}
                      onClick={() => toggleService(svc.id)}
                      className={`px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                        selected
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-medium block">{svc.name}</span>
                      <span className="text-[11px] text-slate-500">{svc.category}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr(lang, 'Checklist cấu hình tự động', 'Auto-generated Checklist')} ({completedCount}/{checklist.length})
              </h2>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {checklist.map((item) => (
                  <label
                    key={item.id}
                    className="px-4 py-3 flex items-center gap-3 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedItems[item.id])}
                      onChange={() =>
                        setCheckedItems((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="accent-blue-700"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 text-xs space-y-1.5">
              <p className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                {tr(
                  lang,
                  `Phát hiện ${missingEnvs.length} biến môi trường còn thiếu cho ${project?.name}`,
                  `Detected ${missingEnvs.length} missing env vars for ${project?.name}`
                )}
              </p>
              {missingEnvs.map((env) => (
                <p key={env.id} className="font-mono text-amber-800 dark:text-amber-300">
                  {env.key} ({env.environment}) · {env.secretRef}
                </p>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Kế hoạch xác minh & đồng bộ thực tế', 'Live Verification & Sync Plan')}
            </h2>
            <ul className="space-y-2 list-disc list-inside text-slate-700 dark:text-slate-300">
              <li>{tr(lang, `Dự án mục tiêu: ${project?.code} — ${project?.name}`, `Target project: ${project?.code} — ${project?.name}`)}</li>
              <li>{tr(lang, `Dịch vụ kiểm tra: ${serviceIds.join(', ')}`, `Services in scope: ${serviceIds.join(', ')}`)}</li>
              <li>{tr(lang, 'Chỉ gọi API kiểm tra kết nối & đọc metadata; không tạo mới tài nguyên ngoài và không xóa dữ liệu cũ.', 'Read-only live probes & metadata sync; never creates or deletes external resources.')}</li>
              <li>{tr(lang, 'Trạng thái dự án chỉ được gắn "Đã xác minh live" khi API thật trả về kết quả thành công.', 'Marked Live Verified strictly after real API probes pass.')}</li>
            </ul>
            <label className="flex items-center gap-2 pt-2 font-medium text-slate-900 dark:text-white cursor-pointer">
              <input
                type="checkbox"
                checked={approvedPlan}
                onChange={(e) => setApprovedPlan(e.target.checked)}
                className="accent-blue-700"
              />
              {tr(
                lang,
                'Tôi đồng ý chạy kiểm tra kết nối live (read-only) và lưu báo cáo nghiệm thu theo bằng chứng thực tế.',
                'I confirm running read-only live verification and recording an evidence-based acceptance report.'
              )}
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 text-xs">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Xác minh kết nối thực tế & Đồng bộ dữ liệu', 'Execute Live Verification & Metadata Sync')}
            </h2>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleVerifyLive}
                disabled={verifying || !project}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1E3B] hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
              >
                {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {verifying ? tr(lang, 'Đang xác minh...', 'Verifying...') : tr(lang, 'Xác minh thực tế ngay', 'Verify Live Now')}
              </button>
              <button
                onClick={handleSyncLive}
                disabled={syncing || !project}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                {syncing ? tr(lang, 'Đang đồng bộ...', 'Syncing...') : tr(lang, 'Đồng bộ dữ liệu', 'Sync Metadata')}
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 font-mono space-y-1.5 text-slate-700 dark:text-slate-300">
              <p>Target: {project?.code} ({project?.name})</p>
              <p>Project resources verified: {verifiedResourceCount}/4</p>
              <p>Checklist completed: {completedCount}/{checklist.length}</p>
              <p>Missing env refs: {missingEnvs.length}</p>
              {liveResults &&
                Object.entries(liveResults).map(([k, r]) => (
                  <p key={k} className={r.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                    [{r.ok ? 'VERIFIED' : r.status.toUpperCase()}] {k}: {r.message}
                  </p>
                ))}
              {syncNotes.map((note, idx) => (
                <p key={idx} className="text-blue-700 dark:text-blue-400">[SYNC] {note}</p>
              ))}
            </div>

            <button
              onClick={handleAccept}
              disabled={!approvedPlan || saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4" />
              {saving ? tr(lang, 'Đang lưu...', 'Saving...') : tr(lang, 'Lưu báo cáo nghiệm thu trung thực', 'Save Acceptance Report')}
            </button>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-sm">
              <Check className="w-4 h-4" />
              {tr(lang, 'Lịch sử báo cáo nghiệm thu', 'Acceptance Reports')}
            </div>
            {store.acceptanceReports.length === 0 ? (
              <p className="text-slate-500">{tr(lang, 'Chưa có báo cáo nào.', 'No reports saved yet.')}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {store.acceptanceReports.map((r) => {
                  const modeInfo = REPORT_MODE_LABEL(r.mode, lang);
                  return (
                    <div key={r.id} className="p-3.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-slate-900 dark:text-white">{r.summary}</p>
                        <span className={`font-mono text-[11px] font-semibold shrink-0 ${modeInfo.cls}`}>
                          {modeInfo.text}
                        </span>
                      </div>
                      {r.evidenceSummary && (
                        <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">{r.evidenceSummary}</p>
                      )}
                      <p className="text-slate-500 font-mono tabular-nums">
                        {formatDateTime(r.createdAt, lang)} · {r.createdBy}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Navigation Footer */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {tr(lang, 'Quay lại', 'Back')}
          </button>
          {step < 4 && (
            <button
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
            >
              {tr(lang, 'Tiếp tục', 'Next')}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
};
