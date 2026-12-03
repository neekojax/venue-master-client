// 保存在当前浏览器历史记录里，刷新后仍能识别这次重试。
const retryKey = "routeCssReloadAttempted";

function replaceHistoryState(state: Record<string, unknown>): boolean {
  try {
    window.history.replaceState(state, "");
    return true;
  } catch {
    return false;
  }
}

export function reloadRouteCssOnce(): boolean {
  const state = window.history.state;
  // 无法记录重试时，交给手动刷新，避免循环。
  if (state?.[retryKey] || !replaceHistoryState({ ...state, [retryKey]: true })) return false;
  window.location.reload();
  return true;
}

export function clearRouteCssRetry() {
  const state = window.history.state;
  if (state?.[retryKey]) {
    const nextState = { ...state };
    delete nextState[retryKey];
    replaceHistoryState(nextState);
  }
}
