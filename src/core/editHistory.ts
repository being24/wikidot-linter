export interface EditorSnapshot {
  readonly value: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface EditHistoryState {
  readonly entries: readonly EditorSnapshot[];
  readonly index: number;
  readonly lastInputAt: number;
}

export interface RecordSnapshotOptions {
  readonly coalesce: boolean;
  readonly now: number;
  readonly coalesceMs?: number;
  readonly maxEntries?: number;
}

export interface HistoryTransition {
  readonly state: EditHistoryState;
  readonly snapshot: EditorSnapshot | null;
}

const DEFAULT_COALESCE_MS = 600;
const DEFAULT_MAX_ENTRIES = 200;

export function createEditHistory(initial: EditorSnapshot): EditHistoryState {
  return {
    entries: [initial],
    index: 0,
    lastInputAt: 0,
  };
}

function countNewlines(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) {
      count += 1;
    }
  }
  return count;
}

export function recordSnapshot(
  state: EditHistoryState,
  snapshot: EditorSnapshot,
  options: RecordSnapshotOptions,
): EditHistoryState {
  const current = state.entries[state.index];
  if (current != null && current.value === snapshot.value) {
    return state;
  }

  const coalesceMs = options.coalesceMs ?? DEFAULT_COALESCE_MS;
  const maxEntries = Math.max(2, options.maxEntries ?? DEFAULT_MAX_ENTRIES);
  const head = state.entries.slice(0, state.index + 1);

  const canCoalesce =
    options.coalesce &&
    head.length > 1 &&
    current != null &&
    options.now - state.lastInputAt <= coalesceMs &&
    countNewlines(current.value) === countNewlines(snapshot.value);

  const nextEntries = canCoalesce
    ? [...head.slice(0, -1), snapshot]
    : [...head, snapshot];

  if (nextEntries.length > maxEntries) {
    const trimmed = nextEntries.slice(nextEntries.length - maxEntries);
    return {
      entries: trimmed,
      index: trimmed.length - 1,
      lastInputAt: options.now,
    };
  }

  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
    lastInputAt: options.now,
  };
}

export function undoHistory(state: EditHistoryState): HistoryTransition {
  if (state.index <= 0) {
    return { state, snapshot: null };
  }
  const nextIndex = state.index - 1;
  const snapshot = state.entries[nextIndex] ?? null;
  if (snapshot == null) {
    return { state, snapshot: null };
  }
  return {
    state: {
      entries: state.entries,
      index: nextIndex,
      lastInputAt: 0,
    },
    snapshot,
  };
}

export function redoHistory(state: EditHistoryState): HistoryTransition {
  if (state.index >= state.entries.length - 1) {
    return { state, snapshot: null };
  }
  const nextIndex = state.index + 1;
  const snapshot = state.entries[nextIndex] ?? null;
  if (snapshot == null) {
    return { state, snapshot: null };
  }
  return {
    state: {
      entries: state.entries,
      index: nextIndex,
      lastInputAt: 0,
    },
    snapshot,
  };
}
