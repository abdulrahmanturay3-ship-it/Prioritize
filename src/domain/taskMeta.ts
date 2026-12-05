export interface RichTaskMeta {
  alertEnabled: boolean;
}

const STORAGE_KEY = 'prioritize_task_alerts_v2';

export function defaultMetaForTask(_taskTitle?: string): RichTaskMeta {
  return {
    alertEnabled: true,
  };
}

export function loadAllTaskMeta(): Record<string, RichTaskMeta> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, RichTaskMeta>;
    return {};
  } catch {
    return {};
  }
}

export function saveTaskMetaEntry(taskId: string, meta: RichTaskMeta): Record<string, RichTaskMeta> {
  const all = loadAllTaskMeta();
  const next = { ...all, [taskId]: { alertEnabled: Boolean(meta.alertEnabled) } };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }
  return next;
}

export function getTaskMeta(
  allMeta: Record<string, RichTaskMeta>,
  taskId: string,
  _taskTitle?: string
): RichTaskMeta {
  return allMeta[taskId] ?? defaultMetaForTask();
}
