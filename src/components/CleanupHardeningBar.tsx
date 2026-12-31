import React, { useCallback, useEffect, useState } from 'react';
import { Layers, Pause, Play, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import type { DeepScanQueueState, InventoryReconciliationSummary, Lang } from '../types.ts';
import {
  controlDeepScanQueueApi,
  createDeepScanQueueApi,
  fetchCleanupReconciliation,
  fetchDeepScanQueue,
  stepDeepScanQueueApi,
} from '../api.ts';
import { tr } from '../i18n.ts';

interface CleanupHardeningBarProps {
  lang: Lang;
  hasScan: boolean;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export const CleanupHardeningBar: React.FC<CleanupHardeningBarProps> = ({ lang, hasScan, onNotify }) => {
  const [recon, setRecon] = useState<InventoryReconciliationSummary | null>(null);
  const [queue, setQueue] = useState<DeepScanQueueState | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, q] = await Promise.all([fetchCleanupReconciliation(), fetchDeepScanQueue()]);
      setRecon(r.reconciliation);
      setQueue(q.queue);
    } catch {
      // silent non-blocking refresh
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, hasScan]);

  const handleInitQueue = async () => {
    setBusy(true);
    try {
      const res = await createDeepScanQueueApi({ batchSize: 10, rateLimitDelayMs: 300, maxRequestsPerMinute: 30 });
      setQueue(res.queue);
      onNotify(`Đã khởi tạo Deep Scan Queue (${res.queue.batches.length} batch, ${res.queue.totalResources} tài nguyên).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể khởi tạo queue.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStep = async () => {
    setBusy(true);
    try {
      const res = await stepDeepScanQueueApi();
      setQueue(res.queue);
      onNotify(
        res.processedBatch
          ? `Đã xử lý batch #${res.processedBatch.batchIndex + 1} (${res.batchItemsCount} tài nguyên) · Tiến độ ${res.queue.progressPct}%.`
          : `Hàng đợi đang ở trạng thái: ${res.queue.status}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Chạy batch thất bại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleControl = async (action: 'pause' | 'resume' | 'reset') => {
    setBusy(true);
    try {
      const res = await controlDeepScanQueueApi(action);
      setQueue(res.queue);
      onNotify(`Đã ${action === 'pause' ? 'tạm dừng' : action === 'resume' ? 'tiếp tục' : 'đặt lại'} Deep Scan Queue.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Điều khiển queue thất bại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
      {/* Reconciliation summary */}
      {recon && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0B1E3B] dark:text-blue-400" />
              {tr(
                lang,
                `Đối chiếu kho tài nguyên (${recon.referenceReportedInventoryCount} tham chiếu vs ${recon.liveScanCount ?? '—'} quét trực tiếp)`,
                `Inventory Reconciliation (${recon.referenceReportedInventoryCount} ref vs ${recon.liveScanCount ?? '—'} live)`
              )}
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 hover:text-[#0B1E3B] cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Làm mới
            </button>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">{recon.explanationVi}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {recon.keyAudits.map((k) => (
              <div key={k.code} className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2 space-y-0.5 text-[11px]">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{k.code} · {k.name}</span>
                  <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0">
                    {k.protectionStatus}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">{k.noteVi}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Batched rate-limited Deep Scan Queue */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <Layers className="w-3.5 h-3.5 text-[#0B1E3B] dark:text-blue-400" />
            {tr(lang, 'Hàng đợi Deep Scan theo Batch (tự động lưu tiến độ & giới hạn tốc độ)', 'Batched Rate-Limited Deep Scan Queue')}
          </div>
          {queue ? (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Trạng thái: {queue.status} · {queue.processedCount}/{queue.totalResources} ({queue.progressPct}%) · Batch size: {queue.batchSize} · Delay: {queue.rateLimitDelayMs}ms · Max: {queue.maxRequestsPerMinute} req/m
            </div>
          ) : (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {tr(lang, 'Khởi tạo hàng đợi sau khi quét để kiểm tra sâu theo batch — không cần bấm thủ công từng tài nguyên.', 'Initialize queue after scan to deep-scan in batches automatically.')}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!hasScan || busy}
            onClick={() => void handleInitQueue()}
            className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Layers className="w-3 h-3" />
            Khởi tạo Queue
          </button>
          {queue && (
            <>
              <button
                type="button"
                disabled={busy || queue.status === 'paused' || queue.status === 'completed'}
                onClick={() => void handleStep()}
                className="inline-flex items-center gap-1 rounded bg-[#0B1E3B] text-white px-2.5 py-1 text-[11px] font-medium hover:bg-[#142d56] disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3 h-3" />
                Chạy batch tiếp
              </button>
              <button
                type="button"
                disabled={busy || queue.status === 'completed'}
                onClick={() => void handleControl(queue.status === 'paused' ? 'resume' : 'pause')}
                className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {queue.status === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                {queue.status === 'paused' ? 'Tiếp tục' : 'Tạm dừng'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleControl('reset')}
                className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </>
          )}
        </div>
      </div>
      {queue && (
        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-[#0B1E3B] dark:bg-blue-500 transition-all duration-300"
            style={{ width: `${queue.progressPct}%` }}
          />
        </div>
      )}
    </div>
  );
};
