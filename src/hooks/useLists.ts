import { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../lib/api';
import type { List, ListMember } from '../lib/types';
import { useToast } from './useToast';

export function useLists(enabled = true) {
  const [lists, setLists] = useState<List[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const { toast } = useToast();

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLists([]);
      setError(null);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const data = await api.getLists();
      setLists(data);
    } catch (err) {
      setError(err);
      toast('Failed to load lists', { description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setLoading(false);
    }
  }, [enabled, toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const createList = useCallback(
    async (input: { name: string; color?: string | null; icon?: string | null }) => {
      try {
        const created = await api.createList(input);
        setLists((prev) => [...prev, created]);
        toast('List created', { description: created.name, variant: 'success' });
        return created;
      } catch (err) {
        toast('Failed to create list', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const updateList = useCallback(
    async (listId: string, input: { name?: string; color?: string | null; icon?: string | null }) => {
      try {
        const updated = await api.updateList(listId, input);
        setLists((prev) => prev.map((l) => (l.id === listId ? { ...l, ...updated } : l)));
        toast('List updated', { variant: 'success' });
        return updated;
      } catch (err) {
        toast('Failed to update list', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  const deleteList = useCallback(
    async (listId: string, deleteTodos = false) => {
      try {
        await api.deleteList(listId, deleteTodos);
        setLists((prev) => prev.filter((l) => l.id !== listId));
        toast('List deleted');
      } catch (err) {
        toast('Failed to delete list', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [toast]
  );

  return { lists, loading, error, refresh, createList, updateList, deleteList };
}

export function useListMembers(listId: string | null) {
  const [members, setMembers] = useState<ListMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { toast } = useToast();

  const refresh = useCallback(async () => {
    if (!listId) {
      setMembers([]);
      setError(null);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const data = await api.getListMembers(listId);
      setMembers(data);
    } catch (err) {
      setError(err);
      toast('Failed to load members', { description: getErrorMessage(err), variant: 'danger' });
    } finally {
      setLoading(false);
    }
  }, [listId, toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addMember = useCallback(
    async (input: { userId?: string; email?: string; role?: 'editor' | 'viewer' }) => {
      if (!listId) return;
      try {
        const added = await api.addListMember(listId, input);
        setMembers((prev) => [...prev, added]);
        const label = added.user?.username || added.user?.email || input.email || input.userId || '';
        toast('Member added', {
          description: input.role ? `${label} (${input.role})` : label,
          variant: 'success',
        });
        return added;
      } catch (err) {
        toast('Failed to add member', { description: getErrorMessage(err), variant: 'danger' });
        throw err;
      }
    },
    [listId, toast]
  );

  const updateMemberRole = useCallback(
    async (userId: string, role: 'editor' | 'viewer') => {
      if (!listId) return;
      try {
        const updated = await api.updateListMember(listId, userId, role);
        setMembers((prev) => prev.map((m) => (m.userId === userId ? { ...m, role: updated.role } : m)));
        toast('Role updated', { variant: 'success' });
      } catch (err) {
        toast('Failed to update role', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [listId, toast]
  );

  const removeMember = useCallback(
    async (userId: string) => {
      if (!listId) return;
      try {
        await api.removeListMember(listId, userId);
        setMembers((prev) => prev.filter((m) => m.userId !== userId));
        toast('Member removed');
      } catch (err) {
        toast('Failed to remove member', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [listId, toast]
  );

  return { members, loading, error, refresh, addMember, updateMemberRole, removeMember };
}
