import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  PROFILE_GOAL_OPTIONS,
  PROFILE_ROLE_OPTIONS,
  PROFILE_TIME_OPTIONS,
} from '../data/products';
import { UserProfile } from '../types';

interface ProfileWizardModalProps {
  isDark: boolean;
  profile: UserProfile;
  onSave: (next: UserProfile, generateNow: boolean) => void;
  onClose: () => void;
}

const INTERVAL_OPTIONS = [
  { value: 2, label: '每 2 小时' },
  { value: 4, label: '每 4 小时' },
  { value: 24, label: '每天一次' },
  { value: 0, label: '仅手动' },
];

export function ProfileWizardModal({
  isDark,
  profile,
  onSave,
  onClose,
}: ProfileWizardModalProps) {
  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState<string[]>(profile.goals);
  const [role, setRole] = useState<string>(profile.role || PROFILE_ROLE_OPTIONS[2]);
  const [weeklyTime, setWeeklyTime] = useState<string>(profile.weeklyTime || '2-5h');
  const [currentFocus, setCurrentFocus] = useState<string>(profile.currentFocus);
  const [intervalHours, setIntervalHours] = useState<number>(
    profile.recommendIntervalHours ?? 4
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const toggleGoal = (goal: string) => {
    setGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const handleFinish = (generateNow: boolean) => {
    const nextGoals = goals.length > 0 ? goals : ['工作提效'];
    const summary = `${role} · ${nextGoals.slice(0, 2).join(' / ')}`;
    onSave(
      {
        completed: true,
        goals: nextGoals,
        role,
        weeklyTime,
        currentFocus: currentFocus.trim(),
        recommendIntervalHours: intervalHours,
        personaSummary: profile.personaSummary || summary,
        updatedAt: new Date().toISOString(),
      },
      generateNow
    );
  };

  const surface = isDark
    ? 'bg-slate-900/95 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200/80 text-slate-900';
  const muted = isDark ? 'text-slate-400' : 'text-slate-500';
  const divider = isDark ? 'border-slate-800' : 'border-slate-100';
  const chipIdle = isDark
    ? 'bg-slate-800/70 text-slate-300 hover:bg-slate-700'
    : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/80';
  const chipActive = isDark
    ? 'bg-slate-100 text-slate-900 font-medium'
    : 'bg-slate-900 text-white font-medium';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/24 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-wizard-title"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[340px] max-h-[85vh] overflow-y-auto thin-scroll rounded-2xl border p-5 shadow-[0_18px_48px_rgba(15,23,42,0.16)] ${surface}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="profile-wizard-title" className="text-[14px] font-semibold">
              个人设定档
            </h2>
            <p className={`text-[10.5px] font-mono tabular-nums ${muted}`}>
              步骤 {step + 1} / 3
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <X size={15} />
          </button>
        </div>

        {/* Thin step bar */}
        <div className="mt-3 flex gap-1">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${
                i <= step
                  ? 'bg-[#2B82F6]'
                  : isDark
                    ? 'bg-slate-800'
                    : 'bg-slate-100'
              }`}
            />
          ))}
        </div>

        {/* Step body */}
        <div className="mt-5 min-h-[170px]">
          {step === 0 && (
            <div className="space-y-3">
              <div className="text-[12.5px] font-medium">
                你平时主要用谷歌 AI 做什么？（可多选）
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PROFILE_GOAL_OPTIONS.map((item) => {
                  const active = goals.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleGoal(item)}
                      className={`rounded-xl px-3 py-2 text-[11.5px] text-left cursor-pointer transition-colors ${
                        active ? chipActive : chipIdle
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-[12.5px] font-medium">你当前的身份</div>
                <div className="flex flex-wrap gap-1.5">
                  {PROFILE_ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setRole(opt)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] cursor-pointer transition-colors ${
                        role === opt ? chipActive : chipIdle
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[12.5px] font-medium">每周可投入时间</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PROFILE_TIME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setWeeklyTime(opt.value)}
                      className={`rounded-lg px-2 py-1.5 text-[10.5px] cursor-pointer transition-colors ${
                        weeklyTime === opt.value ? chipActive : chipIdle
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[12.5px] font-medium">
                  最近最想做成的一件事
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={currentFocus}
                  onChange={(e) => setCurrentFocus(e.target.value)}
                  placeholder="例如：做完个人小工具 / 学会系统设计"
                  className={`w-full rounded-xl border px-3 py-2 text-[11.5px] focus:outline-none focus:border-[#2B82F6] ${
                    isDark
                      ? 'bg-slate-800/70 border-slate-700 text-slate-100'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                />
              </label>

              <div className="space-y-1.5">
                <div className="text-[12px] font-medium">自动生成任务频率</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setIntervalHours(opt.value)}
                      className={`rounded-lg py-1.5 text-[10px] cursor-pointer transition-colors ${
                        intervalHours === opt.value ? chipActive : chipIdle
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className={`text-[10.5px] leading-relaxed ${muted}`}>
                完全在浏览器本地运行，无需任何服务端：保存后立即结合你的设定档、当前时段与 10 款工具状态生成专属任务。
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`mt-5 pt-3.5 border-t flex items-center justify-between ${divider}`}>
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] cursor-pointer disabled:opacity-30 ${muted} hover:text-[#2B82F6]`}
          >
            <ChevronLeft size={13} />
            上一步
          </button>

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(2, s + 1))}
              className="inline-flex items-center gap-0.5 rounded-lg bg-[#2B82F6] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
            >
              下一步
              <ChevronRight size={13} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleFinish(true)}
              className="rounded-lg bg-[#2B82F6] px-3.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1d6ee0] cursor-pointer"
            >
              保存并生成任务
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
