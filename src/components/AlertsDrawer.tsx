import { Bell, ShieldAlert, Trash2 } from 'lucide-react';
import { AlertLogEntry, ExtensionSettings } from '../types';

interface AlertsDrawerProps {
  isDark: boolean;
  alertLogs: AlertLogEntry[];
  settings: ExtensionSettings;
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void;
  onClearLogs: () => void;
}

export function AlertsDrawer({
  isDark,
  alertLogs,
  settings,
  onUpdateSettings,
  onClearLogs,
}: AlertsDrawerProps) {
  const cardBg = isDark
    ? 'bg-slate-900/90 border-slate-800'
    : 'bg-white border-slate-200/80';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const inputCls = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-800';

  return (
    <div className="space-y-3">
      {/* 真实触发记录（无任何预置假日志） */}
      <section className={`rounded-2xl border p-3 ${cardBg}`}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            <Bell size={13} className="text-[#2B82F6]" />
            <h2 className="text-[12.5px] font-semibold">实时告警记录</h2>
          </div>
          {alertLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className={`inline-flex items-center gap-1 text-[10.5px] cursor-pointer hover:text-red-500 ${muted}`}
            >
              <Trash2 size={11} />
              清空
            </button>
          )}
        </div>

        {alertLogs.length === 0 ? (
          <div className={`py-4 text-center text-[11px] leading-relaxed ${muted}`}>
            暂无触发记录。仅当 Colab GPU 超时、官方配额触发阈值、Gemini 长对话满轮或 5 小时周期重置时，才会在此写入真实日志。
          </div>
        ) : (
          <ul className={`divide-y ${divider}`}>
            {alertLogs.map((log) => (
              <li key={log.id} className="py-2 first:pt-0.5 last:pb-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-semibold ${
                      log.level === 'critical'
                        ? 'text-red-500'
                        : log.level === 'warning'
                          ? 'text-amber-500'
                          : 'text-[#2B82F6]'
                    }`}
                  >
                    {log.productName}
                  </span>
                  <span className={`font-mono text-[9.5px] tabular-nums ${muted}`}>
                    {log.timestamp}
                  </span>
                </div>
                <p className={`mt-0.5 text-[11px] leading-snug ${muted}`}>
                  {log.message}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 后台防坑护栏与提醒设置 */}
      <section className={`rounded-2xl border p-3 space-y-3 ${cardBg}`}>
        <div className="flex items-center gap-1.5">
          <ShieldAlert size={13} className="text-[#2B82F6]" />
          <h2 className="text-[12.5px] font-semibold">护栏与通知设置</h2>
        </div>

        <div className="space-y-2.5 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <span>扩展图标角标显示</span>
            <select
              value={settings.badgeMode}
              onChange={(e) =>
                onUpdateSettings({
                  badgeMode: e.target.value as ExtensionSettings['badgeMode'],
                })
              }
              className={`rounded-lg border px-2 py-1 text-[11px] ${inputCls}`}
            >
              <option value="alert_count">预警数量 + Colab GPU</option>
              <option value="colab_gpu">仅 Colab GPU 在线</option>
              <option value="off">关闭角标</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span>Colab GPU 挂机提醒</span>
            <div className="flex items-center gap-1">
              {[15, 30, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onUpdateSettings({ colabIdleAlertMinutes: mins })}
                  className={`rounded-md px-2 py-0.5 font-mono text-[10.5px] cursor-pointer ${
                    settings.colabIdleAlertMinutes === mins
                      ? 'bg-[#2B82F6] text-white font-semibold'
                      : isDark
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {mins}分
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span>Gemini 长对话沉淀提醒</span>
            <div className="flex items-center gap-1">
              {[15, 20, 30].map((turns) => (
                <button
                  key={turns}
                  type="button"
                  onClick={() => onUpdateSettings({ geminiLongChatTurnsThreshold: turns })}
                  className={`rounded-md px-2 py-0.5 font-mono text-[10.5px] cursor-pointer ${
                    settings.geminiLongChatTurnsThreshold === turns
                      ? 'bg-[#2B82F6] text-white font-semibold'
                      : isDark
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {turns}轮
                </button>
              ))}
            </div>
          </div>

          <div className={`pt-2.5 border-t space-y-2 ${divider}`}>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span>启用夜间免打扰</span>
              <input
                type="checkbox"
                checked={settings.quietHoursEnabled}
                onChange={(e) =>
                  onUpdateSettings({ quietHoursEnabled: e.target.checked })
                }
                className="accent-[#2B82F6]"
              />
            </label>

            {settings.quietHoursEnabled && (
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className={`text-[10px] ${muted}`}>开始时间</span>
                  <input
                    type="time"
                    value={settings.quietStart}
                    onChange={(e) => onUpdateSettings({ quietStart: e.target.value })}
                    className={`w-full rounded-lg border px-2 py-1 font-mono text-[11px] ${inputCls}`}
                  />
                </label>
                <label className="space-y-1">
                  <span className={`text-[10px] ${muted}`}>结束时间</span>
                  <input
                    type="time"
                    value={settings.quietEnd}
                    onChange={(e) => onUpdateSettings({ quietEnd: e.target.value })}
                    className={`w-full rounded-lg border px-2 py-1 font-mono text-[11px] ${inputCls}`}
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
