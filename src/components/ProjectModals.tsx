import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Wand2,
  Bot,
  AlertTriangle,
  Pencil,
  Link2,
  ShieldCheck,
  RefreshCw,
  Unlink,
  CheckCircle2,
  Loader2,
  Save,
  Sparkles,
  Rocket,
  FileCode2,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  AutomationJob,
  CustomField,
  GoLiveReadinessReport,
  HubStore,
  Lang,
  LifecycleStatus,
  ModuleId,
  PriorityLevel,
  Project,
  ProjectConfigDiffReport,
  ProjectResourceLinkState,
  ReadinessStage,
  RepositoryDiscoveryReport,
  RoleId,
} from '../types.ts';
import {
  LIFECYCLE_LABELS,
  LIFECYCLE_ORDER,
  PRIORITY_LABELS,
  READINESS_LABELS,
  formatCurrency,
  formatDateTime,
  tr,
} from '../i18n.ts';
import {
  apiRequest,
  discoverProjectFromRepo,
  fetchProjectConfigDiff,
  fetchProjectGoLiveReadiness,
  fetchProjectResources,
  investigateProjectVercel404,
  resumeAutomationJob,
  reverseLookupVercelProject,
  runOneClickSetup,
  saveProjectResources,
  syncProjectResources,
  unlinkProjectResource,
  updateProjectSharedPlatform,
  verifyProjectResources,
  type ProjectSystemAdapterSummary,
} from '../api.ts';

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  store: HubStore;
  lang: Lang;
  initialTemplateId?: string;
  onSaved: (project: Project) => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  open,
  onClose,
  store,
  lang,
  initialTemplateId,
  onSaved,
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [templateId, setTemplateId] = useState(initialTemplateId || 'tpl-saas');
  const [industry, setIndustry] = useState('Technology');
  const [businessModel, setBusinessModel] = useState('SaaS');
  const [status, setStatus] = useState<LifecycleStatus>('PLANNING');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [budgetUsd, setBudgetUsd] = useState(2000);
  const [provisionEnv, setProvisionEnv] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTemplateId(initialTemplateId || 'tpl-saas');
      setName('');
      setCode('');
      setDescription('');
    }
  }, [open, initialTemplateId]);

  if (!open) return null;

  const selectedTemplate = store.templates.find((t) => t.id === templateId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const created = await apiRequest<Project>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          code: code.trim() || undefined,
          description: description.trim() || selectedTemplate?.description || '',
          templateId,
          category: selectedTemplate?.name || 'Custom Project',
          industry,
          businessModel,
          status,
          priority,
          budgetUsd: Number(budgetUsd) || 0,
          services: selectedTemplate?.recommendedServices || ['github', 'vercel'],
          techStack: selectedTemplate?.recommendedStack || ['TypeScript'],
          provisionEnv,
        }),
      });
      await onSaved(created);
      onClose();
      onNotify(
        tr(lang, `Đã khởi tạo dự án ${created.name}.`, `Created project ${created.name}.`)
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Create failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Khởi tạo dự án mới (Provisioning Engine)', 'Create New Project')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                lang,
                'Không tự tạo repo/database thật khi chưa cấp quyền OAuth & phê duyệt.',
                'Does not create live external repos or databases without OAuth grants and approval.'
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr(lang, 'Tên dự án *', 'Project Name *')}
              </span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. TIM Analytics"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr(lang, 'Mã dự án', 'Project Code')}
              </span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="TIM-ANL"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {tr(lang, 'Mẫu kiến trúc (Template Engine)', 'Project Template')}
            </span>
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              {store.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {lang === 'vi' ? t.name : t.nameEn} — {t.category}
                </option>
              ))}
            </select>
          </label>

          {selectedTemplate && (
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1">
              <p className="text-slate-700 dark:text-slate-200">
                {lang === 'vi' ? selectedTemplate.description : selectedTemplate.descriptionEn}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                {tr(lang, 'Dịch vụ đề xuất:', 'Recommended services:')}{' '}
                {selectedTemplate.recommendedServices.join(' · ')}
              </p>
            </div>
          )}

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {tr(lang, 'Mô tả ngắn', 'Description')}
            </span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr(lang, 'Trạng thái đầu', 'Initial Status')}
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LifecycleStatus)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs"
              >
                {LIFECYCLE_ORDER.map((s) => (
                  <option key={s} value={s}>{LIFECYCLE_LABELS[s][lang]}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr(lang, 'Ưu tiên', 'Priority')}
              </span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs"
              >
                {(['critical', 'high', 'medium', 'low'] as PriorityLevel[]).map((p) => (
                  <option key={p} value={p}>{PRIORITY_LABELS[p][lang]}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr(lang, 'Ngành', 'Industry')}
              </span>
              <input
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr(lang, 'Ngân sách (USD)', 'Budget (USD)')}
              </span>
              <input
                type="number"
                min={0}
                value={budgetUsd}
                onChange={(e) => setBudgetUsd(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-mono tabular-nums"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={provisionEnv}
              onChange={(e) => setProvisionEnv(e.target.checked)}
              className="accent-blue-700"
            />
            {tr(
              lang,
              'Tự động sinh danh mục biến môi trường (chỉ metadata tham chiếu, không tạo secret thật)',
              'Auto-create environment variable metadata references from template'
            )}
          </label>

          <label className="hidden">
            <input value={businessModel} onChange={(e) => setBusinessModel(e.target.value)} />
          </label>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {tr(lang, 'Hủy', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? tr(lang, 'Đang tạo...', 'Creating...') : tr(lang, 'Tạo dự án', 'Create Project')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface Project360DrawerProps {
  project: Project | null;
  onClose: () => void;
  store: HubStore;
  lang: Lang;
  role: RoleId;
  onRefresh: () => Promise<void>;
  onNavigate: (module: ModuleId, projectId?: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

function linkStateLabel(state: ProjectResourceLinkState | undefined): { label: string; tone: string } {
  switch (state) {
    case 'verified':
      return { label: 'Đã xác minh', tone: 'text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30' };
    case 'linked_unverified':
      return { label: 'Đã liên kết · chờ xác minh', tone: 'text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30' };
    case 'error':
      return { label: 'Lỗi xác minh', tone: 'text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30' };
    case 'ambiguous':
      return { label: 'Nhiều kết quả khớp', tone: 'text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30' };
    default:
      return { label: 'Chưa liên kết', tone: 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60' };
  }
}

export const Project360Drawer: React.FC<Project360DrawerProps> = ({
  project,
  onClose,
  store,
  lang,
  role,
  onRefresh,
  onNavigate,
  onNotify,
}) => {
  const [customKey, setCustomKey] = useState('');
  const [customVal, setCustomVal] = useState('');
  const [progressDraft, setProgressDraft] = useState(0);
  const [activePanel, setActivePanel] = useState<'overview' | 'edit' | 'resources' | 'config_diff' | 'golive'>('overview');

  // V3.4.0 / V3.4.1 One-Click Setup, Config Diff, GoLive, Repo Discovery state
  const [oneClickBusy, setOneClickBusy] = useState(false);
  const [lastSetupJob, setLastSetupJob] = useState<AutomationJob | null>(null);
  const [configDiff, setConfigDiff] = useState<ProjectConfigDiffReport | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [goliveReport, setGoliveReport] = useState<GoLiveReadinessReport | null>(null);
  const [loadingGolive, setLoadingGolive] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryReport, setDiscoveryReport] = useState<RepositoryDiscoveryReport | null>(null);

  // Edit Project form state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editVersion, setEditVersion] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editStatus, setEditStatus] = useState<LifecycleStatus>('PLANNING');
  const [editProgress, setEditProgress] = useState(0);
  const [editPriority, setEditPriority] = useState<PriorityLevel>('medium');
  const [editBudget, setEditBudget] = useState(0);
  const [editServices, setEditServices] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Resource Mapping form state
  const [sysStatus, setSysStatus] = useState<ProjectSystemAdapterSummary | null>(null);
  const [ghRepo, setGhRepo] = useState('');
  const [ghBranch, setGhBranch] = useState('main');
  const [ghManual, setGhManual] = useState(false);
  const [vcProject, setVcProject] = useState('');
  const [vcUrl, setVcUrl] = useState('');
  const [vcDomain, setVcDomain] = useState('');
  const [sbRef, setSbRef] = useState('');
  const [gmModel, setGmModel] = useState('');
  const [gmEnabled, setGmEnabled] = useState(true);
  const [savingRes, setSavingRes] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!project) return;
    setProgressDraft(project.progress);
    setEditName(project.name);
    setEditDesc(project.description);
    setEditVersion(project.version);
    setEditCategory(project.category);
    setEditStatus(project.status);
    setEditProgress(project.progress);
    setEditPriority(project.priority);
    setEditBudget(project.budgetUsd);
    setEditServices(project.services || []);
    setVerifyMsg(null);
    setLastSetupJob(null);
    setConfigDiff(null);
    setGoliveReport(null);

    const r = project.resources;
    setGhRepo(r?.github.repoFullName || project.repository || '');
    setGhBranch(r?.github.branch || 'main');
    setVcProject(r?.vercel.projectName || '');
    setVcUrl(r?.vercel.productionUrl || project.deploymentUrl || '');
    setVcDomain(r?.vercel.domain || project.domain || '');
    setSbRef(r?.supabase.projectRef || '');
    setGmModel(r?.gemini.model || '');
    setGmEnabled(r ? r.gemini.status !== 'unlinked' : project.services.includes('gemini'));

    fetchProjectResources(project.id)
      .then((res) => {
        setSysStatus(res.systemStatus);
        setGhRepo(res.resources.github.repoFullName || '');
        setGhBranch(res.resources.github.branch || 'main');
        setVcProject(res.resources.vercel.projectName || '');
        setVcUrl(res.resources.vercel.productionUrl || '');
        setVcDomain(res.resources.vercel.domain || '');
        setSbRef(res.resources.supabase.projectRef || '');
        setGmModel(res.resources.gemini.model || '');
        setGmEnabled(res.resources.gemini.status !== 'unlinked');
      })
      .catch(() => {});
  }, [project?.id, project?.updatedAt]);

  if (!project) return null;

  const canMutate = Boolean(store.roles.find((r) => r.id === role)?.canMutateProjects);
  const projectEnvs = store.envVars.filter((e) => e.projectId === project.id);
  const relations = store.relationships.filter(
    (r) => r.sourceId === project.id || r.targetId === project.id
  );
  const resCfg = project.resources;

  const patchProject = async (patch: Partial<Project> & { statusNote?: string }) => {
    try {
      await apiRequest(`/api/projects/${project.id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/api/projects/${project.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim(),
          version: editVersion.trim() || project.version,
          category: editCategory.trim() || project.category,
          status: editStatus,
          progress: Math.min(100, Math.max(0, Number(editProgress) || 0)),
          priority: editPriority,
          budgetUsd: Math.max(0, Number(editBudget) || 0),
          services: editServices,
          statusNote: 'Chỉnh sửa thông tin từ Project 360',
        }),
      });
      await onRefresh();
      setActivePanel('overview');
      onNotify(tr(lang, `Đã lưu cập nhật cho ${project.code}.`, `Saved changes for ${project.code}.`));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lưu thất bại', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveResources = async () => {
    setSavingRes(true);
    try {
      const saved = await saveProjectResources(project.id, {
        github: { repoFullName: ghRepo.trim(), branch: ghBranch.trim() || 'main' },
        vercel: { projectName: vcProject.trim(), productionUrl: vcUrl.trim(), domain: vcDomain.trim() },
        supabase: { projectRef: sbRef.trim() },
        gemini: { model: gmModel.trim(), enabled: gmEnabled },
      });
      setSysStatus(saved.systemStatus);
      await onRefresh();
      onNotify(tr(lang, 'Đã lưu liên kết tài nguyên (chờ xác minh live).', 'Saved resource links (pending live verify).'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lưu tài nguyên thất bại', 'error');
    } finally {
      setSavingRes(false);
    }
  };

  const handleVerifyResources = async (
    targets?: Array<'github' | 'vercel' | 'supabase' | 'gemini'>,
    options?: { forceFreshCi?: boolean }
  ) => {
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const res = await verifyProjectResources(project.id, targets, options);
      setSysStatus(res.systemStatus);
      const summary = Object.entries(res.results)
        .map(([k, v]) => `${k.toUpperCase()}: ${v.ok ? 'OK' : v.status} — ${v.message}`)
        .join(' | ');
      const diagExtra = res.vercel404Investigation
        ? ` | [404: ${res.vercel404Investigation.causeCode}] ${res.vercel404Investigation.remediation}`
        : '';
      setVerifyMsg((summary || 'Không có tài nguyên nào để xác minh.') + diagExtra);
      await onRefresh();
      onNotify(
        (summary || 'Đã hoàn tất kiểm tra.') + diagExtra,
        Object.values(res.results).every((r) => r.ok) ? 'info' : 'error'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Xác minh thất bại';
      setVerifyMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleInvestigate404 = async () => {
    setVerifying(true);
    try {
      const res = await investigateProjectVercel404(project.id);
      const msg = `[${res.causeCode}] ${res.diagnosis} ${res.remediation}`;
      setVerifyMsg(msg);
      onNotify(msg, res.matchedElsewhere ? 'info' : 'error');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Điều tra Vercel 404 thất bại', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleReverseLookupVercel = async () => {
    setVerifying(true);
    try {
      const hint = project.code.toUpperCase() === 'TIM014' ? 'pure-global-360' : undefined;
      const res = await reverseLookupVercelProject(project.id, { vercelProjectNameOrId: hint, apply: false });
      setVerifyMsg(res.evidence);
      onNotify(res.evidence, res.found ? 'info' : 'error');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Truy ngược Vercel thất bại', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmSharedPlatform = async (partnerCode: string) => {
    setVerifying(true);
    try {
      await updateProjectSharedPlatform(project.id, { sharedPlatformWith: partnerCode, confirmed: true });
      await onRefresh();
      onNotify(`Đã xác nhận dùng chung nền tảng với ${partnerCode}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cập nhật nền tảng dùng chung thất bại', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleSyncResources = async () => {
    setSyncing(true);
    try {
      const res = await syncProjectResources(project.id);
      setSysStatus(res.systemStatus);
      await onRefresh();
      onNotify(res.notes.join(' ') || 'Đã đồng bộ dữ liệu dự án.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Đồng bộ thất bại', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleOneClickSetup = async (retryJobId?: string) => {
    setOneClickBusy(true);
    try {
      const res = await runOneClickSetup({
        projectId: project.id,
        services: ['github', 'vercel', 'supabase', 'gemini'],
        retryJobId,
      });
      setLastSetupJob(res.job);
      setVerifyMsg(res.job.summary);
      await onRefresh();
      onNotify(
        res.job.summary,
        res.job.status === 'failed' ? 'error' : 'info'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thiết lập tự động thất bại';
      setVerifyMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setOneClickBusy(false);
    }
  };

  const handleResumeJob = async (jobId: string) => {
    setOneClickBusy(true);
    try {
      const res = await resumeAutomationJob(jobId);
      setLastSetupJob(res.job);
      setVerifyMsg(res.job.summary);
      await onRefresh();
      onNotify(`Đã tiếp tục tại chỗ (giữ nguyên ${res.skippedCompleted.length} bước hoàn tất).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tiếp tục tác vụ thất bại', 'error');
    } finally {
      setOneClickBusy(false);
    }
  };

  const handleDiscoverFromRepo = async (apply = false) => {
    setDiscovering(true);
    try {
      const res = await discoverProjectFromRepo(project.id, { apply, syncProfileVersion: true });
      setDiscoveryReport(res.report);
      setVerifyMsg(
        `Đã quét ${res.report.repoFullName}@${res.report.branch} (${res.report.evidenceLevel}) · DB: ${res.report.databaseProviders[0]?.provider || 'unknown'} · AI: ${res.report.aiProviders[0]?.mode || 'unknown'}`
      );
      if (apply) {
        if (res.resources) {
          setGhRepo(res.resources.github.repoFullName || '');
          setGhBranch(res.resources.github.branch || 'main');
          setVcProject(res.resources.vercel.projectName || '');
          setVcUrl(res.resources.vercel.productionUrl || '');
          setVcDomain(res.resources.vercel.domain || '');
          setSbRef(res.resources.supabase.projectRef || '');
        }
        if (res.project?.version) setEditVersion(res.project.version);
        await Promise.all([
          onRefresh(),
          fetchProjectResources(project.id).then((d) => setSysStatus(d.systemStatus)).catch(() => {}),
        ]);
        onNotify(`Đã áp dụng phát hiện & đồng bộ hồ sơ cho ${project.code}${res.project?.version ? ` (v${res.project.version})` : ''}.`);
      } else {
        onNotify(`Đã phân tích mã nguồn ${res.report.repoFullName} (chỉ xem trước).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tự phát hiện từ GitHub thất bại';
      setVerifyMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setDiscovering(false);
    }
  };

  const handleToggleConfigDiff = async () => {
    if (activePanel === 'config_diff') {
      setActivePanel('overview');
      return;
    }
    setActivePanel('config_diff');
    setLoadingDiff(true);
    try {
      const data = await fetchProjectConfigDiff(project.id);
      setConfigDiff(data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không tải được Config Diff', 'error');
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleToggleGoLive = async () => {
    if (activePanel === 'golive') {
      setActivePanel('overview');
      return;
    }
    setActivePanel('golive');
    setLoadingGolive(true);
    try {
      const data = await fetchProjectGoLiveReadiness(project.id);
      setGoliveReport(data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không tải được báo cáo GoLive', 'error');
    } finally {
      setLoadingGolive(false);
    }
  };

  const handleUnlink = async (kind: 'github' | 'vercel' | 'supabase' | 'gemini') => {
    try {
      await unlinkProjectResource(project.id, kind);
      if (kind === 'github') { setGhRepo(''); setGhBranch('main'); }
      if (kind === 'vercel') { setVcProject(''); setVcUrl(''); setVcDomain(''); }
      if (kind === 'supabase') { setSbRef(''); }
      if (kind === 'gemini') { setGmModel(''); setGmEnabled(false); }
      await onRefresh();
      onNotify(`Đã hủy liên kết nội bộ ${kind.toUpperCase()} (tài nguyên bên ngoài giữ nguyên).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Hủy liên kết thất bại', 'error');
    }
  };

  const handleReadinessChange = (itemId: string, stage: ReadinessStage) => {
    const updated = project.readiness.map((item) =>
      item.id === itemId
        ? { ...item, stage, updatedAt: new Date().toISOString() }
        : item
    );
    patchProject({ readiness: updated });
  };

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customKey.trim() || !customVal.trim()) return;
    const next: CustomField[] = [
      ...project.customFields,
      { key: customKey.trim().toLowerCase().replace(/\s+/g, '_'), label: customKey.trim(), value: customVal.trim() },
    ];
    setCustomKey('');
    setCustomVal('');
    patchProject({ customFields: next });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{project.code}</span>
              <span>· {project.category}</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                Phiên bản hồ sơ: v{project.version}
              </span>
              {resCfg?.github.sourceVersion && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                  Phiên bản mã nguồn: v{resCfg.github.sourceVersion}
                </span>
              )}
              {resCfg?.vercel.deploymentVersion && (
                <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                  Phiên bản đang triển khai: {resCfg.vercel.deploymentVersion}
                </span>
              )}
            </div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mt-1 truncate">
              {project.name}
            </h2>
            {(resCfg?.versionStatus?.mismatch ||
              (resCfg?.github.sourceVersion &&
                resCfg.github.sourceVersion.replace(/^v/i, '') !== project.version.replace(/^v/i, ''))) && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {resCfg?.versionStatus?.note ||
                  `Lệch phiên bản: Hồ sơ (v${project.version}) ≠ Mã nguồn (v${resCfg?.github.sourceVersion}).`}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {resCfg?.github.verifiedStack && resCfg.github.verifiedStack.length > 0 && (
                <span className="truncate">Stack xác minh: {resCfg.github.verifiedStack.join(' · ')}</span>
              )}
              {resCfg?.github.ciStatus && resCfg.github.ciStatus !== 'unknown' && (
                <span className="font-mono">CI: {resCfg.github.ciStatus}</span>
              )}
              {resCfg?.runtimeHealth?.status && resCfg.runtimeHealth.status !== 'unknown' && (
                <span className="font-mono">
                  Health: {resCfg.runtimeHealth.status}
                  {resCfg.runtimeHealth.httpStatus ? ` (${resCfg.runtimeHealth.httpStatus})` : ''}
                </span>
              )}
              {resCfg?.suggestedLifecycle && resCfg.suggestedLifecycle !== project.status && (
                <span className="text-indigo-700 dark:text-indigo-300">
                  Gợi ý vòng đời: <strong>{LIFECYCLE_LABELS[resCfg.suggestedLifecycle]?.[lang] || resCfg.suggestedLifecycle}</strong>
                </span>
              )}
              {resCfg?.registryClass && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Phân loại: {resCfg.registryClass === 'active'
                    ? 'Đang hoạt động'
                    : resCfg.registryClass === 'consolidated'
                    ? 'Hợp nhất (Pro bảo toàn)'
                    : resCfg.registryClass === 'historical'
                    ? 'Lịch sử'
                    : resCfg.registryClass === 'no_source'
                    ? 'Chưa có mã nguồn'
                    : 'Phi phần mềm'}
                </span>
              )}
              {resCfg?.platformPreference === 'unified' && (
                <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium">
                  Ưu tiên nền tảng Unified
                </span>
              )}
              {resCfg?.platformPreference === 'pro_preserved' && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                  Hồ sơ Pro được bảo toàn
                </span>
              )}
              {resCfg?.payments?.provider === 'payos' && (
                <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-medium">
                  PayOS phát hiện trong mã nguồn (chỉ đọc · chưa bật thanh toán thật)
                </span>
              )}
            </div>
            {resCfg?.verificationMatrix && (
              <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono">
                  <span className="font-sans font-semibold text-slate-700 dark:text-slate-200 mr-1">
                    Xác minh tách biệt ({resCfg.verificationMatrix.verifiedDimensionCount}/7):
                  </span>
                  {([
                    ['Repo', resCfg.verificationMatrix.repository],
                    ['Deploy', resCfg.verificationMatrix.deployment],
                    ['Runtime', resCfg.verificationMatrix.runtime],
                    ['DB', resCfg.verificationMatrix.database],
                    ['Auth', resCfg.verificationMatrix.authentication],
                    ['CI', resCfg.verificationMatrix.ci],
                    ['Thương mại', resCfg.verificationMatrix.commercialReadiness],
                  ] as const).map(([label, dim]) => {
                    const cls =
                      dim.status === 'VERIFIED'
                        ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                        : dim.status === 'FAILED'
                        ? 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40'
                        : dim.status === 'PARTIAL' || dim.status === 'DETECTED' || dim.status === 'CONFIGURED' || dim.status === 'PENDING'
                        ? 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                        : dim.status === 'NOT_APPLICABLE' || dim.status === 'NOT_REQUIRED'
                        ? 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/50 italic'
                        : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70';
                    const tooltip = [
                      dim.note,
                      dim.source ? `Nguồn: ${dim.source}` : '',
                      dim.evidence ? `Bằng chứng: ${dim.evidence}` : '',
                      dim.unverifiedReason ? `Chưa xác minh: ${dim.unverifiedReason}` : '',
                      dim.nextAction ? `Hành động tiếp: ${dim.nextAction}` : '',
                      dim.checkedAt ? `Kiểm tra: ${dim.checkedAt}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <span key={label} title={tooltip} className={`px-1.5 py-0.5 rounded ${cls}`}>
                        {label}: {dim.status}
                      </span>
                    );
                  })}
                </div>
                {([
                  resCfg.verificationMatrix.repository,
                  resCfg.verificationMatrix.deployment,
                  resCfg.verificationMatrix.runtime,
                  resCfg.verificationMatrix.database,
                  resCfg.verificationMatrix.authentication,
                  resCfg.verificationMatrix.ci,
                  resCfg.verificationMatrix.commercialReadiness,
                ].some((d) => d.unverifiedReason || d.nextAction)) && (
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                    {([
                      ['Runtime', resCfg.verificationMatrix.runtime],
                      ['DB', resCfg.verificationMatrix.database],
                      ['CI', resCfg.verificationMatrix.ci],
                      ['Deploy', resCfg.verificationMatrix.deployment],
                    ] as const)
                      .filter(([, d]) => d.unverifiedReason && d.status !== 'NOT_APPLICABLE' && d.status !== 'NOT_REQUIRED')
                      .slice(0, 2)
                      .map(([label, d]) => `${label}: ${d.unverifiedReason}${d.nextAction ? ` → ${d.nextAction}` : ''}`)
                      .join(' | ')}
                  </p>
                )}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="project360-oneclick-btn"
            onClick={() => handleOneClickSetup()}
            disabled={!canMutate || oneClickBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50 cursor-pointer"
          >
            {oneClickBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {oneClickBusy ? tr(lang, 'Đang thiết lập...', 'Setting up...') : tr(lang, 'TỰ ĐỘNG THIẾT LẬP', 'AUTO SETUP')}
          </button>
          <button
            type="button"
            data-testid="project360-edit-btn"
            onClick={() => setActivePanel(activePanel === 'edit' ? 'overview' : 'edit')}
            disabled={!canMutate}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer disabled:opacity-50 ${
              activePanel === 'edit'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            {tr(lang, 'Chỉnh sửa', 'Edit')}
          </button>
          <button
            type="button"
            data-testid="project360-resources-btn"
            onClick={() => setActivePanel(activePanel === 'resources' ? 'overview' : 'resources')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              activePanel === 'resources'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            {tr(lang, 'Liên kết tài nguyên', 'Link Resources')}
          </button>
          <button
            type="button"
            data-testid="project360-verify-btn"
            onClick={() => handleVerifyResources()}
            disabled={!canMutate || verifying}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 disabled:opacity-50 cursor-pointer"
          >
            {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            {tr(lang, 'Xác minh kết nối', 'Verify')}
          </button>
          <button
            type="button"
            data-testid="project360-sync-btn"
            onClick={handleSyncResources}
            disabled={!canMutate || syncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {tr(lang, 'Đồng bộ', 'Sync')}
          </button>
          <button
            type="button"
            data-testid="project360-discover-btn"
            onClick={() => handleDiscoverFromRepo(false)}
            disabled={!canMutate || discovering}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs font-medium text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100/70 disabled:opacity-50 cursor-pointer"
          >
            {discovering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            {tr(lang, 'Tự phát hiện từ GitHub', 'Discover from GitHub')}
          </button>
          <button
            type="button"
            onClick={() => handleVerifyResources(['github'], { forceFreshCi: true })}
            disabled={!canMutate || verifying}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
          >
            {tr(lang, 'Kiểm tra CI mới', 'Fresh CI')}
          </button>
          <button
            type="button"
            onClick={handleReverseLookupVercel}
            disabled={!canMutate || verifying}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 text-xs font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-50 disabled:opacity-50 cursor-pointer"
          >
            {tr(lang, 'Truy ngược repo từ Vercel', 'Reverse Lookup Vercel')}
          </button>
          <button
            type="button"
            onClick={handleInvestigate404}
            disabled={!canMutate || verifying}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
          >
            {tr(lang, 'Điều tra Vercel 404', 'Investigate 404')}
          </button>
          {(project.code.toUpperCase() === 'TIM002' || project.code.toUpperCase() === 'TIM004') && (
            <button
              type="button"
              onClick={() => handleConfirmSharedPlatform(project.code.toUpperCase() === 'TIM002' ? 'TIM004' : 'TIM002')}
              disabled={!canMutate || verifying}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-medium text-amber-800 dark:text-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {tr(
                lang,
                `Xác nhận dùng chung ${project.code.toUpperCase() === 'TIM002' ? 'TIM004' : 'TIM002'}`,
                `Confirm Shared Platform`
              )}
            </button>
          )}
          <button
            type="button"
            data-testid="project360-diff-btn"
            onClick={handleToggleConfigDiff}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              activePanel === 'config_diff'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            {tr(lang, 'Config Diff', 'Config Diff')}
          </button>
          <button
            type="button"
            data-testid="project360-golive-btn"
            onClick={handleToggleGoLive}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              activePanel === 'golive'
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
            }`}
          >
            <Rocket className="w-3.5 h-3.5" />
            {tr(lang, 'GoLive / $0', 'GoLive / $0')}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {verifyMsg && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 break-words">
              {verifyMsg}
            </div>
          )}

          {/* TH77 Repository-First Discovery Preview */}
          {discoveryReport && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Kết quả tự phát hiện từ GitHub · <span className="font-mono">{discoveryReport.repoFullName}@{discoveryReport.branch}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Bằng chứng: <span className="font-mono uppercase">{discoveryReport.evidenceLevel}</span> · sourceVersion: <span className="font-mono">{discoveryReport.sourceVersion || 'chưa rõ'}</span> · profileVersion: <span className="font-mono">{discoveryReport.profileVersion}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => handleDiscoverFromRepo(true)}
                      disabled={discovering}
                      className="px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-medium cursor-pointer disabled:opacity-50"
                    >
                      Áp dụng phát hiện
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDiscoveryReport(null)}
                    className="text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                  <p className="text-[11px] text-slate-500">Cơ sở dữ liệu phát hiện</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white">
                    {discoveryReport.databaseProviders.map((d) => `${d.provider} (${d.status})`).join(', ') || 'unknown'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                  <p className="text-[11px] text-slate-500">AI Provider cấp dự án</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white">
                    {discoveryReport.aiProviders.map((a) => `${a.provider} / ${a.mode}`).join(', ') || 'not_required'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                  <p className="text-[11px] text-slate-500">Khớp Vercel Inventory</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {discoveryReport.vercelMatch.status.toUpperCase()} {discoveryReport.vercelMatch.project ? `→ ${discoveryReport.vercelMatch.project.name}` : ''}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                  <p className="text-[11px] text-slate-500">Stack phát hiện</p>
                  <p className="text-slate-900 dark:text-white truncate">
                    {discoveryReport.detectedStack.join(' · ') || 'Chưa phát hiện'}
                  </p>
                </div>
              </div>
              {discoveryReport.envKeyNames.length > 0 && (
                <p className="text-[11px] text-slate-500 font-mono">
                  Env keys (.env.example): {discoveryReport.envKeyNames.join(', ')}
                </p>
              )}
            </div>
          )}

          {/* One-Click Setup Live Step Progress */}
          {lastSetupJob && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Kết quả tự động thiết lập · <span className="font-mono uppercase">{lastSetupJob.status}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Job: {lastSetupJob.id} · Tiến độ {lastSetupJob.progressPct}%
                  </p>
                </div>
                {(lastSetupJob.steps.some((s) => s.status === 'failed' || s.status === 'checkpoint')) && canMutate && (
                  <button
                    type="button"
                    onClick={() => handleResumeJob(lastSetupJob.id)}
                    disabled={oneClickBusy}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Tiếp tục (Resume)
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {lastSetupJob.steps.map((s) => (
                  <div key={s.service} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold uppercase text-slate-900 dark:text-white">{s.service}</span>
                      <p className="text-[11px] text-slate-500 truncate">{s.message}</p>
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

          {/* PANEL: CONFIG DIFF / .env.example */}
          {activePanel === 'config_diff' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Config Diff &amp; mẫu .env.example (không chứa secret)
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePanel('overview')}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              {loadingDiff ? (
                <p className="text-slate-500 inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang phân tích cấu hình...
                </p>
              ) : configDiff ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        Biến còn thiếu ({configDiff.missingKeys.length})
                      </p>
                      <p className="font-mono text-[11px] text-amber-700 dark:text-amber-400 mt-1 break-all">
                        {configDiff.missingKeys.length > 0 ? configDiff.missingKeys.join(', ') : 'Không có'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                      <p className="font-semibold text-slate-700 dark:text-slate-200">Kế hoạch Rollback</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                        {configDiff.rollbackPlan}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-700 dark:text-slate-200">Mẫu .env.example</p>
                    <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 font-mono text-[11px] overflow-x-auto text-slate-700 dark:text-slate-300">
                      {configDiff.envExample}
                    </pre>
                  </div>
                </>
              ) : (
                <p className="text-slate-500">Không có dữ liệu Config Diff.</p>
              )}
            </div>
          )}

          {/* PANEL: GOLIVE & ZERO COST */}
          {activePanel === 'golive' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Sẵn sàng GoLive &amp; Kiểm soát chi phí $0
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePanel('overview')}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              {loadingGolive ? (
                <p className="text-slate-500 inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang đánh giá...
                </p>
              ) : goliveReport ? (
                <>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                    <span className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-white">
                      {goliveReport.state}
                    </span>
                    <span
                      className={`px-2 py-1 rounded border font-semibold ${
                        goliveReport.zeroCostStatus === 'ZERO_COST_SAFE'
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                          : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {goliveReport.zeroCostStatus === 'ZERO_COST_SAFE' ? 'Chi phí $0 an toàn' : 'Cần duyệt chi phí'} (${goliveReport.estimatedMonthlyCostUsd}/tháng)
                    </span>
                    <span className="text-slate-500">
                      Đạt {goliveReport.passCount}/{goliveReport.totalCount}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200/70 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    {goliveReport.checks.map((c) => (
                      <div key={c.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 dark:text-slate-200">{c.label}</p>
                          <p className="text-[11px] text-slate-500 truncate">{c.evidence}</p>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-semibold uppercase shrink-0 ${
                            c.status === 'pass'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : c.status === 'fail'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-slate-500">Không có báo cáo GoLive.</p>
              )}
            </div>
          )}

          {/* PANEL: EDIT PROJECT */}
          {activePanel === 'edit' && (
            <form
              onSubmit={handleSaveEdit}
              className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Chỉnh sửa thông tin dự án ({project.code})
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePanel('overview')}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Đóng biểu mẫu
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="sm:col-span-2 block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Tên dự án *</span>
                  <input
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="sm:col-span-2 block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Mô tả</span>
                  <textarea
                    rows={3}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Phiên bản</span>
                  <input
                    value={editVersion}
                    onChange={(e) => setEditVersion(e.target.value)}
                    placeholder="3.8.2.1"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Danh mục</span>
                  <input
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Trạng thái vòng đời</span>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as LifecycleStatus)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {LIFECYCLE_ORDER.map((s) => (
                      <option key={s} value={s}>{LIFECYCLE_LABELS[s][lang]}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Mức độ ưu tiên</span>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as PriorityLevel)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {(['critical', 'high', 'medium', 'low'] as PriorityLevel[]).map((pr) => (
                      <option key={pr} value={pr}>{PRIORITY_LABELS[pr][lang]}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Tiến độ (0–100%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editProgress}
                    onChange={(e) => setEditProgress(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Ngân sách (USD)</span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editBudget}
                    onChange={(e) => setEditBudget(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-xs"
                  />
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300 block">
                  Dịch vụ liên kết ({editServices.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {store.services.map((svc) => {
                    const checked = editServices.includes(svc.id);
                    return (
                      <label
                        key={svc.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer ${
                          checked
                            ? 'border-blue-600 bg-blue-100/70 dark:bg-blue-900/40 text-blue-900 dark:text-blue-200'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEditServices((prev) =>
                              prev.includes(svc.id) ? prev.filter((x) => x !== svc.id) : [...prev, svc.id]
                            )
                          }
                          className="accent-blue-700"
                        />
                        <span>{svc.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-blue-200/70 dark:border-blue-900">
                <button
                  type="button"
                  onClick={() => setActivePanel('overview')}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          )}

          {/* PANEL: RESOURCE MAPPING ENGINE */}
          {activePanel === 'resources' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Liên kết tài nguyên hiện hữu ({project.code})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Không tạo tài nguyên mới. Hủy liên kết không xóa repository, deployment hay database bên ngoài.
                  </p>
                </div>
              </div>

              {/* GitHub */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">GitHub Repository</span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      Hệ thống: {sysStatus?.github.state || '—'}
                    </span>
                    <span className={`px-2 py-0.5 rounded border ${linkStateLabel(resCfg?.github.status).tone}`}>
                      Dự án: {linkStateLabel(resCfg?.github.status).label}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {!ghManual && store.repositories.length > 0 ? (
                    <select
                      value={ghRepo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGhRepo(val);
                        const match = store.repositories.find((r) => r.fullName === val);
                        if (match?.defaultBranch) setGhBranch(match.defaultBranch);
                      }}
                      className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs"
                    >
                      <option value="">-- Chọn repository đã đồng bộ --</option>
                      {ghRepo && !store.repositories.some((r) => r.fullName === ghRepo) && (
                        <option value={ghRepo}>{ghRepo} (hiện tại)</option>
                      )}
                      {store.repositories.map((r) => (
                        <option key={r.id} value={r.fullName}>{r.fullName} ({r.defaultBranch})</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={ghRepo}
                      onChange={(e) => setGhRepo(e.target.value)}
                      placeholder="owner/repo (ví dụ: taminhnghia/TTH-V1)"
                      className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono text-xs"
                    />
                  )}
                  <input
                    value={ghBranch}
                    onChange={(e) => setGhBranch(e.target.value)}
                    placeholder="main"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <button
                    type="button"
                    onClick={() => setGhManual((v) => !v)}
                    className="underline cursor-pointer"
                  >
                    {ghManual ? 'Chọn từ danh sách đồng bộ' : 'Nhập repository thủ công'}
                  </button>
                  <div className="flex items-center gap-2">
                    {resCfg?.github.latestCommitSha && (
                      <span className="font-mono">SHA: {resCfg.github.latestCommitSha.slice(0, 7)}</span>
                    )}
                    {canMutate && ghRepo && (
                      <button
                        type="button"
                        onClick={() => handleUnlink('github')}
                        className="inline-flex items-center gap-1 text-rose-600 hover:underline cursor-pointer"
                      >
                        <Unlink className="w-3 h-3" /> Hủy liên kết
                      </button>
                    )}
                  </div>
                </div>
                {resCfg?.github.lastError && <p className="text-[11px] text-rose-600">{resCfg.github.lastError}</p>}
              </div>

              {/* Vercel */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">Vercel Deployment</span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      Hệ thống: {sysStatus?.vercel.state || '—'}
                    </span>
                    <span className={`px-2 py-0.5 rounded border ${linkStateLabel(resCfg?.vercel.status).tone}`}>
                      Dự án: {linkStateLabel(resCfg?.vercel.status).label}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={vcProject}
                    onChange={(e) => setVcProject(e.target.value)}
                    placeholder="Tên project (tth-v1)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono text-xs"
                  />
                  <input
                    value={vcUrl}
                    onChange={(e) => setVcUrl(e.target.value)}
                    placeholder="https://tth-v1.vercel.app/"
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono text-xs"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <input
                    value={vcDomain}
                    onChange={(e) => setVcDomain(e.target.value)}
                    placeholder="Domain (tùy chọn)"
                    className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 font-mono text-[11px] w-56"
                  />
                  {canMutate && (vcProject || vcUrl) && (
                    <button
                      type="button"
                      onClick={() => handleUnlink('vercel')}
                      className="inline-flex items-center gap-1 text-rose-600 hover:underline cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" /> Hủy liên kết
                    </button>
                  )}
                </div>
                {resCfg?.vercel.lastError && <p className="text-[11px] text-rose-600">{resCfg.vercel.lastError}</p>}
              </div>

              {/* Supabase */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">Supabase Database</span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      Hệ thống: {sysStatus?.supabase.connected ? 'CONNECTED' : (sysStatus?.supabase.state || '—')}
                    </span>
                    <span className={`px-2 py-0.5 rounded border ${linkStateLabel(resCfg?.supabase.status).tone}`}>
                      Dự án: {linkStateLabel(resCfg?.supabase.status).label}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={sbRef}
                    onChange={(e) => setSbRef(e.target.value)}
                    placeholder="Project Ref (ví dụ: wgtlknioxjpnbbtehaoq)"
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono text-xs"
                  />
                  {canMutate && sbRef && (
                    <button
                      type="button"
                      onClick={() => handleUnlink('supabase')}
                      className="inline-flex items-center gap-1 text-rose-600 hover:underline text-[11px] cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" /> Hủy liên kết
                    </button>
                  )}
                </div>
                {resCfg?.supabase.lastError && <p className="text-[11px] text-rose-600">{resCfg.supabase.lastError}</p>}
              </div>

              {/* Gemini */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">AI Provider (Gemini)</span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      Hệ thống: {sysStatus?.gemini.state || '—'}
                    </span>
                    <span className={`px-2 py-0.5 rounded border ${linkStateLabel(resCfg?.gemini.status).tone}`}>
                      Dự án: {linkStateLabel(resCfg?.gemini.status).label}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gmEnabled}
                      onChange={(e) => setGmEnabled(e.target.checked)}
                      className="accent-blue-700"
                    />
                    <span>Liên kết Gemini phía server</span>
                  </label>
                  <input
                    value={gmModel}
                    onChange={(e) => setGmModel(e.target.value)}
                    placeholder="Tự chọn Flash khả dụng (để trống)"
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-mono text-xs"
                  />
                  {canMutate && gmEnabled && (
                    <button
                      type="button"
                      onClick={() => handleUnlink('gemini')}
                      className="inline-flex items-center gap-1 text-rose-600 hover:underline text-[11px] cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" /> Hủy liên kết
                    </button>
                  )}
                </div>
                {resCfg?.gemini.lastError && <p className="text-[11px] text-rose-600">{resCfg.gemini.lastError}</p>}
              </div>

              {canMutate && (
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSaveResources}
                    disabled={savingRes}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingRes ? 'Đang lưu...' : 'Lưu liên kết'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVerifyResources()}
                    disabled={verifying}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {verifying ? 'Đang xác minh...' : 'Xác minh live ngay'}
                  </button>
                </div>
              )}
            </div>
          )}

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'vi' ? project.description : project.descriptionEn}
          </p>

          {/* Quick Jump Buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                onClose();
                onNavigate('wizard', project.id);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-xs font-medium text-white dark:text-slate-900 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {tr(lang, 'Chạy Setup Wizard', 'Run Setup Wizard')}
            </button>
            <button
              onClick={() => {
                onClose();
                onNavigate('ai_ops', project.id);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              {tr(lang, 'Phân tích AI Operations', 'Run AI Analysis')}
            </button>
          </div>

          {/* Unified Linked Resource Summary Card (always visible) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500">GitHub</span>
              <p className="font-mono text-slate-900 dark:text-white truncate">
                {resCfg?.github.repoFullName ? `${resCfg.github.repoFullName}@${resCfg.github.branch}` : 'Chưa liên kết'}
              </p>
              <p className={`text-[11px] mt-0.5 ${linkStateLabel(resCfg?.github.status).tone.split(' ').slice(0, 2).join(' ')}`}>
                {linkStateLabel(resCfg?.github.status).label}
                {resCfg?.github.githubRepoId ? ` · ID: ${resCfg.github.githubRepoId}` : ''}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">Vercel</span>
              <p className="font-mono text-slate-900 dark:text-white truncate">
                {resCfg?.vercel.productionUrl || resCfg?.vercel.projectName || 'Chưa liên kết'}
              </p>
              <p className={`text-[11px] mt-0.5 ${linkStateLabel(resCfg?.vercel.status).tone.split(' ').slice(0, 2).join(' ')}`}>
                {linkStateLabel(resCfg?.vercel.status).label}
                {resCfg?.vercel.vercelProjectId ? ` · ID: ${resCfg.vercel.vercelProjectId}` : ''}
                {resCfg?.vercel.teamSlug || resCfg?.vercel.teamId ? ` · Team: ${resCfg.vercel.teamSlug || resCfg.vercel.teamId}` : ''}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">Supabase</span>
              <p className="font-mono text-slate-900 dark:text-white truncate">
                {resCfg?.supabase.projectRef || 'Chưa liên kết'}
              </p>
              <p className={`text-[11px] mt-0.5 ${linkStateLabel(resCfg?.supabase.status).tone.split(' ').slice(0, 2).join(' ')}`}>
                {linkStateLabel(resCfg?.supabase.status).label}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">AI Provider (Gemini)</span>
              <p className="font-mono text-slate-900 dark:text-white truncate">
                {resCfg?.gemini.status === 'unlinked' ? 'Chưa liên kết' : (resCfg?.gemini.model || sysStatus?.gemini.activeModelLabel || 'Auto Flash')}
              </p>
              <p className={`text-[11px] mt-0.5 ${linkStateLabel(resCfg?.gemini.status).tone.split(' ').slice(0, 2).join(' ')}`}>
                {linkStateLabel(resCfg?.gemini.status).label}
              </p>
            </div>
          </div>

          {/* Core Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <span className="text-slate-500">{tr(lang, 'Ngành', 'Industry')}</span>
              <p className="font-medium text-slate-900 dark:text-white mt-0.5">{project.industry}</p>
            </div>
            <div>
              <span className="text-slate-500">{tr(lang, 'Mô hình', 'Model')}</span>
              <p className="font-medium text-slate-900 dark:text-white mt-0.5">{project.businessModel}</p>
            </div>
            <div>
              <span className="text-slate-500">{tr(lang, 'Ngân sách', 'Budget')}</span>
              <p className="font-mono font-medium tabular-nums text-slate-900 dark:text-white mt-0.5">
                {formatCurrency(project.budgetUsd)}
              </p>
            </div>
            <div>
              <span className="text-slate-500">{tr(lang, 'Chi phí thực tế', 'Operating Cost')}</span>
              <p className="font-mono font-medium tabular-nums text-slate-900 dark:text-white mt-0.5">
                {formatCurrency(project.operatingCostUsd)}
              </p>
            </div>
          </div>

          {/* Lifecycle & Progress Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr(lang, 'Trạng thái vòng đời', 'Lifecycle Status')}
              </span>
              <select
                disabled={!canMutate}
                value={project.status}
                onChange={(e) =>
                  patchProject({ status: e.target.value as LifecycleStatus })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
              >
                {LIFECYCLE_ORDER.map((s) => (
                  <option key={s} value={s}>{LIFECYCLE_LABELS[s][lang]}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {tr(lang, 'Tiến độ hoàn thiện', 'Completion Progress')}
                </span>
                <span className="font-mono tabular-nums">{progressDraft}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                disabled={!canMutate}
                value={progressDraft}
                onChange={(e) => setProgressDraft(Number(e.target.value))}
                onMouseUp={() => patchProject({ progress: progressDraft })}
                onTouchEnd={() => patchProject({ progress: progressDraft })}
                className="w-full accent-blue-700"
              />
            </label>
          </div>

          {/* TH83 Single Source of Truth: 3-tier Services & Tech Stack */}
          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                {tr(lang, 'Công nghệ & Dịch vụ liên kết (3 tầng SSOT)', 'Tech Stack & Linked Services (3-Tier SSOT)')}
              </h3>
              <span className="text-[11px] text-slate-500">
                {tr(lang, 'Hệ thống ≠ Dự án ≠ Vận hành live', 'System ≠ Project ≠ Live')}
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              {project.techStack.join(' · ')}
            </p>
            {/* Flexible Database & Project AI Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">Cơ sở dữ liệu dự án</p>
                <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                  {project.resources?.database?.provider || (project.resources?.supabase.projectRef ? 'supabase_postgres' : 'unknown')} · {project.resources?.database?.status || 'UNKNOWN'}
                </p>
                {project.resources?.database?.note && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{project.resources.database.note}</p>
                )}
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">AI Provider cấp dự án</p>
                <p className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
                  {project.resources?.aiMode || project.resources?.gemini.mode || 'not_required'}
                  {project.resources?.gemini.provider && project.resources.gemini.provider !== 'none' ? ` · ${project.resources.gemini.provider}` : ''}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {project.resources?.aiMode === 'not_required'
                    ? 'Không bắt buộc AI — không kế thừa Gemini hệ thống.'
                    : project.resources?.gemini.runtimeVerified
                    ? 'Đã xác minh runtime.'
                    : 'Tách biệt với Gemini Hub hệ thống.'}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Dịch vụ</th>
                    <th className="px-3 py-1.5 font-medium">Hệ thống (Hub)</th>
                    <th className="px-3 py-1.5 font-medium">Dự án (Resource)</th>
                    <th className="px-3 py-1.5 font-medium">Vận hành live</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(() => {
                    const res = project.resources;
                    const psIds = store.projectServices.filter((ps) => ps.projectId === project.id).map((ps) => ps.serviceId);
                    const allIds = Array.from(new Set([...project.services, ...psIds]));
                    return allIds.map((sid) => {
                      const svc = store.services.find((s) => s.id === sid);
                      const ps = store.projectServices.find((x) => x.projectId === project.id && x.serviceId === sid);
                      const sysLabel =
                        svc?.status === 'configured'
                          ? 'Đã cấu hình'
                          : svc?.status === 'manual_only'
                          ? 'Thủ công'
                          : 'Chưa cấu hình';
                      let projLabel = ps?.status || 'chưa gắn';
                      let liveLabel = 'Chưa xác minh';
                      let liveTone = 'text-slate-500';
                      if (sid === 'github' && res) {
                        projLabel = res.github.repoFullName || 'unlinked';
                        liveLabel = res.github.status === 'verified' ? 'Đã xác minh' : res.github.status === 'error' ? 'Lỗi' : 'Chưa xác minh';
                        liveTone = res.github.status === 'verified' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : res.github.status === 'error' ? 'text-rose-700 dark:text-rose-400' : 'text-slate-500';
                      } else if (sid === 'vercel' && res) {
                        projLabel = res.vercel.projectName || 'unlinked';
                        liveLabel = res.vercel.status === 'verified' ? 'Đã xác minh' : res.vercel.status === 'error' ? 'Lỗi' : 'Chưa xác minh';
                        liveTone = res.vercel.status === 'verified' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : res.vercel.status === 'error' ? 'text-rose-700 dark:text-rose-400' : 'text-slate-500';
                      } else if (sid === 'supabase' && res) {
                        projLabel = res.supabase.projectRef || 'not_linked';
                        liveLabel = res.supabase.status === 'verified' ? 'Đã xác minh' : res.supabase.status === 'error' ? 'Lỗi' : 'Chưa xác minh';
                        liveTone = res.supabase.status === 'verified' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : res.supabase.status === 'error' ? 'text-rose-700 dark:text-rose-400' : 'text-slate-500';
                      } else if (sid === 'firebase' && res?.database) {
                        projLabel = res.database.gcpProjectId || res.database.provider;
                        liveLabel = res.database.status;
                        liveTone = res.database.status === 'VERIFIED' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : res.database.status === 'DETECTED' ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-slate-500';
                      } else if (sid === 'gemini' && res) {
                        projLabel = res.aiMode === 'not_required' ? 'not_required' : res.gemini.model || res.gemini.mode || 'unlinked';
                        liveLabel = res.aiMode === 'not_required' ? 'Không bắt buộc' : res.gemini.status === 'verified' ? 'Đã xác minh' : res.gemini.status === 'error' ? 'Lỗi' : 'Chưa xác minh';
                        liveTone = res.gemini.status === 'verified' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-500';
                      } else if (ps?.status === 'verified') {
                        liveLabel = 'Đã xác minh';
                        liveTone = 'text-emerald-700 dark:text-emerald-400 font-semibold';
                      }
                      return (
                        <tr key={sid}>
                          <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">{svc?.name || sid}</td>
                          <td className="px-3 py-2 text-slate-500">{sysLabel}</td>
                          <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300 truncate max-w-[180px]">{projLabel}</td>
                          <td className={`px-3 py-2 ${liveTone}`}>{liveLabel}</td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>

          {/* Environment Variables Metadata */}
          <div className="space-y-2 text-xs">
            <h3 className="font-semibold text-slate-900 dark:text-white">
              {tr(lang, `Biến môi trường (${projectEnvs.length})`, `Environment Variables (${projectEnvs.length})`)}
            </h3>
            {projectEnvs.length === 0 ? (
              <p className="text-slate-500">
                {tr(lang, 'Chưa đăng ký metadata biến môi trường nào.', 'No environment variable metadata registered.')}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {projectEnvs.map((e) => (
                  <div key={e.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-800 dark:text-slate-200">{e.key}</span>
                    <span className="text-slate-500">{e.environment} · {e.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5-Stage Production Readiness Checklist */}
          <div className="space-y-2 text-xs">
            <h3 className="font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Checklist sẵn sàng vận hành (5 mức)', 'Production Readiness Checklist')}
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
              {project.readiness.map((item) => (
                <div key={item.id} className="px-3 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-800 dark:text-slate-200">
                    {lang === 'vi' ? item.label : item.labelEn}
                  </span>
                  <select
                    disabled={!canMutate}
                    value={item.stage}
                    onChange={(e) => handleReadinessChange(item.id, e.target.value as ReadinessStage)}
                    className={`rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-medium ${READINESS_LABELS[item.stage].tone}`}
                  >
                    {(Object.keys(READINESS_LABELS) as ReadinessStage[]).map((stage) => (
                      <option key={stage} value={stage}>
                        {READINESS_LABELS[stage][lang]}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Custom Fields */}
          <div className="space-y-2 text-xs">
            <h3 className="font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Trường dữ liệu tùy chỉnh', 'Custom Fields')}
            </h3>
            {project.customFields.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {project.customFields.map((f, idx) => (
                  <div key={f.key + idx} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{f.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600 dark:text-slate-400">{f.value}</span>
                      {canMutate && (
                        <button
                          onClick={() =>
                            patchProject({
                              customFields: project.customFields.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {canMutate && (
              <form onSubmit={handleAddCustomField} className="flex gap-2">
                <input
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value)}
                  placeholder={tr(lang, 'Tên trường', 'Field name')}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                />
                <input
                  value={customVal}
                  onChange={(e) => setCustomVal(e.target.value)}
                  placeholder={tr(lang, 'Giá trị', 'Value')}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {tr(lang, 'Thêm', 'Add')}
                </button>
              </form>
            )}
          </div>

          {/* Relationships */}
          {relations.length > 0 && (
            <div className="space-y-2 text-xs">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                {tr(lang, 'Liên kết hệ sinh thái', 'Ecosystem Relationships')}
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {relations.map((r) => {
                  const otherId = r.sourceId === project.id ? r.targetId : r.sourceId;
                  const other = store.projects.find((p) => p.id === otherId);
                  return (
                    <div key={r.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {other?.name || otherId}
                      </span>
                      <span className="text-slate-500">
                        {r.type} · {r.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lifecycle History */}
          <div className="space-y-2 text-xs">
            <h3 className="font-semibold text-slate-900 dark:text-white">
              {tr(lang, 'Lịch sử chuyển trạng thái', 'Lifecycle History')}
            </h3>
            <div className="space-y-2">
              {[...project.lifecycleHistory].reverse().map((h, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-2"
                >
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {h.from ? `${h.from} → ` : ''}
                    {h.to}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    {h.note} · {h.by} · <span className="font-mono">{formatDateTime(h.at, lang)}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
