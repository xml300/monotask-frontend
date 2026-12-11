import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage } from '../lib/api';
import type {
  BulkActionInput,
  CreateTodoInput,
  Todo,
  TodoFilters,
  UpdateTodoInput,
} from '../lib/types';
import { downloadTextFile } from '../lib/utils';
import { useToast } from './useToast';

export type TodoViewMode = 'all' | 'inbox' | 'today' | 'overdue' | 'snoozed' | 'archived' | 'trash' | 'list';

export function useTodos(viewMode: TodoViewMode, filters: TodoFilters, listId?: string | null) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const { toast } = useToast();

  const serializedFilters = useMemo(() => JSON.stringify(filters), [filters]);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const parsed: TodoFilters = JSON.parse(serializedFilters);
      if (viewMode === 'trash') {
        const res = await api.getTrash();
        setTodos(res.data);
        setTotal(res.meta.total);
        return;
      }

      if (viewMode === 'overdue') {
        const items = await api.getOverdueTodos();
        setTodos(items);
        setTotal(items.length);
        return;
      }

      if (viewMode === 'archived') {
        const items = await api.getArchivedTodos();
        setTodos(items);
        setTotal(items.length);
        return;
      }

      if (viewMode === 'snoozed') {
        const items = await api.getSnoozedTodos();
        setTodos(items);
        setTotal(items.length);
        return;
      }

      if (viewMode === 'list' && listId) {
        const res = await api.getListTodos(listId, parsed);
        setTodos(res.data);
        setTotal(res.meta.total);
        return;
      }

      const query: TodoFilters = { ...parsed };
      if (viewMode === 'inbox') query.listId = 'inbox';
      if (viewMode === 'today') {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        query.dueAfter = start.toISOString();
        query.dueBefore = end.toISOString();
      }

      const res = await api.getTodos(query);
      setTodos(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      setTodos([]);
      setTotal(0);
      setError(err);
      toast('Failed to load tasks', { description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setLoading(false);
    }
  }, [viewMode, listId, serializedFilters, toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createTodo = useCallback(
    async (input: CreateTodoInput) => {
      try {
        const created = await api.createTodo(input);
        await refresh();
        toast('Task created', { description: created.title, variant: 'success' });
        return created;
      } catch (err) {
        toast('Failed to create task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [refresh, toast]
  );

  const updateTodo = useCallback(
    async (id: string, input: UpdateTodoInput) => {
      try {
        const updated = await api.updateTodo(id, input);
        setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));
        return updated;
      } catch (err) {
        toast('Failed to update task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const toggleTodo = useCallback(
    async (id: string) => {
      try {
        const res = await api.toggleTodo(id);
        setTodos((prev) => {
          const updated = prev.map((t) => (t.id === id ? res.todo : t));
          return res.nextOccurrence ? [res.nextOccurrence, ...updated] : updated;
        });
        if (res.nextOccurrence) {
          toast('Recurring task spawned', {
            description: `Next occurrence scheduled for ${new Date(res.nextOccurrence.dueDate!).toLocaleDateString()}`,
            variant: 'success',
          });
        }
        return res;
      } catch (err) {
        toast('Unable to toggle task', { description: getErrorMessage(err), variant: 'warning' });
        throw err;
      }
    },
    [toast]
  );

  const deleteTodo = useCallback(
    async (id: string) => {
      try {
        await api.deleteTodo(id);
        setTodos((prev) => prev.filter((t) => t.id !== id));
        toast('Moved to trash');
      } catch (err) {
        toast('Failed to delete task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const restoreTodo = useCallback(
    async (id: string) => {
      try {
        await api.restoreTodo(id);
        setTodos((prev) => prev.filter((t) => t.id !== id));
        toast('Task restored', { variant: 'success' });
      } catch (err) {
        toast('Failed to restore task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const permanentDeleteTodo = useCallback(
    async (id: string) => {
      try {
        await api.permanentDeleteTodo(id);
        setTodos((prev) => prev.filter((t) => t.id !== id));
        toast('Permanently deleted');
      } catch (err) {
        toast('Failed to permanently delete task', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
        throw err;
      }
    },
    [toast]
  );

  const emptyTrash = useCallback(async () => {
    try {
      const res = await api.emptyTrash();
      setTodos([]);
      setTotal(0);
      toast('Trash emptied', { description: `${res.deletedCount} tasks removed` });
    } catch (err) {
      toast('Failed to empty trash', { description: getErrorMessage(err), variant: 'danger' });
      throw err;
    }
  }, [toast]);

  const archiveTodo = useCallback(
    async (id: string) => {
      try {
        await api.archiveTodo(id);
        setTodos((prev) => prev.filter((t) => t.id !== id));
        toast('Task archived');
      } catch (err) {
        toast('Failed to archive task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const unarchiveTodo = useCallback(
    async (id: string) => {
      try {
        await api.unarchiveTodo(id);
        setTodos((prev) => prev.filter((t) => t.id !== id));
        toast('Task unarchived', { variant: 'success' });
      } catch (err) {
        toast('Failed to unarchive task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const snoozeTodo = useCallback(
    async (id: string, duration: '1h' | '1d' | '3d' | '1w') => {
      try {
        const updated = await api.snoozeTodo(id, { duration });
        setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));
        toast('Task snoozed', { description: `Deferred by ${duration}` });
        return updated;
      } catch (err) {
        toast('Failed to snooze task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const unsnoozeTodo = useCallback(
    async (id: string) => {
      try {
        const updated = await api.unsnoozeTodo(id);
        setTodos((prev) =>
          viewMode === 'snoozed' ? prev.filter((t) => t.id !== id) : prev.map((t) => (t.id === id ? updated : t))
        );
        toast('Task unsnoozed', { variant: 'success' });
        return updated;
      } catch (err) {
        toast('Failed to unsnooze task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast, viewMode]
  );

  const assignTodo = useCallback(
    async (id: string, assigneeId: string | null) => {
      try {
        const updated = await api.assignTodo(id, assigneeId);
        setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));
        toast(assigneeId ? 'Task assigned' : 'Task unassigned');
        return updated;
      } catch (err) {
        toast('Failed to assign task', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const bulkAction = useCallback(
    async (input: BulkActionInput) => {
      try {
        const res = await api.bulkAction(input);
        await refresh();
        if (res.failed.length > 0) {
          toast(`${res.succeeded.length} updated, ${res.failed.length} failed`, {
            description: res.failed[0]?.reason,
            variant: 'warning',
          });
        } else {
          toast(`${res.succeeded.length} tasks updated`, { variant: 'success' });
        }
        return res;
      } catch (err) {
        toast('Bulk action failed', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [refresh, toast]
  );

  const exportTodos = useCallback(
    async (format: 'json' | 'csv' | 'ics') => {
      try {
        const file = await api.exportTodos(format, filters);
        downloadTextFile(file.content, file.fileName, file.mimeType);
        toast('Export downloaded', { description: file.fileName, variant: 'success' });
      } catch (err) {
        toast('Export failed', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [filters, toast]
  );

  const importTodos = useCallback(
    async (items: CreateTodoInput[]) => {
      try {
        const res = await api.importTodos(items);
        await refresh();
        toast(`Imported ${res.importedCount} tasks`, {
          description: res.errors.length ? `${res.errors.length} rows skipped` : undefined,
          variant: 'success',
        });
        return res;
      } catch (err) {
        toast('Import failed', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [refresh, toast]
  );

  return {
    todos,
    total,
    loading,
    error,
    refresh,
    createTodo,
    updateTodo,
    toggleTodo,
    deleteTodo,
    restoreTodo,
    permanentDeleteTodo,
    emptyTrash,
    archiveTodo,
    unarchiveTodo,
    snoozeTodo,
    unsnoozeTodo,
    assignTodo,
    bulkAction,
    exportTodos,
    importTodos,
  };
}
