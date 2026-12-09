import React, { useCallback, useRef, useState } from 'react';
import { Cloud, CloudOff, Copy, Check, LogIn, LogOut, Users, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import type { WorkspaceMetadata } from '../../services/workspaceMappers';

interface CloudSyncModalProps {
  isConfigured: boolean;
  authReady: boolean;
  user: User | null;
  workspaceMeta: WorkspaceMetadata | null;
  memberCount: number;
  myRole: 'director' | 'pharmacist';
  cloudBusy: boolean;
  cloudError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateSharedGrid: (name: string) => Promise<void>;
  onJoinSharedGrid: (workspaceId: string, joinCode: string) => Promise<void>;
  onLeaveGrid: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isConfigured,
  authReady,
  user,
  workspaceMeta,
  memberCount,
  myRole,
  cloudBusy,
  cloudError,
  onSignIn,
  onSignOut,
  onCreateSharedGrid,
  onJoinSharedGrid,
  onLeaveGrid,
}) => {
  const [open, setOpen] = useState(false);
  const [gridName, setGridName] = useState('City Hospital Network');
  const [joinWsId, setJoinWsId] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeDialog = useCallback(() => setOpen(false), []);

  useDialogFocusTrap({
    open,
    dialogRef,
    triggerRef,
    initialFocusRef: closeBtnRef,
    onClose: closeDialog,
  });

  if (!isConfigured) return null;

  const copyInvite = async () => {
    if (!workspaceMeta) return;
    try {
      await navigator.clipboard.writeText(
        `Workspace ID: ${workspaceMeta.id}\nJoin Code: ${workspaceMeta.joinCode}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={
          workspaceMeta
            ? 'Live hospital sync is active — click to view team invite or switch'
            : user
              ? 'Signed in — click to start or join a shared hospital grid'
              : 'Sign in with Google to edit stock live with other hospital staff'
        }
        onClick={() => setOpen(true)}
        disabled={!authReady}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
          workspaceMeta
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : user
              ? 'bg-teal-50 border-teal-300 text-teal-900'
              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
        }`}
      >
        {workspaceMeta ? (
          <>
            <Cloud className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            <span className="hidden sm:inline">Live Sync ({memberCount})</span>
            <span className="sm:hidden">Synced</span>
          </>
        ) : user ? (
          <>
            <Users className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
            <span className="hidden sm:inline">Hospital Sync</span>
            <span className="sm:hidden">Sync</span>
          </>
        ) : (
          <>
            <LogIn className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
            <span className="hidden sm:inline">Staff Sign In</span>
            <span className="sm:hidden">Sign In</span>
          </>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Hospital Staff Login & Shared Cloud Sync"
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                {workspaceMeta ? (
                  <Cloud className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                ) : (
                  <CloudOff className="w-4 h-4 text-slate-500" aria-hidden="true" />
                )}
                Shared Hospital Sync
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeDialog}
                aria-label="Close hospital sync dialog"
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {cloudError && (
              <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-2.5">
                {cloudError}
              </div>
            )}

            {!user ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with your Google staff account so multiple hospitals or clinics can view and edit the exact same live medicine stock together.
                </p>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void onSignIn()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-md disabled:opacity-60 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  {cloudBusy ? 'Signing in...' : 'Sign in with Google'}
                </button>
              </div>
            ) : workspaceMeta ? (
              <div className="space-y-3">
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-950">{workspaceMeta.name}</span>
                    <span className="px-2 py-0.5 bg-white border border-emerald-300 rounded font-medium text-emerald-800 capitalize">
                      {myRole} · {memberCount} staff
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-700 break-all">
                    ID: {workspaceMeta.id}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-mono text-[11px] font-semibold text-teal-900">
                      Join Code: {workspaceMeta.joinCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyInvite()}
                      className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                      {copied ? 'Copied' : 'Copy Invite'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="truncate">{user.displayName || user.email}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onLeaveGrid}
                      className="px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      Local Mode
                    </button>
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" /> Sign Out
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-600 border-b border-slate-100 pb-2">
                  <span className="truncate font-medium text-slate-800">{user.displayName || user.email}</span>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" /> Sign Out
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void onCreateSharedGrid(gridName);
                  }}
                  className="space-y-2"
                >
                  <label htmlFor="create-grid-name" className="block text-xs font-semibold text-slate-800">
                    Start New Shared Hospital Grid
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="create-grid-name"
                      type="text"
                      value={gridName}
                      onChange={(e) => setGridName(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                      required
                    />
                    <button
                      type="submit"
                      disabled={cloudBusy}
                      className="px-3 py-1.5 bg-teal-700 text-white text-xs font-medium rounded-md hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                    >
                      Create
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void onJoinSharedGrid(joinWsId, joinCode);
                  }}
                  className="space-y-2 border-t border-slate-100 pt-3"
                >
                  <div className="text-xs font-semibold text-slate-800">Join Existing Hospital Grid</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      aria-label="Workspace ID"
                      placeholder="Workspace ID (WS-...)"
                      value={joinWsId}
                      onChange={(e) => setJoinWsId(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                      required
                    />
                    <input
                      type="text"
                      aria-label="Join Code"
                      placeholder="Code (PG-XXXXXX)"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md uppercase"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={cloudBusy}
                    className="w-full px-3 py-1.5 border border-slate-300 text-slate-800 text-xs font-medium rounded-md hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    Join Team Grid
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
