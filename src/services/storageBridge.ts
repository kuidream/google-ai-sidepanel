import {
  createDefaultWorkspaceState,
  mergeWorkspaceState,
  WORKSPACE_STORAGE_KEY,
} from '../data/products';
import { WorkspaceState } from '../types';

export type ExtensionMessage =
  | { type: 'SYNC_ALL_REAL_DATA' }
  | { type: 'CANCEL_SYNC' }
  | { type: 'SYNC_SINGLE_TARGET'; targetId: string }
  | { type: 'VERIFY_GEMINI_KEY'; apiKey: string }
  | { type: 'REFRESH_HISTORY_AND_ACCOUNT' }
  | { type: 'GENERATE_AI_TASKS'; extraFocus?: string }
  | { type: 'UPDATE_SCHEDULES' }
  | { type: 'REFRESH_BADGE' }
  | { type: 'OPEN_OR_FOCUS_TAB'; url: string; productId?: string }
  | { type: 'FOCUS_COLAB_TAB' };

export function isChromeExtensionContext(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime?.id) &&
    Boolean(chrome.storage?.local)
  );
}

export async function readWorkspaceState(): Promise<WorkspaceState> {
  if (isChromeExtensionContext()) {
    const res = await chrome.storage.local.get(WORKSPACE_STORAGE_KEY);
    return mergeWorkspaceState(res[WORKSPACE_STORAGE_KEY] as Partial<WorkspaceState> | undefined);
  }

  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return createDefaultWorkspaceState();
    return mergeWorkspaceState(JSON.parse(raw) as Partial<WorkspaceState>);
  } catch {
    return createDefaultWorkspaceState();
  }
}

export async function writeWorkspaceState(state: WorkspaceState): Promise<void> {
  const stamped: WorkspaceState = {
    ...state,
    lastUpdated: new Date().toISOString(),
  };

  if (isChromeExtensionContext()) {
    await chrome.storage.local.set({ [WORKSPACE_STORAGE_KEY]: stamped });
    return;
  }

  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(stamped));
  } catch {
    // 忽略浏览器本地存储配额异常
  }
}

export function subscribeWorkspaceState(
  onChange: (next: WorkspaceState) => void
): () => void {
  if (isChromeExtensionContext()) {
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === 'local' && changes[WORKSPACE_STORAGE_KEY]?.newValue) {
        onChange(
          mergeWorkspaceState(
            changes[WORKSPACE_STORAGE_KEY].newValue as Partial<WorkspaceState>
          )
        );
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === WORKSPACE_STORAGE_KEY && e.newValue) {
      try {
        onChange(mergeWorkspaceState(JSON.parse(e.newValue) as Partial<WorkspaceState>));
      } catch {
        // 忽略无效 JSON
      }
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

export async function sendExtensionMessage<T = { ok: boolean; error?: string }>(
  message: ExtensionMessage
): Promise<T | null> {
  if (!isChromeExtensionContext()) return null;
  try {
    return (await chrome.runtime.sendMessage(message)) as T;
  } catch {
    return null;
  }
}

export function openProductUrl(url: string, productId?: string): void {
  if (isChromeExtensionContext()) {
    sendExtensionMessage({ type: 'OPEN_OR_FOCUS_TAB', url, productId }).catch(() => {
      chrome.tabs.create({ url }).catch(() => {});
    });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
