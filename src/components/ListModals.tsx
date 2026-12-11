import React, { useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { useApiMode } from '../hooks/useApiMode';
import { useAuth } from '../hooks/useAuth';
import { useListMembers } from '../hooks/useLists';
import { getErrorMessage } from '../lib/api';
import type { List } from '../lib/types';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Dialog, DialogContent } from './ui/Dialog';
import { ErrorState } from './ui/ErrorState';
import { Input } from './ui/Input';
import { Select, type SelectOption } from './ui/Select';

const ROLE_OPTIONS: SelectOption[] = [
  { value: 'editor', label: 'Editor' },
  { value: 'viewer', label: 'Viewer' },
];

interface CreateListModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: { name: string }) => Promise<unknown>;
}

export function CreateListModal({ open, onOpenChange, onCreate }: CreateListModalProps) {
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    try {
      setSubmitting(true);
      await onCreate({ name: name.trim() });
      setName('');
      onOpenChange(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create list'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent title="New List" description="Group related tasks and invite collaborators.">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="list-name" className="mb-1 block text-xs font-medium text-ink-secondary">
              List Name
            </label>
            <Input
              id="list-name"
              autoFocus
              required
              placeholder="e.g. Sprint 4, Personal, Q1 Release"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {error && (
            <p
              role="alert"
              className="break-words rounded-lg border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting ? 'Creating...' : 'Create List'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ManageMembersModalProps {
  list: List | null;
  onClose: () => void;
  onDeleteList: (listId: string) => Promise<void>;
}

export function ManageMembersModal({ list, onClose, onDeleteList }: ManageMembersModalProps) {
  const { isMock } = useApiMode();
  const { user } = useAuth();
  const {
    members,
    error: membersError,
    refresh,
    addMember,
    updateMemberRole,
    removeMember,
  } = useListMembers(list?.id ?? null);
  const [memberInput, setMemberInput] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [error, setError] = useState<string | null>(null);
  const isOwner = Boolean(list && (list.role === 'owner' || (!list.role && list.ownerId === user?.id)));

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = memberInput.trim();
    if (!trimmed) return;
    setError(null);
    try {
      if (isMock) {
        await addMember({ email: trimmed, role });
      } else {
        await addMember({ userId: trimmed });
      }
      setMemberInput('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Dialog open={Boolean(list)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={list ? `Manage "${list.name}"` : 'Manage List'}
        description={
          isMock
            ? 'Invite teammates by email or update their access level.'
            : 'Add teammates by their User ID (UUID).'
        }
      >
        <div className="space-y-4">
          <form onSubmit={handleAdd} className="flex gap-2">
            <Input
              type={isMock ? 'email' : 'text'}
              placeholder={isMock ? 'teammate@monotask.dev' : 'User ID (UUID)'}
              value={memberInput}
              onChange={(e) => setMemberInput(e.target.value)}
              className="flex-1"
            />
            {isMock && (
              <Select
                ariaLabel="Member role"
                className="w-[104px]"
                value={role}
                options={ROLE_OPTIONS}
                onValueChange={(v) => setRole(v as 'editor' | 'viewer')}
              />
            )}
            <Button type="submit" size="md">
              <UserPlus className="h-3.5 w-3.5" />
              Add
            </Button>
          </form>

          {error && (
            <p
              role="alert"
              className="break-words rounded-lg border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger"
            >
              {error}
            </p>
          )}

          {membersError ? (
            <ErrorState
              compact
              title="Could not load list members"
              error={membersError}
              onRetry={refresh}
            />
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line">
              {members.map((m) => (
                <div key={m.id} className="flex items-center justify-between px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">
                      {m.user?.username || m.user?.name || m.userId}
                    </p>
                    <p className="truncate text-xs text-ink-muted">{m.user?.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {m.role === 'owner' ? (
                      <Badge variant="solid">Owner</Badge>
                    ) : (
                      <>
                        <Select
                          ariaLabel="Change role"
                          className="h-7 w-[96px]"
                          value={m.role}
                          options={ROLE_OPTIONS}
                          onValueChange={(v) => updateMemberRole(m.userId, v as 'editor' | 'viewer')}
                        />
                        <button
                          type="button"
                          onClick={() => removeMember(m.userId)}
                          aria-label="Remove member"
                          className="rounded-md p-1 text-ink-muted transition-colors hover:text-status-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {list && isOwner && (
            <div className="flex items-center justify-between border-t border-line pt-3">
              <span className="text-xs text-ink-muted">Deleting keeps tasks in Inbox.</span>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  setError(null);
                  try {
                    await onDeleteList(list.id);
                    onClose();
                  } catch (err) {
                    setError(getErrorMessage(err));
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete List
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
