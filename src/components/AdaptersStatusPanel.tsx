import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshCw,
  PlugZap,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  Hand,
  CircleSlash,
  XCircle,
  Activity,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Coins,
  Database,
  Lightbulb,
} from 'lucide-react';
import type { Lang } from '../types.ts';
import {
  ApiError,
  CLIENT_PROBE_TIMEOUT_MS,
  fetchAdaptersStatus,
  probeAiProvider,
  type AdapterStatus,
  type ExternalAdapterStatus,
} from '../api.ts';
import { formatDateTime, tr } from '../i18n.ts';

interface AdaptersStatusPanelProps {
  lang: Lang;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

interface ProbeFeedback {
  state: AdapterStatus;
  message: string;
  remediation?: string | null;
  errorCode?: string | null;
  httpStatus?: number | null;
  model?: string | null;
  latencyMs?: number;
  persisted?: boolean;
  persistenceWarning?: string;
}

export function getAdapterBadgeMeta(state: AdapterStatus, lang: Lang) {
  switch (state) {
    case 'CONNECTED':
      return {
        label: tr(lang, 'CONNECTED · Đã xác minh', 'CONNECTED · Verified'),
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
        dot: 'bg-emerald-500',
        Icon: CheckCircle2,
      };
    case 'CONFIGURED':
      return {
        label: tr(lang, 'CONFIGURED · Chưa probe', 'CONFIGURED · Unprobed'),
        cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900',
        dot: 'bg-blue-500',
        Icon: KeyRound,
      };
    case 'MANUAL_HANDOFF':
      return {
        label: tr(lang, 'MANUAL_HANDOFF · Thủ công', 'MANUAL_HANDOFF'),
        cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
        dot: 'bg-amber-500',
        Icon: Hand,
      };
    case 'ERROR':
      return {
        label: tr(lang, 'ERROR · Lỗi xác minh', 'ERROR · Probe failed'),
        cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
        dot: 'bg-rose-500',
        Icon: XCircle,
      };
    case 'DISCONNECTED':
      return {
        label: tr(lang, 'DISCONNECTED · Đã ngắt', 'DISCONNECTED'),
        cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dot: 'bg-slate-400',
        Icon: CircleSlash,
      };
    default:
      return {
        label: tr(lang, 'NOT_CONFIGURED · Thiếu cấu hình', 'NOT_CONFIGURED'),
        cls: 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800',
        dot: 'bg-slate-300 dark:bg-slate-600',
        Icon: AlertTriangle,
      };
  }
}

export const AdaptersStatusPanel: React.FC<AdaptersStatusPanelProps> = ({ lang, onNotify }) => {
  const [adapters, setAdapters] = useState<ExternalAdapterStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [probingId, setProbingId] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<'ALL' | AdapterStatus>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [feedbackById, setFeedbackById] = useState<Record<string, ProbeFeedback>>({});
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    try {
      const res = await fetchAdaptersStatus();
      if (!mountedRef.current) return;
      setAdapters(res.adapters);
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load adapter statuses');
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const map: Record<AdapterStatus, number> = {
      CONNECTED: 0,
      CONFIGURED: 0,
      MANUAL_HANDOFF: 0,
      ERROR: 0,
      NOT_CONFIGURED: 0,
      DISCONNECTED: 0,
    };
    for (const a of adapters) {
      map[a.state] = (map[a.state] || 0) + 1;
    }
    return map;
  }, [adapters]);

  const filtered = useMemo(
    () => (stateFilter === 'ALL' ? adapters : adapters.filter((a) => a.state === stateFilter)),
    [adapters, stateFilter]
  );

  const handleProbe = async (adapter: ExternalAdapterStatus) => {
    if (probingId !== null) return;
    setProbingId(adapter.id);
    try {
      const res = await probeAiProvider(adapter.id, { timeoutMs: CLIENT_PROBE_TIMEOUT_MS });
      if (mountedRef.current) {
        setFeedbackById((prev) => ({
          ...prev,
          [adapter.id]: {
            state: res.state,
            message: res.message,
            remediation: res.remediation,
            errorCode: res.errorCode,
            httpStatus: res.httpStatus,
            model: res.model,
            latencyMs: res.latencyMs,
            persisted: res.persisted,
            persistenceWarning: res.persistenceWarning,
          },
        }));
      }
      await load();
      const persistNote =
        res.persisted === true
          ? tr(lang, ' · Đã lưu DB', ' · Saved to DB')
          : res.persistenceWarning
          ? tr(lang, ' · Chưa lưu được DB', ' · Not persisted')
          : '';
      onNotify(
        `${adapter.name}: ${res.state}${typeof res.latencyMs === 'number' ? ` (${res.latencyMs}ms)` : ''}${persistNote} — ${res.message}`,
        res.state === 'ERROR' ? 'error' : 'info'
      );
    } catch (err) {
      const isApiErr = err instanceof ApiError;
      const errMsg = err instanceof Error ? err.message : tr(lang, 'Kiểm tra kết nối thất bại.', 'Probe failed.');
      const remediation =
        isApiErr && typeof err.data?.remediation === 'string'
          ? err.data.remediation
          : tr(
              lang,
              'Kiểm tra kết nối mạng, biến môi trường máy chủ rồi nhấn Thử lại.',
              'Check network connectivity and server env vars, then retry.'
            );
      if (mountedRef.current) {
        setFeedbackById((prev) => ({
          ...prev,
          [adapter.id]: {
            state: 'ERROR',
            message: errMsg,
            remediation,
            errorCode: isApiErr ? err.code || 'NETWORK_ERROR' : 'NETWORK_ERROR',
            httpStatus: isApiErr ? err.status : null,
            persisted: false,
          },
        }));
      }
      await load();
      onNotify(`${adapter.name}: ${errMsg}`, 'error');
    } finally {
      if (mountedRef.current) {
        setProbingId(null);
      }
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr(
                lang,
                `Trung tâm Kết nối Dịch vụ Thực tế (${adapters.length} tích hợp · 6 trạng thái trung thực)`,
                `Unified Service Connection Center (${adapters.length} integrations · 6-state honesty)`
              )}
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {tr(
              lang,
              'Kết quả probe (tối đa 12s, không retry) được lưu bền vững vào database. API key có mặt chỉ báo CONFIGURED.',
              'Live probe results (12s max, zero retry) are persisted in the database. Key presence alone reports CONFIGURED.'
            )}
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {tr(lang, 'Làm mới', 'Refresh')}
        </button>
      </div>

      {/* Filterable status summary strip */}
      <div className="px-4 py-2 bg-slate-50/70 dark:bg-slate-950/50 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
        {(['ALL', 'CONNECTED', 'CONFIGURED', 'MANUAL_HANDOFF', 'ERROR', 'NOT_CONFIGURED'] as const).map(
          (key) => {
            const active = stateFilter === key;
            const count = key === 'ALL' ? adapters.length : counts[key];
            return (
              <button
                key={key}
                onClick={() => setStateFilter(key)}
                className={`px-2 py-0.5 rounded border transition cursor-pointer ${
                  active
                    ? 'bg-[#0B1E3B] text-white border-[#0B1E3B] dark:bg-blue-600 dark:border-blue-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                {key}: {count}
              </button>
            );
          }
        )}
      </div>

      {error ? (
        <div className="p-4 text-xs text-rose-700 dark:text-rose-300">{error}</div>
      ) : loading && adapters.length === 0 ? (
        <div className="p-4 text-xs text-slate-500">{tr(lang, 'Đang tải trạng thái...', 'Loading statuses...')}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-px bg-slate-100 dark:bg-slate-800">
          {filtered.map((adapter) => {
            const meta = getAdapterBadgeMeta(adapter.state, lang);
            const StatusIcon = meta.Icon;
            const feedback = feedbackById[adapter.id];
            const isExpanded = expandedId === adapter.id;
            const displayError = adapter.lastError || (feedback?.state === 'ERROR' ? feedback.message : null);
            const displayCode = adapter.errorCode || feedback?.errorCode || null;
            const displayStatus = adapter.httpStatus ?? feedback?.httpStatus ?? null;
            const displayRemediation = adapter.remediation || feedback?.remediation || null;
            const displayModel = adapter.model || feedback?.model || null;
            const displayLatency = feedback?.latencyMs ?? adapter.latencyMs ?? null;
            const isProbingThis = probingId === adapter.id;

            return (
              <div
                key={adapter.id}
                className="bg-white dark:bg-slate-900 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {adapter.name}
                    </h3>
                    <StatusIcon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-mono font-medium ${meta.cls}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                      {meta.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      <ShieldCheck className="w-3 h-3" />
                      {adapter.permissionStatus}
                    </span>
                    {displayModel && (
                      <span className="text-[10px] font-mono text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/30 rounded px-1.5 py-0.5">
                        {displayModel}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {adapter.note}
                  </p>

                  {displayError && (
                    <div className="rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-2.5 py-1.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono font-semibold text-rose-700 dark:text-rose-300">
                        {displayCode && <span>{displayCode}</span>}
                        {typeof displayStatus === 'number' && <span>HTTP {displayStatus}</span>}
                      </div>
                      <p className="text-[10px] text-rose-700 dark:text-rose-300 leading-snug">
                        {displayError}
                      </p>
                      {displayRemediation && (
                        <p className="text-[10px] text-slate-700 dark:text-slate-300 flex items-start gap-1 pt-0.5 border-t border-rose-200/60 dark:border-rose-900/50">
                          <Lightbulb className="w-3 h-3 mt-0.5 shrink-0 text-amber-600" />
                          <span>{displayRemediation}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {feedback?.persistenceWarning && (
                    <p className="text-[10px] text-amber-700 dark:text-amber-300 flex items-start gap-1 bg-amber-50/70 dark:bg-amber-950/30 rounded px-2 py-1">
                      <Database className="w-3 h-3 mt-0.5 shrink-0" />
                      <span>
                        {tr(
                          lang,
                          `Chưa lưu bền vững vào DB: ${feedback.persistenceWarning}`,
                          `Not persisted to DB: ${feedback.persistenceWarning}`
                        )}
                      </span>
                    </p>
                  )}

                  {isExpanded && (
                    <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px]">
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {tr(lang, 'Năng lực:', 'Capabilities:')}
                        </span>{' '}
                        <span className="text-slate-600 dark:text-slate-400">
                          {adapter.capabilities.join(' · ')}
                        </span>
                      </div>
                      <div className="flex items-start gap-1 text-slate-600 dark:text-slate-400">
                        <Coins className="w-3 h-3 mt-0.5 shrink-0 text-amber-600" />
                        <span>{adapter.costConstraint}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {tr(lang, 'Cấu hình:', 'Setup:')}
                        </span>{' '}
                        <span className="text-slate-600 dark:text-slate-400">{adapter.setupInstructions}</span>
                      </div>
                      {adapter.availableFlashModels && adapter.availableFlashModels.length > 0 && (
                        <div className="text-[10px] font-mono text-slate-600 dark:text-slate-300">
                          {tr(lang, 'Model Flash khả dụng:', 'Available Flash models:')}{' '}
                          {adapter.availableFlashModels.join(', ')}
                        </div>
                      )}
                      {adapter.envKeys.length > 0 && (
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          ENV: {adapter.envKeys.join(', ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : adapter.id)}
                      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      {tr(lang, 'Chi tiết', 'Details')}
                    </button>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {adapter.lastVerifiedAt
                        ? `${formatDateTime(adapter.lastVerifiedAt, lang)}${typeof displayLatency === 'number' ? ` · ${displayLatency}ms` : ''}`
                        : typeof displayLatency === 'number'
                        ? `${displayLatency}ms`
                        : adapter.keyPresent
                        ? tr(lang, 'Có key', 'Key set')
                        : ''}
                    </span>
                  </div>
                  {adapter.supportsLiveProbe && (
                    <button
                      onClick={() => handleProbe(adapter)}
                      disabled={probingId !== null}
                      className="inline-flex items-center gap-1 rounded-md bg-[#0B1E3B] dark:bg-blue-600 hover:opacity-90 px-2 py-1 text-[10px] font-medium text-white disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <PlugZap
                        className={`w-3 h-3 ${isProbingThis ? 'animate-pulse' : ''}`}
                      />
                      {isProbingThis
                        ? tr(lang, 'Đang probe...', 'Probing...')
                        : adapter.state === 'ERROR'
                        ? tr(lang, 'Thử lại', 'Retry')
                        : tr(lang, 'Probe thật', 'Live Probe')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
