import type {
  ActivityLogEntry,
  Attachment,
  BulkActionInput,
  BulkActionResult,
  Comment,
  CompletionSeriesPoint,
  CreateTodoInput,
  DependencySummary,
  List,
  ListMember,
  PaginatedResponse,
  Reminder,
  ReminderChannel,
  StatsSummary,
  Subtask,
  TimeEntry,
  TimeStatsBreakdown,
  Todo,
  TodoApiClient,
  TodoDependenciesResponse,
  TodoDependency,
  TodoDetailResponse,
  TodoFilters,
  UpdateTodoInput,
  User,
} from '../types';
import { createHttpTransport } from './httpTransport';
import { createMockTransport, resetMockDb } from './mockTransport';
import {
  ApiError,
  getApiMode,
  getErrorMessage,
  getStoredToken,
  isApiError,
  setApiMode,
  setStoredToken,
  subscribeApiMode,
  type ApiErrorCode,
  type ApiMode,
  type ApiTransport,
} from './transport';

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || '/api';

const mockTransport = createMockTransport();
const httpTransport = createHttpTransport(API_BASE_URL);

function activeTransport(): ApiTransport {
  return getApiMode() === 'http' ? httpTransport : mockTransport;
}

function resolveSnoozeUntil(input: { duration?: '1h' | '1d' | '3d' | '1w'; until?: string }): string {
  if (input.until) return input.until;
  const next = new Date();
  if (input.duration === '1h') next.setHours(next.getHours() + 1);
  else if (input.duration === '3d') next.setDate(next.getDate() + 3);
  else if (input.duration === '1w') next.setDate(next.getDate() + 7);
  else next.setDate(next.getDate() + 1);
  return next.toISOString();
}

interface RawTimeEntry {
  id?: string | number;
  todoId?: string;
  userId?: string;
  startedAt?: string;
  endedAt?: string | null;
  durationSeconds?: number | null;
  duration?: number | null;
  note?: string | null;
  createdAt?: string;
}

function normalizeTimeEntry(raw: RawTimeEntry, fallbackTodoId: string): TimeEntry {
  const startedAt = raw.startedAt ?? new Date().toISOString();
  return {
    id: String(raw.id ?? `entry-${startedAt}`),
    todoId: String(raw.todoId ?? fallbackTodoId),
    userId: raw.userId ?? '',
    startedAt,
    endedAt: raw.endedAt ?? null,
    durationSeconds: raw.durationSeconds ?? raw.duration ?? null,
    note: raw.note ?? '',
    createdAt: raw.createdAt ?? startedAt,
  };
}

interface RawAttachment {
  id: string | number;
  todoId: string;
  userId?: string;
  fileName: string;
  mimeType?: string;
  fileType?: string;
  sizeBytes?: number;
  fileSize?: number;
  storageKey?: string;
  filePath?: string;
  createdAt: string;
}

function normalizeAttachment(raw: RawAttachment): Attachment {
  return {
    id: String(raw.id),
    todoId: raw.todoId,
    userId: raw.userId ?? '',
    fileName: raw.fileName,
    mimeType: raw.mimeType ?? raw.fileType ?? 'application/octet-stream',
    sizeBytes: raw.sizeBytes ?? raw.fileSize ?? 0,
    storageKey: raw.storageKey ?? raw.filePath ?? '',
    createdAt: raw.createdAt,
  };
}

function normalizePaginatedTodos(
  res: PaginatedResponse<Todo> | { todos?: Todo[]; data?: Todo[] }
): PaginatedResponse<Todo> {
  if ('data' in res && Array.isArray(res.data) && 'meta' in res && res.meta) {
    return res as PaginatedResponse<Todo>;
  }
  const items = ('todos' in res && Array.isArray(res.todos)
    ? res.todos
    : 'data' in res && Array.isArray(res.data)
      ? res.data
      : []) as Todo[];
  return {
    data: items,
    meta: {
      page: 1,
      limit: items.length || 20,
      total: items.length,
      totalPages: 1,
    },
  };
}

/**
 * Dynamic swappable HTTP/Mock transport implementing .get(), .post(), .patch(), .delete().
 * Toggling mock mode at runtime immediately routes all API calls to the chosen transport.
 */
export const transport: ApiTransport = {
  get: (path, options) => activeTransport().get(path, options),
  post: (path, body, options) => activeTransport().post(path, body, options),
  patch: (path, body, options) => activeTransport().patch(path, body, options),
  delete: (path, options) => activeTransport().delete(path, options),
};

export const api: TodoApiClient & ApiTransport = {
  // Raw REST verb methods (available directly on api.get / post / patch / delete)
  get: transport.get,
  post: transport.post,
  patch: transport.patch,
  delete: transport.delete,

  // Health & Auth
  health: () => transport.get('/health'),
  register: (input) => transport.post('/auth/register', input),
  login: (input) => transport.post('/auth/login', input),
  me: () => transport.get<{ user: User }>('/auth/me'),

  // Lists & Members
  getLists: async () => {
    const res = await transport.get<{ data?: List[]; lists?: List[] } | List[]>('/lists');
    return Array.isArray(res) ? res : res.data ?? res.lists ?? [];
  },
  createList: async (input) => {
    const res = await transport.post<{ list: List }>('/lists', input);
    return res.list;
  },
  getList: async (listId) => {
    const res = await transport.get<{ list: List }>(`/lists/${listId}`);
    return res.list;
  },
  updateList: async (listId, input) => {
    const res = await transport.patch<{ list: List }>(`/lists/${listId}`, input);
    return res.list;
  },
  deleteList: (listId, deleteTodos = false) =>
    transport.delete(`/lists/${listId}`, { params: { deleteTodos } }),
  getListTodos: async (listId, filters) => {
    const res = await transport.get<PaginatedResponse<Todo> | { todos?: Todo[] }>(
      `/lists/${listId}/todos`,
      { params: filters as Record<string, unknown> }
    );
    return normalizePaginatedTodos(res);
  },
  getListMembers: async (listId) => {
    const res = await transport.get<{ members: ListMember[] }>(`/lists/${listId}/members`);
    return res.members;
  },
  addListMember: async (listId, input) => {
    const res = await transport.post<{ member: ListMember }>(`/lists/${listId}/members`, input);
    return res.member;
  },
  updateListMember: async (listId, userId, role) => {
    const res = await transport.patch<{ member: ListMember }>(
      `/lists/${listId}/members/${userId}`,
      { role }
    );
    return res.member;
  },
  removeListMember: (listId, userId) =>
    transport.delete(`/lists/${listId}/members/${userId}`),

  // Todos
  getTodos: async (filters?: TodoFilters) => {
    const res = await transport.get<PaginatedResponse<Todo> | { todos?: Todo[] }>('/todos', {
      params: filters as Record<string, unknown>,
    });
    return normalizePaginatedTodos(res);
  },
  getArchivedTodos: async () => {
    const res = await transport.get<{ todos?: Todo[]; data?: Todo[] }>('/todos/archived');
    return res.todos ?? res.data ?? [];
  },
  getSnoozedTodos: async () => {
    const res = await transport.get<{ todos?: Todo[]; data?: Todo[] }>('/todos/snoozed');
    return res.todos ?? res.data ?? [];
  },
  createTodo: async (input: CreateTodoInput) => {
    const res = await transport.post<{ todo: Todo }>('/todos', input);
    return res.todo;
  },
  getTodo: (id) => transport.get<TodoDetailResponse>(`/todos/${id}`),
  updateTodo: async (id, input: UpdateTodoInput) => {
    const res = await transport.patch<{ todo: Todo }>(`/todos/${id}`, input);
    return res.todo;
  },
  toggleTodo: (id) =>
    transport.patch<{ todo: Todo; nextOccurrence?: Todo }>(`/todos/${id}/toggle`),
  deleteTodo: async (id) => {
    const res = await transport.delete<{ todo: Todo }>(`/todos/${id}`);
    return res.todo;
  },
  getTrash: async () => {
    const res = await transport.get<PaginatedResponse<Todo> | { todos?: Todo[] }>('/todos/trash');
    return normalizePaginatedTodos(res);
  },
  restoreTodo: async (id) => {
    const res = await transport.post<{ todo: Todo }>(`/todos/${id}/restore`);
    return res.todo;
  },
  permanentDeleteTodo: (id) => transport.delete(`/todos/${id}/permanent`),
  emptyTrash: () => transport.delete<{ deletedCount: number }>('/todos/trash'),
  archiveTodo: async (id) => {
    const res = await transport.post<{ todo: Todo }>(`/todos/${id}/archive`);
    return res.todo;
  },
  unarchiveTodo: async (id) => {
    const res = await transport.post<{ todo: Todo }>(`/todos/${id}/unarchive`);
    return res.todo;
  },
  snoozeTodo: async (id, input) => {
    const until = resolveSnoozeUntil(input);
    const res = await transport.post<{ todo: Todo }>(`/todos/${id}/snooze`, { until });
    return res.todo;
  },
  unsnoozeTodo: async (id) => {
    const res = await transport.post<{ todo: Todo }>(`/todos/${id}/unsnooze`);
    return res.todo;
  },
  assignTodo: async (id, assigneeId) => {
    const res = await transport.patch<{ todo: Todo }>(`/todos/${id}/assign`, { assigneeId });
    return res.todo;
  },

  // Bulk & Import/Export
  bulkAction: (input: BulkActionInput) =>
    transport.post<BulkActionResult>('/todos/bulk', input),
  exportTodos: async (format, filters) => {
    const content = await transport.get<string>('/todos/export', {
      params: { ...(filters as Record<string, unknown>), format },
      responseType: 'text',
    });
    const mimeMap = { json: 'application/json', csv: 'text/csv', ics: 'text/calendar' };
    return { content, mimeType: mimeMap[format], fileName: `monotask-export.${format}` };
  },
  importTodos: async (todos) => {
    const res = await transport.post<{
      importedCount?: number;
      totalImported?: number;
      todos?: unknown[];
      errors?: Array<{ row: number; message: string }>;
    }>('/todos/import', { todos });
    return {
      importedCount: res.importedCount ?? res.totalImported ?? res.todos?.length ?? 0,
      errors: Array.isArray(res.errors) ? res.errors : [],
    };
  },

  // Subtasks
  getSubtasks: (todoId) => transport.get(`/todos/${todoId}/subtasks`),
  createSubtask: async (todoId, title) => {
    const res = await transport.post<{ subtask: Subtask }>(`/todos/${todoId}/subtasks`, { title });
    return res.subtask;
  },
  updateSubtask: async (todoId, subtaskId, input) => {
    const res = await transport.patch<{ subtask: Subtask }>(
      `/todos/${todoId}/subtasks/${subtaskId}`,
      input
    );
    return res.subtask;
  },
  deleteSubtask: (todoId, subtaskId) =>
    transport.delete(`/todos/${todoId}/subtasks/${subtaskId}`),

  // Dependencies
  getDependencies: async (todoId) => {
    const res = await transport.get<{
      dependencies?: DependencySummary[];
      blocked?: boolean;
      blockedBy?: Todo[];
    }>(`/todos/${todoId}/dependencies`);
    if (Array.isArray(res.dependencies)) {
      return {
        dependencies: res.dependencies,
        blocked:
          typeof res.blocked === 'boolean'
            ? res.blocked
            : res.dependencies.some((d) => !d.completed),
      } satisfies TodoDependenciesResponse;
    }
    const fallbackDeps: DependencySummary[] = (res.blockedBy ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      completed: t.completed,
    }));
    return {
      dependencies: fallbackDeps,
      blocked: fallbackDeps.some((d) => !d.completed),
    };
  },
  addDependency: async (todoId, dependsOnId) => {
    const res = await transport.post<{ dependency: TodoDependency }>(
      `/todos/${todoId}/dependencies`,
      { dependsOnId }
    );
    return res.dependency;
  },
  removeDependency: (todoId, dependsOnId) =>
    transport.delete(`/todos/${todoId}/dependencies/${dependsOnId}`),

  // Reminders
  getReminders: async (todoId) => {
    const res = await transport.get<{ reminders: Reminder[] }>(`/todos/${todoId}/reminders`);
    return res.reminders ?? [];
  },
  createReminder: async (todoId, input: { remindAt: string; channel: ReminderChannel }) => {
    const res = await transport.post<{ reminder: Reminder }>(`/todos/${todoId}/reminders`, input);
    return res.reminder;
  },
  updateReminder: async (todoId, reminderId, input) => {
    const res = await transport.patch<{ reminder: Reminder }>(
      `/todos/${todoId}/reminders/${reminderId}`,
      input
    );
    return res.reminder;
  },
  deleteReminder: (todoId, reminderId) =>
    transport.delete(`/todos/${todoId}/reminders/${reminderId}`),

  // Time Tracking
  startTimer: async (todoId, note) => {
    const res = await transport.post<{ timeEntry?: RawTimeEntry } & RawTimeEntry>(
      `/todos/${todoId}/timer/start`,
      { note }
    );
    return normalizeTimeEntry(res.timeEntry ?? res, todoId);
  },
  stopTimer: async (todoId, note) => {
    const res = await transport.post<{ timeEntry?: RawTimeEntry } & RawTimeEntry>(
      `/todos/${todoId}/timer/stop`,
      { note }
    );
    return normalizeTimeEntry(res.timeEntry ?? res, todoId);
  },
  getTimeEntries: async (todoId) => {
    const res = await transport.get<{
      entries?: RawTimeEntry[];
      timeEntries?: RawTimeEntry[];
      totalDurationSeconds?: number;
      totalDuration?: number;
    }>(`/todos/${todoId}/time-entries`);
    const rawList = res.entries ?? res.timeEntries ?? [];
    const entries = Array.isArray(rawList)
      ? rawList.map((e) => normalizeTimeEntry(e, todoId))
      : [];
    const totalDurationSeconds =
      res.totalDurationSeconds ??
      res.totalDuration ??
      entries.reduce((sum, e) => sum + (e.durationSeconds ?? 0), 0);
    return { entries, totalDurationSeconds };
  },
  createTimeEntry: async (todoId, input) => {
    const res = await transport.post<{ timeEntry?: RawTimeEntry } & RawTimeEntry>(
      `/todos/${todoId}/time-entries`,
      input
    );
    return normalizeTimeEntry(res.timeEntry ?? res, todoId);
  },
  deleteTimeEntry: (todoId, entryId) =>
    transport.delete(`/todos/${todoId}/time-entries/${entryId}`),

  // Comments & Activity
  getComments: async (todoId) => {
    const res = await transport.get<{ data?: Comment[]; comments?: Comment[] }>(
      `/todos/${todoId}/comments`
    );
    return res.data ?? res.comments ?? [];
  },
  createComment: async (todoId, body) => {
    const res = await transport.post<{ comment: Comment }>(`/todos/${todoId}/comments`, { body });
    return res.comment;
  },
  updateComment: async (todoId, commentId, body) => {
    const res = await transport.patch<{ comment: Comment }>(
      `/todos/${todoId}/comments/${commentId}`,
      { body }
    );
    return res.comment;
  },
  deleteComment: (todoId, commentId) =>
    transport.delete(`/todos/${todoId}/comments/${commentId}`),
  getActivity: async (todoId) => {
    const res = await transport.get<{ data?: ActivityLogEntry[]; activity?: ActivityLogEntry[] }>(
      `/todos/${todoId}/activity`
    );
    return res.data ?? res.activity ?? [];
  },

  // Attachments
  getAttachments: async (todoId) => {
    const res = await transport.get<{ attachments?: RawAttachment[] }>(
      `/todos/${todoId}/attachments`
    );
    return Array.isArray(res.attachments) ? res.attachments.map(normalizeAttachment) : [];
  },
  uploadAttachment: async (todoId, file) => {
    const form = new FormData();
    form.append('file', file);
    const res = await transport.post<{ attachment?: RawAttachment } & Partial<RawAttachment>>(
      `/todos/${todoId}/attachments`,
      form
    );
    const raw = res.attachment ?? {
      id: `att-${Date.now()}`,
      todoId,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
    };
    return normalizeAttachment(raw);
  },
  deleteAttachment: (todoId, attachmentId) =>
    transport.delete(`/todos/${todoId}/attachments/${attachmentId}`),

  // Stats
  getStatsSummary: (listId) =>
    transport.get<StatsSummary>('/stats/summary', { params: { listId } }),
  getStatsCompletions: async (range = '30d', groupBy = 'day') => {
    const res = await transport.get<{ series: CompletionSeriesPoint[] }>('/stats/completions', {
      params: { range, groupBy },
    });
    return res.series;
  },
  getStatsTime: (groupBy = 'list') =>
    transport.get<TimeStatsBreakdown>('/stats/time', { params: { groupBy } }),
};

export {
  ApiError,
  getApiMode,
  getErrorMessage,
  getStoredToken,
  isApiError,
  resetMockDb,
  setApiMode,
  setStoredToken,
  subscribeApiMode,
};
export type { ApiErrorCode, ApiMode, ApiTransport };
