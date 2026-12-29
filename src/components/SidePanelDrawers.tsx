import React, { useEffect, useState } from 'react';
import { ExternalLink, Minus, Plus, RotateCcw, X } from 'lucide-react';
import {
  formatMinutes,
  formatNumber,
  getDailyResetCountdown,
  getQuotaPercent,
  getQuotaStatus,
} from '../data/products';
import { ExtensionSettings, ProductQuota, ProductUsageStat } from '../types';
import { ProductGuides } from './ProductGuides';
import { ProductIcon } from './ProductIcon';

interface ProductModalProps {
  isDark: boolean;
  product: ProductQuota;
  settings: ExtensionSettings;
  usageStat?: ProductUsageStat;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onRecordVisit: (productId: string) => void;
  onClose: () => void;
  onStepUsage: (id: string, delta: number) => void;
  onResetProduct: (id: string) => void;
  onSaveProduct: (updated: ProductQuota) => void;
}

export function ProductDetailModal({
  isDark,
  product,
  settings,
  usageStat,
  onUpdateSettings,
  onRecordVisit,
  onClose,
  onStepUsage,
  onResetProduct,
  onSaveProduct,
}: ProductModalProps) {
  const [editing, setEditing] = useState(false);
  const [used, setUsed] = useState(String(product.used));
  const [limit, setLimit] = useState(String(product.limit));
  const [warn, setWarn] = useState(String(product.warningThreshold));
  const [crit, setCrit] = useState(String(product.criticalThreshold));
  const [countdown, setCountdown] = useState<string>(() => getDailyResetCountdown());

  useEffect(() => {
    setEditing(false);
    setUsed(String(product.used));
    setLimit(String(product.limit));
    setWarn(String(product.warningThreshold));
    setCrit(String(product.criticalThreshold));
  }, [product]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (product.balanceMode !== 'local_counter') return;
    setCountdown(getDailyResetCountdown());
    const timer = window.setInterval(() => {
      setCountdown(getDailyResetCountdown());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [product.balanceMode]);

  const pct = getQuotaPercent(product);
  const status = getQuotaStatus(product);
  const showProgressBar =
    product.balanceMode === 'local_counter' ||
    (product.balanceMode === 'official' && product.hasRealBalance);

  const surface = isDark
    ? 'bg-slate-900/95 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/80 text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const inputCls = isDark
    ? 'bg-slate-800/70 border-slate-700 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-800';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nextLimit = Math.max(0.1, Number(limit) || product.limit);
    const nextUsed = Math.max(0, Number(used) || 0);
    const nextWarn = Math.max(1, Math.min(98, Number(warn) || 80));
    const nextCrit = Math.max(nextWarn + 1, Math.min(100, Number(crit) || 95));
    onSaveProduct({
      ...product,
      used: nextUsed,
      limit: nextLimit,
      warningThreshold: nextWarn,
      criticalThreshold: nextCrit,
      hasRealBalance: product.balanceMode === 'official' ? true : product.hasRealBalance,
      balanceSource: product.balanceMode === 'official' ? 'manual' : product.balanceSource,
      balanceUpdatedAt: new Date().toISOString(),
    });
    setEditing(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/24 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[340px] max-h-[85vh] overflow-y-auto thin-scroll rounded-2xl border p-5 shadow-[0_18px_48px_rgba(15,23,42,0.16)] ${surface}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ProductIcon id={product.id} name={product.name} size={22} circle />
            <div className="min-w-0">
              <h2 id="product-modal-title" className="text-[14px] font-semibold truncate">
                {product.name}
              </h2>
              <p className={`text-[11px] truncate ${muted}`}>{product.quotaLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full cursor-pointer transition-colors ${
              isDark
                ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <X size={15} />
          </button>
        </div>

        {/* Mode A: Official balance (only draw progress bar when real number exists!) */}
        {product.balanceMode === 'official' && !product.hasRealBalance && (
          <div className={`mt-5 rounded-xl border px-3.5 py-3 ${
            isDark ? 'border-slate-800 bg-slate-800/40' : 'border-slate-100 bg-slate-50/70'
          }`}>
            <div className="text-[12px] font-medium">
              暂未读取到官方余额
            </div>
            <p className={`mt-1 text-[10.5px] leading-relaxed ${muted}`}>
              安装 Chrome 插件并打开对应官网后将自动直读；有真实数字后才会显示进度条。
            </p>
            <div className="mt-2.5 flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className={`${muted} hover:text-[#2B82F6] cursor-pointer`}
              >
                手动录入真实数字
              </button>
              <a
                href={product.billingUrl || product.consoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onRecordVisit(product.id)}
                className="inline-flex items-center gap-0.5 font-medium text-[#2B82F6] hover:underline"
              >
                去官网读取
                <ExternalLink size={10} />
              </a>
            </div>
          </div>
        )}

        {/* Mode C: Quick-link ecosystem tools (no fake quota bar!) */}
        {product.balanceMode === 'quick_link' && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12px] font-medium">生态直达入口</div>
              <p className={`mt-0.5 text-[10.5px] ${muted}`}>
                {usageStat && (usageStat.minutesToday > 0 || usageStat.visitsToday > 0)
                  ? `今日 ${formatMinutes(usageStat.minutesToday)} · 打开 ${usageStat.visitsToday} 次`
                  : '点击右侧一键打开工作台'}
              </p>
            </div>
            <a
              href={product.consoleUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onRecordVisit(product.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2B82F6] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0]"
            >
              一键打开
              <ExternalLink size={11} />
            </a>
          </div>
        )}

        {/* Real progress bar section (official synced/manual OR local browser counter) */}
        {showProgressBar && (
          <div className="mt-5">
            <div className="flex items-baseline justify-between font-mono tabular-nums">
              <span className="text-base font-semibold">
                {formatNumber(product.used, product.precision)}
                <span className={`ml-1 text-xs font-normal ${muted}`}>
                  / {formatNumber(product.limit, product.precision)} {product.unit}
                </span>
              </span>
              <span
                className={`text-xs font-semibold ${
                  status === 'critical'
                    ? 'text-red-500'
                    : status === 'warning'
                      ? 'text-amber-500'
                      : muted
                }`}
              >
                {pct}%
              </span>
            </div>

            <div
              className={`mt-2 h-1 w-full rounded-full overflow-hidden ${
                isDark ? 'bg-slate-800' : 'bg-slate-100'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  status === 'critical'
                    ? 'bg-red-500'
                    : status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-[#2B82F6]'
                }`}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>

            {/* Action row */}
            <div className="mt-3 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onStepUsage(product.id, -product.step)}
                  className={`inline-flex h-6 items-center gap-0.5 rounded-md px-1.5 font-mono text-[10.5px] cursor-pointer ${
                    isDark
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Minus size={10} />
                  {product.step}
                </button>
                <button
                  type="button"
                  onClick={() => onStepUsage(product.id, product.step)}
                  className={`inline-flex h-6 items-center gap-0.5 rounded-md px-1.5 font-mono text-[10.5px] cursor-pointer ${
                    isDark
                      ? 'text-slate-200 hover:bg-slate-800'
                      : 'text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <Plus size={10} />
                  {product.step}
                </button>
                <button
                  type="button"
                  onClick={() => onResetProduct(product.id)}
                  title="归零"
                  aria-label="归零"
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md cursor-pointer ${
                    isDark
                      ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  <RotateCcw size={11} />
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className={`${muted} hover:text-[#2B82F6] cursor-pointer`}
                >
                  {editing ? '取消' : '调整'}
                </button>
                <a
                  href={product.consoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onRecordVisit(product.id)}
                  className="inline-flex items-center gap-0.5 font-medium text-[#2B82F6] hover:underline"
                >
                  官网
                  <ExternalLink size={10} />
                </a>
              </div>
            </div>

            {/* Mode B explicit label + live countdown */}
            {product.balanceMode === 'local_counter' ? (
              <div className={`mt-2.5 flex items-center justify-between text-[10px] ${muted}`}>
                <span>本地浏览器参考计数，不含手机 App</span>
                <span className="font-mono tabular-nums">重置 {countdown}</span>
              </div>
            ) : (
              <div className={`mt-2.5 flex items-center justify-between font-mono text-[10px] tabular-nums ${muted}`}>
                <span>
                  {product.balanceSource === 'official' ? '官方页面直读' : '手动录入'}
                </span>
                <span>
                  {usageStat && (usageStat.minutesToday > 0 || usageStat.visitsToday > 0)
                    ? `今日 ${formatMinutes(usageStat.minutesToday)} · ${usageStat.visitsToday} 次`
                    : '自动监测中'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Collapsible minimal quota editor */}
        {editing && (
          <form onSubmit={handleSave} className={`mt-4 pt-3.5 border-t space-y-2.5 ${divider}`}>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={`text-[10px] ${muted}`}>
                  {product.balanceMode === 'official' ? `当前已用 (${product.unit})` : `今日计数 (${product.unit})`}
                </span>
                <input
                  type="number"
                  step={product.step}
                  min={0}
                  value={used}
                  onChange={(e) => setUsed(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                />
              </label>
              <label className="block">
                <span className={`text-[10px] ${muted}`}>上限 ({product.unit})</span>
                <input
                  type="number"
                  step={product.step}
                  min={0.1}
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                />
              </label>
              <label className="block">
                <span className={`text-[10px] ${muted}`}>预警 (%)</span>
                <input
                  type="number"
                  min={1}
                  max={98}
                  value={warn}
                  onChange={(e) => setWarn(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                />
              </label>
              <label className="block">
                <span className={`text-[10px] ${muted}`}>超限 (%)</span>
                <input
                  type="number"
                  min={2}
                  max={100}
                  value={crit}
                  onChange={(e) => setCrit(e.target.value)}
                  className={`mt-1 w-full rounded-lg border px-2 py-1 font-mono text-xs tabular-nums focus:outline-none focus:border-[#2B82F6] ${inputCls}`}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className={`rounded-lg px-2.5 py-1 text-[11px] cursor-pointer ${muted} hover:text-slate-700`}
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#2B82F6] px-3.5 py-1 text-[11px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
              >
                保存
              </button>
            </div>
          </form>
        )}

        {/* Concise hairline guide content */}
        <ProductGuides
          isDark={isDark}
          product={product}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onRecordVisit={onRecordVisit}
        />
      </div>
    </div>
  );
}
