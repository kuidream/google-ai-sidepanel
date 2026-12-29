import { Cloud, ExternalLink, Moon, RefreshCw, Sun } from 'lucide-react';
import { formatRelativeTime } from '../data/products';
import { GoogleAccountState, SyncProgressState } from '../types';

interface SidebarHeaderProps {
  isDark: boolean;
  isExtension: boolean;
  account: GoogleAccountState;
  syncProgress: SyncProgressState;
  onSyncAll: () => void;
  onToggleTheme: () => void;
  onOpenUrl: (url: string) => void;
}

export function SidebarHeader({
  isDark,
  isExtension,
  account,
  syncProgress,
  onSyncAll,
  onToggleTheme,
  onOpenUrl,
}: SidebarHeaderProps) {
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const border = isDark ? 'border-slate-800' : 'border-slate-200/80';
  const pillBg = isDark
    ? 'bg-slate-900/90 border-slate-800 text-slate-200'
    : 'bg-white border-slate-200/80 text-slate-700';

  return (
    <header className={`shrink-0 px-3.5 pt-3 pb-2.5 border-b ${border}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-[#2B82F6] to-[#1D4ED8] flex items-center justify-center text-white font-bold text-xs shadow-sm select-none">
            蹬
          </div>
          <div className="min-w-0">
            <h1 className="text-[14px] font-bold tracking-tight leading-tight truncate">
              站起来蹬
            </h1>
            <p className={`text-[10px] truncate ${muted}`}>
              {syncProgress.lastCompletedAt
                ? `上次同步：${formatRelativeTime(syncProgress.lastCompletedAt)}`
                : 'Google AI 侧边栏'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={syncProgress.running}
            onClick={onSyncAll}
            title="后台一键自动同步所有谷歌产品实时数据"
            className="inline-flex items-center gap-1 rounded-lg bg-[#2B82F6] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] disabled:opacity-60 cursor-pointer transition-colors"
          >
            <RefreshCw size={11} className={syncProgress.running ? 'animate-spin' : ''} />
            一键同步
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? '切换浅色外观' : '切换深色外观'}
            aria-label={isDark ? '切换浅色外观' : '切换深色外观'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer transition-colors ${pillBg}`}
          >
            {isDark ? <Sun size={13} /> : <Moon size={13} />}
          </button>
        </div>
      </div>

      {/* 极简谷歌账号状态行 */}
      <div className={`mt-2.5 flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${pillBg}`}>
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              account.signedIn ? 'bg-emerald-500' : 'bg-amber-400'
            }`}
          />
          <span className="truncate font-medium">
            {account.email
              ? account.email
              : account.signedIn
                ? '已登录谷歌账号'
                : isExtension
                  ? '未登录谷歌账号'
                  : '网页预览模式'}
          </span>
        </div>

        {!account.signedIn && isExtension ? (
          <button
            type="button"
            onClick={() => onOpenUrl('https://accounts.google.com')}
            className="inline-flex shrink-0 items-center gap-0.5 text-[10.5px] font-medium text-[#2B82F6] hover:underline cursor-pointer"
          >
            去登录
            <ExternalLink size={10} />
          </button>
        ) : account.googleOne.status === 'synced' && account.googleOne.summaryText ? (
          <span className={`inline-flex shrink-0 items-center gap-1 text-[10px] ${muted}`}>
            <Cloud size={10} />
            {account.googleOne.summaryText}
          </span>
        ) : null}
      </div>
    </header>
  );
}
