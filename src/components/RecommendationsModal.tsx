import { useEffect } from 'react';
import { ExternalLink, RefreshCw, Settings2, X } from 'lucide-react';
import { ProductQuota, TaskRecommendation, UserProfile } from '../types';
import { ProductIcon } from './ProductIcon';

interface RecommendationsModalProps {
  isDark: boolean;
  profile: UserProfile;
  products: ProductQuota[];
  recommendations: TaskRecommendation[];
  updatedAt: string | null;
  loading: boolean;
  error: string | null;
  onGenerate: () => void;
  onEditProfile: () => void;
  onRecordVisit: (productId: string) => void;
  onClose: () => void;
}

function formatUpdated(iso: string | null): string {
  if (!iso) return '尚未生成';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '尚未生成';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `更新于 ${hh}:${mm}`;
}

export function RecommendationsModal({
  isDark,
  profile,
  products,
  recommendations,
  updatedAt,
  loading,
  error,
  onGenerate,
  onEditProfile,
  onRecordVisit,
  onClose,
}: RecommendationsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const productMap = new Map(products.map((p) => [p.id, p]));

  const surface = isDark
    ? 'bg-slate-900/95 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/80 text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/24 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[360px] max-h-[85vh] overflow-y-auto thin-scroll rounded-2xl border p-5 shadow-[0_18px_48px_rgba(15,23,42,0.16)] ${surface}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 id="rec-modal-title" className="text-[14px] font-semibold">
              现在最适合去做的事
            </h2>
            <p className={`mt-0.5 text-[10.5px] truncate ${muted}`}>
              {profile.personaSummary || profile.goals.join(' / ') || '尚未填写设定档'} · {formatUpdated(updatedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <X size={15} />
          </button>
        </div>

        {/* Error feedback (never silently masked) */}
        {error && (
          <div className={`mt-4 rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
            isDark
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              : 'border-amber-200 bg-amber-50/70 text-amber-800'
          }`}>
            {error}
          </div>
        )}

        {/* Loading / Empty / Task list */}
        <div className="mt-4">
          {loading ? (
            <div className={`py-8 text-center text-[11.5px] ${muted}`}>
              正在结合 10 款工具状态生成任务建议…
            </div>
          ) : recommendations.length === 0 ? (
            <div className={`py-6 text-center text-[11.5px] leading-relaxed ${muted}`}>
              {profile.completed
                ? '点击下方「重新生成」，根据你的设定档与工具状态获取具体任务。'
                : '请先完成个人设定档引导，再生成专属任务。'}
            </div>
          ) : (
            <ul className={`divide-y ${divider}`}>
              {recommendations.map((task, idx) => {
                const prod = productMap.get(task.toolId);
                return (
                  <li key={`${task.toolId}-${idx}`} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex items-start gap-2.5">
                      {prod && (
                        <div className="mt-0.5 shrink-0">
                          <ProductIcon id={prod.id} name={prod.name} size={20} circle />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[12px] font-semibold leading-snug">
                            {task.title}
                          </span>
                          <span className={`shrink-0 font-mono text-[10px] tabular-nums ${muted}`}>
                            {task.estimatedMinutes}m
                          </span>
                        </div>
                        <p className={`mt-0.5 text-[11px] leading-relaxed ${muted}`}>
                          {task.reason}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className={`text-[10.5px] truncate ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            → {task.actionText}
                          </span>
                          {prod && (
                            <a
                              href={prod.consoleUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => onRecordVisit(prod.id)}
                              className="inline-flex shrink-0 items-center gap-0.5 text-[10.5px] font-medium text-[#2B82F6] hover:underline"
                            >
                              去打开
                              <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Minimal footer actions */}
        <div className={`mt-4 pt-3.5 border-t flex items-center justify-between ${divider}`}>
          <button
            type="button"
            onClick={onEditProfile}
            className={`inline-flex items-center gap-1 text-[11px] cursor-pointer hover:text-[#2B82F6] ${muted}`}
          >
            <Settings2 size={12} />
            修改设定档
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={profile.completed ? onGenerate : onEditProfile}
            className="inline-flex items-center gap-1 rounded-lg bg-[#2B82F6] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
            {profile.completed ? '刷新任务' : '填写设定档'}
          </button>
        </div>
      </div>
    </div>
  );
}
