import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Users,
  Trash2,
  Ban,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Search,
  Database,
  Mail,
  Phone,
  ShieldAlert
} from 'lucide-react';
import {
  auth,
  ADMIN_EMAIL,
  FIREBASE_CONSOLE_DATA_URL,
  RegisteredUserRecord,
  signInWithGooglePopup,
  fetchAllRegisteredUsers,
  setUserBlockedStatus,
  deleteUserAndRevokeAccess
} from '../services/firebaseClient';
import { GoogleLogoSvg } from './BrandSvgIcons';
import { soundEngine } from '../utils/soundEffects';

interface AdminUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AdminUsersModal: React.FC<AdminUsersModalProps> = ({ isOpen, onClose }) => {
  const [users, setUsers] = useState<RegisteredUserRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [isAdminAuthed, setIsAdminAuthed] = useState<boolean>(
    auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL && Boolean(auth.currentUser?.emailVerified)
  );
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    const current = auth.currentUser;
    const isAdmin =
      Boolean(current) &&
      current?.email?.toLowerCase() === ADMIN_EMAIL &&
      current?.emailVerified === true;
    setIsAdminAuthed(isAdmin);
    if (!isAdmin || !current) return;

    setLoading(true);
    setErrorMsg('');
    try {
      const firestoreUsers = await fetchAllRegisteredUsers();
      const map = new Map<string, RegisteredUserRecord>();
      firestoreUsers.forEach((u) => map.set(u.uid, u));

      // Merge any backend API records authenticated with Firebase ID token
      try {
        const idToken = await current.getIdToken();
        const resp = await fetch('/api/users', {
          headers: { Authorization: `Bearer ${idToken}` }
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data.users)) {
            data.users.forEach((bu: {
              id: string;
              name: string;
              email: string;
              phone: string;
              authProvider?: 'google' | 'email_sms';
              status?: 'active' | 'blocked';
            }) => {
              if (!map.has(bu.id)) {
                map.set(bu.id, {
                  uid: bu.id,
                  name: bu.name,
                  email: bu.email,
                  phone: bu.phone,
                  authProvider: bu.authProvider || 'email_sms',
                  role: 'driver',
                  status: bu.status || 'active'
                });
              }
            });
          }
        }
      } catch {
        // Non-blocking backend merge
      }

      setUsers(Array.from(map.values()));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudieron cargar los usuarios.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteUid(null);
    setActionMsg('');
    void loadUsers();
  }, [isOpen, loadUsers]);

  const handleAdminGoogleSignIn = async () => {
    soundEngine.unlock();
    setErrorMsg('');
    try {
      const user = await signInWithGooglePopup();
      if (user.email?.toLowerCase() !== ADMIN_EMAIL) {
        setErrorMsg(`Inicia sesión con la cuenta administradora (${ADMIN_EMAIL}).`);
        return;
      }
      await loadUsers();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.'
      );
    }
  };

  const handleToggleBlock = async (target: RegisteredUserRecord) => {
    soundEngine.unlock();
    const nextBlocked = target.status !== 'blocked';
    setErrorMsg('');
    try {
      await setUserBlockedStatus(target, nextBlocked);
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (idToken) {
          await fetch('/api/users', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`
            },
            body: JSON.stringify({
              id: target.uid,
              status: nextBlocked ? 'blocked' : 'active'
            })
          });
        }
      } catch {
        // Firestore update already completed
      }
      setActionMsg(
        nextBlocked
          ? `Acceso bloqueado para ${target.email}.`
          : `Acceso restaurado para ${target.email}.`
      );
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al actualizar estado.');
    }
  };

  const handleDeleteUser = async (target: RegisteredUserRecord) => {
    soundEngine.unlock();
    setErrorMsg('');
    try {
      await deleteUserAndRevokeAccess(target);
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (idToken) {
          await fetch(`/api/users?id=${encodeURIComponent(target.uid)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${idToken}` }
          });
        }
      } catch {
        // Firestore revocation already completed
      }
      setConfirmDeleteUid(null);
      setActionMsg(`Usuario ${target.email} eliminado y acceso revocado.`);
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al eliminar usuario.');
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q)
    );
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-2xl bg-white dark:bg-[#0b0f19] rounded-3xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
          >
            {/* Header matching App Menu Gradient */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#FF3700] via-[#FF6A00] to-[#FFAE00] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-black/20 border border-white/25 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black tracking-tight truncate">
                    Gestión de Usuarios · Base de Datos
                  </h3>
                  <p className="text-[11px] text-white/85 truncate">
                    Emails, teléfonos y revocación de acceso en Firebase Firestore
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-black/20 hover:bg-black/30 text-white flex items-center justify-center border border-white/20 shrink-0 cursor-pointer"
                aria-label="Cerrar gestión de usuarios"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {/* Direct Link to Free Firebase Web Console */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Consola Web Gratuita (Firebase Firestore)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    También puedes ver o borrar personas directamente desde Google Firebase Console.
                  </p>
                </div>
                <a
                  href={FIREBASE_CONSOLE_DATA_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 hover:opacity-90 transition"
                >
                  <span>Abrir Firebase</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {!isAdminAuthed ? (
                <div className="py-8 px-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-center space-y-3">
                  <ShieldAlert className="w-9 h-9 text-[#FF6A00] mx-auto" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Autentica tu cuenta Administradora
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Para leer o eliminar registros reales en Firestore, inicia sesión con{' '}
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {ADMIN_EMAIL}
                    </span>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={handleAdminGoogleSignIn}
                    className="h-11 px-5 rounded-xl bg-white dark:bg-white/10 border border-slate-300 dark:border-white/20 text-slate-900 dark:text-white text-xs font-bold inline-flex items-center gap-2.5 shadow-sm hover:bg-slate-50 dark:hover:bg-white/15 transition cursor-pointer"
                  >
                    <GoogleLogoSvg className="w-4 h-4" />
                    <span>Continuar con Google Admin</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Search & Refresh Toolbar */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Buscar por nombre, email o teléfono..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full h-10 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 pl-9 pr-3 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#FF6A00] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadUsers()}
                      disabled={loading}
                      className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      <span>Actualizar</span>
                    </button>
                  </div>

                  {actionMsg && (
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{actionMsg}</span>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                      {errorMsg}
                    </div>
                  )}

                  {/* Registered Users List */}
                  {loading ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Cargando registros de Firestore...
                    </div>
                  ) : filtered.length === 0 ? (
                    <div className="py-10 text-center space-y-2 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                      <Users className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        No hay usuarios registrados que coincidan.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filtered.map((u) => {
                        const isSelfAdmin = u.email.toLowerCase() === ADMIN_EMAIL;
                        return (
                          <div
                            key={u.uid}
                            className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {u.name}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                    u.status === 'blocked'
                                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {u.status === 'blocked' ? 'Bloqueado' : 'Activo'}
                                </span>
                                <span className="text-[10px] text-slate-400 font-medium">
                                  · {u.authProvider === 'google' ? 'Google' : 'Email + SMS'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                                <span className="inline-flex items-center gap-1 truncate">
                                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="truncate">{u.email}</span>
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{u.phone}</span>
                                </span>
                              </div>
                            </div>

                            {!isSelfAdmin && (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleBlock(u)}
                                  className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                                    u.status === 'blocked'
                                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                      : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>{u.status === 'blocked' ? 'Reactivar' : 'Bloquear'}</span>
                                </button>

                                {confirmDeleteUid === u.uid ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteUser(u)}
                                    className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                                  >
                                    <span>Confirmar</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUid(u.uid)}
                                    className="h-9 px-3 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Eliminar</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
