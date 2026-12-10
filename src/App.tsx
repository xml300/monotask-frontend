import { useState } from 'react';
import { ApiModeProvider, useApiMode } from './hooks/useApiMode';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useLists } from './hooks/useLists';
import { ToastProvider, useToast } from './hooks/useToast';
import { AppLayout, type NavSection } from './layouts/AppLayout';
import { api, getErrorMessage } from './lib/api';
import type { CreateTodoInput, List } from './lib/types';
import { CreateTodoModal } from './components/CreateTodoModal';
import { CreateListModal, ManageMembersModal } from './components/ListModals';
import { AuthPage } from './pages/AuthPage';
import { StatsPage } from './pages/StatsPage';
import { TasksPage } from './pages/TasksPage';

function WorkspaceShell() {
  const { mode } = useApiMode();
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const {
    lists,
    error: listsError,
    refresh: refreshLists,
    createList,
    deleteList,
  } = useLists(Boolean(user));
  const [activeNav, setActiveNav] = useState<NavSection>({ type: 'view', view: 'all' });
  const [newTodoOpen, setNewTodoOpen] = useState(false);
  const [newListOpen, setNewListOpen] = useState(false);
  const [managingList, setManagingList] = useState<List | null>(null);
  const [tasksKey, setTasksKey] = useState(0);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface text-xs font-mono text-ink-muted">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const activeList =
    activeNav.type === 'list' ? lists.find((l) => l.id === activeNav.listId) : undefined;

  const handleCreateTodo = async (input: CreateTodoInput) => {
    try {
      const created = await api.createTodo(input);
      setTasksKey((k) => k + 1);
      refreshLists();
      toast('Task created', { description: created.title, variant: 'success' });
    } catch (err) {
      toast('Failed to create task', { description: getErrorMessage(err), variant: 'danger' });
      throw err;
    }
  };

  return (
    <AppLayout
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      lists={lists}
      listsError={listsError}
      onRetryLists={refreshLists}
      onOpenNewTodo={() => setNewTodoOpen(true)}
      onOpenNewList={() => setNewListOpen(true)}
      onManageListMembers={(l) => setManagingList(l)}
    >
      {activeNav.type === 'stats' ? (
        <StatsPage key={`stats-${mode}`} />
      ) : (
        <TasksPage
          key={`${mode}-${JSON.stringify(activeNav)}-${tasksKey}`}
          viewMode={activeNav.type === 'list' ? 'list' : activeNav.view}
          activeList={activeList}
          lists={lists}
          onOpenNewTodo={() => setNewTodoOpen(true)}
          onManageListMembers={(l) => setManagingList(l)}
          onTodosMutated={refreshLists}
        />
      )}

      <CreateTodoModal
        open={newTodoOpen}
        onOpenChange={setNewTodoOpen}
        lists={lists}
        defaultListId={activeList?.id ?? null}
        onSubmit={handleCreateTodo}
      />

      <CreateListModal
        open={newListOpen}
        onOpenChange={setNewListOpen}
        onCreate={createList}
      />

      <ManageMembersModal
        list={managingList}
        onClose={() => setManagingList(null)}
        onDeleteList={async (listId) => {
          await deleteList(listId, false);
          if (activeNav.type === 'list' && activeNav.listId === listId) {
            setActiveNav({ type: 'view', view: 'all' });
          }
        }}
      />
    </AppLayout>
  );
}

function ModeKeyedWorkspace() {
  const { mode } = useApiMode();
  return <WorkspaceShell key={mode} />;
}

export default function App() {
  return (
    <ToastProvider>
      <ApiModeProvider>
        <AuthProvider>
          <ModeKeyedWorkspace />
        </AuthProvider>
      </ApiModeProvider>
    </ToastProvider>
  );
}
