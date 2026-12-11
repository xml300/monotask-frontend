import { useCallback, useEffect, useState } from 'react';
import { api, getErrorMessage } from '../lib/api';
import type {
  ActivityLogEntry,
  Attachment,
  Comment,
  DependencySummary,
  Reminder,
  ReminderChannel,
  Subtask,
  TimeEntry,
  TodoDetailResponse,
} from '../lib/types';
import { useToast } from './useToast';

export interface TodoDetailErrors {
  detail: unknown;
  subtasks: unknown;
  dependencies: unknown;
  reminders: unknown;
  timeEntries: unknown;
  comments: unknown;
  activity: unknown;
  attachments: unknown;
}

const EMPTY_ERRORS: TodoDetailErrors = {
  detail: null,
  subtasks: null,
  dependencies: null,
  reminders: null,
  timeEntries: null,
  comments: null,
  activity: null,
  attachments: null,
};

export function useTodoDetail(todoId: string | null) {
  const [detail, setDetail] = useState<TodoDetailResponse | null>(null);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [dependencies, setDependencies] = useState<DependencySummary[]>([]);
  const [blocked, setBlocked] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [totalTrackedSeconds, setTotalTrackedSeconds] = useState(0);
  const [activeTimer, setActiveTimer] = useState<TimeEntry | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [activity, setActivity] = useState<ActivityLogEntry[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<TodoDetailErrors>(EMPTY_ERRORS);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const refresh = useCallback(async () => {
    if (!todoId) {
      setDetail(null);
      setSubtasks([]);
      setDependencies([]);
      setBlocked(false);
      setReminders([]);
      setTimeEntries([]);
      setTotalTrackedSeconds(0);
      setActiveTimer(null);
      setComments([]);
      setActivity([]);
      setAttachments([]);
      setErrors(EMPTY_ERRORS);
      return;
    }

    setLoading(true);
    setErrors(EMPTY_ERRORS);

    const [detailRes, subRes, depRes, remRes, teRes, comRes, actRes, attRes] =
      await Promise.allSettled([
        api.getTodo(todoId),
        api.getSubtasks(todoId),
        api.getDependencies(todoId),
        api.getReminders(todoId),
        api.getTimeEntries(todoId),
        api.getComments(todoId),
        api.getActivity(todoId),
        api.getAttachments(todoId),
      ]);

    const nextErrors: TodoDetailErrors = { ...EMPTY_ERRORS };

    if (detailRes.status === 'fulfilled') {
      setDetail(detailRes.value);
    } else {
      setDetail(null);
      nextErrors.detail = detailRes.reason;
      toast('Failed to load task details', {
        description: getErrorMessage(detailRes.reason),
        variant: 'danger',
      });
    }

    if (subRes.status === 'fulfilled') {
      setSubtasks(subRes.value.subtasks);
    } else if (detailRes.status === 'fulfilled' && Array.isArray(detailRes.value.subtasks)) {
      setSubtasks(detailRes.value.subtasks);
      nextErrors.subtasks = subRes.reason;
    } else {
      setSubtasks([]);
      nextErrors.subtasks = subRes.reason;
    }

    if (depRes.status === 'fulfilled') {
      setDependencies(depRes.value.dependencies);
      setBlocked(depRes.value.blocked);
    } else if (detailRes.status === 'fulfilled' && Array.isArray(detailRes.value.blockedBy)) {
      const fallback = detailRes.value.blockedBy.map((b) => ({
        id: b.id,
        title: b.title,
        completed: b.completed,
      }));
      setDependencies(fallback);
      setBlocked(fallback.some((b) => !b.completed));
      nextErrors.dependencies = depRes.reason;
    } else {
      setDependencies([]);
      setBlocked(false);
      nextErrors.dependencies = depRes.reason;
    }

    if (remRes.status === 'fulfilled') {
      setReminders(remRes.value);
    } else {
      setReminders([]);
      nextErrors.reminders = remRes.reason;
    }

    if (teRes.status === 'fulfilled') {
      const entries = teRes.value.entries;
      setTimeEntries(entries);
      setTotalTrackedSeconds(teRes.value.totalDurationSeconds);
      setActiveTimer(
        entries.find((e) => e.endedAt === null) ??
          (detailRes.status === 'fulfilled' ? detailRes.value.activeTimer : null)
      );
    } else {
      setTimeEntries([]);
      setTotalTrackedSeconds(
        detailRes.status === 'fulfilled' ? detailRes.value.totalTrackedSeconds : 0
      );
      setActiveTimer(detailRes.status === 'fulfilled' ? detailRes.value.activeTimer : null);
      nextErrors.timeEntries = teRes.reason;
    }

    if (comRes.status === 'fulfilled') {
      setComments(comRes.value);
    } else {
      setComments([]);
      nextErrors.comments = comRes.reason;
    }

    if (actRes.status === 'fulfilled') {
      setActivity(actRes.value);
    } else {
      setActivity([]);
      nextErrors.activity = actRes.reason;
    }

    if (attRes.status === 'fulfilled') {
      setAttachments(attRes.value);
    } else {
      setAttachments([]);
      nextErrors.attachments = attRes.reason;
    }

    setErrors(nextErrors);
    setLoading(false);
  }, [todoId, toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addSubtask = useCallback(
    async (title: string) => {
      if (!todoId || !title.trim()) return;
      try {
        await api.createSubtask(todoId, title);
        await refresh();
      } catch (err) {
        toast('Failed to add subtask', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [todoId, refresh, toast]
  );

  const toggleSubtask = useCallback(
    async (subtaskId: string, completed: boolean) => {
      if (!todoId) return;
      try {
        await api.updateSubtask(todoId, subtaskId, { completed });
        await refresh();
      } catch (err) {
        toast('Failed to update subtask', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [todoId, refresh, toast]
  );

  const deleteSubtask = useCallback(
    async (subtaskId: string) => {
      if (!todoId) return;
      try {
        await api.deleteSubtask(todoId, subtaskId);
        await refresh();
      } catch (err) {
        toast('Failed to delete subtask', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [todoId, refresh, toast]
  );

  const addDependency = useCallback(
    async (dependsOnTodoId: string) => {
      if (!todoId) return;
      try {
        await api.addDependency(todoId, dependsOnTodoId);
        await refresh();
        toast('Dependency added', { variant: 'success' });
      } catch (err) {
        toast('Cannot add dependency', { description: getErrorMessage(err), variant: 'warning' });
      }
    },
    [todoId, refresh, toast]
  );

  const removeDependency = useCallback(
    async (dependsOnId: string) => {
      if (!todoId) return;
      try {
        await api.removeDependency(todoId, dependsOnId);
        await refresh();
        toast('Dependency removed');
      } catch (err) {
        toast('Failed to remove dependency', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
      }
    },
    [todoId, refresh, toast]
  );

  const addReminder = useCallback(
    async (remindAt: string, channel: ReminderChannel) => {
      if (!todoId) return;
      try {
        await api.createReminder(todoId, { remindAt, channel });
        await refresh();
        toast('Reminder scheduled', { variant: 'success' });
      } catch (err) {
        toast('Failed to schedule reminder', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
      }
    },
    [todoId, refresh, toast]
  );

  const deleteReminder = useCallback(
    async (reminderId: string) => {
      if (!todoId) return;
      try {
        await api.deleteReminder(todoId, reminderId);
        await refresh();
        toast('Reminder removed');
      } catch (err) {
        toast('Failed to delete reminder', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
      }
    },
    [todoId, refresh, toast]
  );

  const startTimer = useCallback(
    async (note?: string) => {
      if (!todoId) return;
      try {
        await api.startTimer(todoId, note);
        await refresh();
        toast('Timer started', { variant: 'success' });
      } catch (err) {
        toast('Failed to start timer', { description: getErrorMessage(err), variant: 'warning' });
      }
    },
    [todoId, refresh, toast]
  );

  const stopTimer = useCallback(
    async (note?: string) => {
      if (!todoId) return;
      try {
        await api.stopTimer(todoId, note);
        await refresh();
        toast('Timer stopped & logged', { variant: 'success' });
      } catch (err) {
        toast('Failed to stop timer', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [todoId, refresh, toast]
  );

  const logTimeEntry = useCallback(
    async (startedAt: string, endedAt: string, note?: string) => {
      if (!todoId) return;
      try {
        await api.createTimeEntry(todoId, { startedAt, endedAt, note });
        await refresh();
        toast('Time entry logged', { variant: 'success' });
      } catch (err) {
        toast('Invalid time entry', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [todoId, refresh, toast]
  );

  const deleteTimeEntry = useCallback(
    async (entryId: string) => {
      if (!todoId) return;
      try {
        await api.deleteTimeEntry(todoId, entryId);
        await refresh();
      } catch (err) {
        toast('Failed to delete time entry', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
      }
    },
    [todoId, refresh, toast]
  );

  const addComment = useCallback(
    async (body: string) => {
      if (!todoId || !body.trim()) return;
      try {
        await api.createComment(todoId, body);
        await refresh();
      } catch (err) {
        toast('Failed to add comment', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [todoId, refresh, toast]
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!todoId) return;
      try {
        await api.deleteComment(todoId, commentId);
        await refresh();
      } catch (err) {
        toast('Failed to delete comment', { description: getErrorMessage(err), variant: 'danger' });
      }
    },
    [todoId, refresh, toast]
  );

  const uploadAttachment = useCallback(
    async (file: File) => {
      if (!todoId) return;
      try {
        await api.uploadAttachment(todoId, file);
        await refresh();
        toast('Attachment uploaded', { description: file.name, variant: 'success' });
      } catch (err) {
        toast('Failed to upload attachment', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
      }
    },
    [todoId, refresh, toast]
  );

  const downloadAttachment = useCallback(
    async (attachmentId: string, fileName?: string) => {
      if (!todoId) return;
      try {
        await api.downloadAttachment(todoId, attachmentId, fileName);
      } catch (err) {
        toast('Failed to download attachment', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
      }
    },
    [todoId, toast]
  );

  const deleteAttachment = useCallback(
    async (attachmentId: string) => {
      if (!todoId) return;
      try {
        await api.deleteAttachment(todoId, attachmentId);
        await refresh();
        toast('Attachment deleted');
      } catch (err) {
        toast('Failed to delete attachment', {
          description: getErrorMessage(err),
          variant: 'danger',
        });
      }
    },
    [todoId, refresh, toast]
  );

  return {
    detail,
    subtasks,
    dependencies,
    blocked,
    reminders,
    timeEntries,
    totalTrackedSeconds,
    activeTimer,
    comments,
    activity,
    attachments,
    errors,
    loading,
    refresh,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    addDependency,
    removeDependency,
    addReminder,
    deleteReminder,
    startTimer,
    stopTimer,
    logTimeEntry,
    deleteTimeEntry,
    addComment,
    deleteComment,
    uploadAttachment,
    downloadAttachment,
    deleteAttachment,
  };
}
