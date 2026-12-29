import { Loader2 } from 'lucide-react';
import { SyncProgressState } from '../types';

interface SyncLoadingModalProps {
  isDark: boolean;
  progress: SyncProgressState;
  onCancel: () => void;
}

export function SyncLoadingModal({
  isDark,
  progress,
  onCancel,
}: SyncLoadingModalProps) {
  if (!progress.running) return null;

  const pct =
    progress.totalSteps > 0
      ? Math.min(100, Math.round((progress.completedSteps / progress.totalSteps) * 100))
      : 15;

  const cardCls = isDark
    ? 'bg-slate-900/95 border-slate-700 text-slate-100'
    : 'bg-white/95 border-slate-200 text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-loading-title"
    >
      <div
        className={`w-full max-w-[300px] rounded-2xl border p-5 text-center shadow-2xl ${cardCls}`}
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#2B82F6]/12 text-[#2B82F6]">
          <Loader2 size={22} className="animate-spin" />
        </div>

        <h2 id="sync-loading-title" className="mt-3 text-[14px] font-semibold">
          正在后台自动同步
        </h2>

        <p className={`mt-1.5 text-[11.5px] leading-relaxed ${muted}`}>
          {progress.currentTarget
            ? `正在读取：${progress.currentTarget}`
            : '正在读取谷歌全家桶实时数据…'}
        </p>

        {/* 进度条 */}
        <div className="mt-4">
          <div
            className={`h-1.5 w-full rounded-full overflow-hidden ${
              isDark ? 'bg-slate-800' : 'bg-slate-100'
            }`}
          >
            <div
              className="h-full rounded-full bg-[#2B82F6] transition-all duration-300"
              style={{ width: `${Math.max(12, pct)}%` }}
            />
          </div>
          <div className={`mt-1.5 flex justify-between font-mono text-[10px] tabular-nums ${muted}`}>
            <span>无需任何手动操作</span>
            <span>
              {progress.completedSteps} / {progress.totalSteps || 6}
            </span>
          </div>
        </div>

        <p className={`mt-3 text-[10px] leading-relaxed ${muted}`}>
          插件会在后台静默打开并自动关闭临时页，完成后立即更新面板。
        </p>

        <button
          type="button"
          onClick={onCancel}
          className={`mt-4 w-full rounded-xl border py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors ${
            isDark
              ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          取消同步
        </button>
      </div>
    </div>
  );
}
