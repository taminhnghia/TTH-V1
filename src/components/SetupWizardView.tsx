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
} from 'lucide-react';
import type { HubStore, Lang } from '../types.ts';
import { formatDateTime, tr } from '../i18n.ts';
import {
  apiRequest,
  fetchProjectResources,
  syncProjectResources,
  verifyProjectResources,
  type ProjectResourcesResponse,
} from '../api.ts';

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

  const project = activeProjects.find((p) => p.id === projectId) || activeProjects[0];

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

  const steps = [
    tr(lang, '1. Dự án & Liên kết', '1. Project & Links'),
    tr(lang, '2. Checklist & Env', '2. Checklist & Env'),
    tr(lang, '3. Kiểm tra kế hoạch', '3. Review Plan'),
    tr(lang, '4. Xác minh & Đồng bộ', '4. Live Verify & Sync'),
    tr(lang, '5. Nghiệm thu', '5. Acceptance'),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
          {tr(lang, 'Production Setup Wizard', 'Production Setup Wizard')}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {tr(
            lang,
            'Đối chiếu trạng thái Hệ thống với tài nguyên thực tế của từng dự án, chạy xác minh kết nối live, đồng bộ metadata và lưu báo cáo nghiệm thu trung thực.',
            'Reconcile system vs project resource links, execute live verification probes, sync metadata, and record honest acceptance reports.'
          )}
        </p>
      </div>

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
    </div>
  );
};
