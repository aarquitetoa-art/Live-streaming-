import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle,
  Download,
  FileCode2,
  Flag,
  Radio,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { TRANSLATIONS, formatLocalizedCurrency, formatLocalizedTime } from '../i18n/translations.ts';
import {
  adminResolveReport,
  adminUpdateRoomStatus,
  adminUpdateUserAccount,
  fetchAdminDashboardData,
  type AuditLogRecord,
  type LiveRoom,
  type ReportRecord,
  type UserProfile,
  type WalletTransactionRecord,
} from '../lib/firestoreService.ts';
import type { SupportedLocale } from '../shared/catalog.ts';

interface AdminConsoleViewProps {
  locale: SupportedLocale;
  actor: { uid: string; email: string };
  onRoomsChanged: () => void;
}

type AdminTab = 'rooms' | 'users' | 'reports' | 'finance' | 'audit' | 'blueprints';

export function AdminConsoleView({
  locale,
  actor,
  onRoomsChanged,
}: AdminConsoleViewProps) {
  const t = TRANSLATIONS[locale];
  const [tab, setTab] = useState<AdminTab>('rooms');
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [blueprintMeta, setBlueprintMeta] = useState<{
    platforms: string[];
    backend: string;
    infrastructure: string[];
    paths: string[];
  } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const data = await fetchAdminDashboardData();
      setUsers(data.users);
      setRooms(data.rooms);
      setReports(data.reports);
      setTransactions(data.transactions);
      setAuditLogs(data.auditLogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    fetch('/api/blueprints/summary')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setBlueprintMeta(d);
      })
      .catch(() => {});
  }, []);

  const handleRoomStatus = async (roomId: string, status: 'live' | 'ended' | 'suspended') => {
    await adminUpdateRoomStatus(actor, roomId, status);
    await loadAll();
    onRoomsChanged();
  };

  const handleUserModeration = async (
    target: UserProfile,
    patch: { role: UserProfile['role']; status: UserProfile['status']; isVerified: boolean },
  ) => {
    await adminUpdateUserAccount(actor, target.uid, patch);
    await loadAll();
  };

  const handleReportStatus = async (
    reportId: string,
    status: 'reviewing' | 'resolved' | 'dismissed',
  ) => {
    await adminResolveReport(actor, reportId, status);
    await loadAll();
  };

  const handleExportCsv = () => {
    const header = 'id,userId,counterpartyId,roomId,type,amountCoins,amountCents,status\n';
    const body = transactions
      .map(
        (tx) =>
          `${tx.id},${tx.userId},${tx.counterpartyId},${tx.roomId},${tx.type},${tx.amountCoins},${tx.amountCents},${tx.status}`,
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orbis-live-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeLiveCount = rooms.filter((r) => r.status === 'live').length;
  const openReportsCount = reports.filter((r) => r.status === 'open' || r.status === 'reviewing').length;
  const totalCoinVolume = transactions.reduce((sum, tx) => sum + tx.amountCoins, 0);

  return (
    <div className="space-y-6 pb-24 lg:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">{t.adminTitle}</h1>
          <p className="text-sm text-slate-400">
            Moderação de lives, usuários, denúncias, controle financeiro e trilha de auditoria.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="min-h-[42px] px-4 py-2 rounded-full bg-[#0F1820] hover:bg-white/10 border border-white/10 text-sm font-medium text-white flex items-center gap-2 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-4 h-4 text-teal-300" />
          <span>Exportar Relatório CSV</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-[#8FA5B5] flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-orange-400" />
            <span>Lives Ativas</span>
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-white">{activeLiveCount}</p>
        </div>
        <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-[#8FA5B5] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-teal-300" />
            <span>Usuários Registrados</span>
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-white">{users.length}</p>
        </div>
        <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-[#8FA5B5] flex items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 text-amber-400" />
            <span>Denúncias Pendentes</span>
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-white">{openReportsCount}</p>
        </div>
        <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-4 space-y-1">
          <p className="text-xs text-[#8FA5B5] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-300" />
            <span>Volume em Moedas</span>
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-white">
            {totalCoinVolume.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Console Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['rooms', 'Moderação de Lives'],
            ['users', 'Usuários e Funções'],
            ['reports', 'Denúncias'],
            ['finance', 'Financeiro'],
            ['audit', 'Auditoria'],
            ['blueprints', 'Estrutura KMP / Spring'],
          ] as [AdminTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[40px] px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === key
                ? 'bg-gradient-to-r from-teal-400 to-cyan-400 text-[#041214] font-semibold'
                : 'bg-[#0F1820] text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-3xl bg-[#0F1820] border border-white/10 overflow-hidden">
        {loading ? (
          <div className="p-8 text-sm text-slate-400">Carregando dados administrativos...</div>
        ) : tab === 'rooms' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-4">Sala / Título</th>
                  <th className="py-3 px-4">Anfitrião</th>
                  <th className="py-3 px-4">Região</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rooms.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-medium text-white">{r.title}</td>
                    <td className="py-3 px-4 text-slate-300">{r.hostName}</td>
                    <td className="py-3 px-4 text-slate-400">
                      {r.country} · {r.language.toUpperCase()}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-200">
                      {r.status}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {r.status === 'live' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRoomStatus(r.id, 'ended')}
                            className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white"
                          >
                            Encerrar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoomStatus(r.id, 'suspended')}
                            className="px-3 py-1 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 text-xs text-rose-200"
                          >
                            Suspender
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRoomStatus(r.id, 'live')}
                          className="px-3 py-1 rounded-full bg-teal-400/20 hover:bg-teal-400/35 text-xs text-teal-200"
                        >
                          Reativar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'users' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-4">Criador</th>
                  <th className="py-3 px-4">Função</th>
                  <th className="py-3 px-4">Verificado</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Controles</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4">
                      <p className="font-medium text-white">{u.displayName}</p>
                      <p className="text-xs text-slate-400">@{u.username}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{u.role}</td>
                    <td className="py-3 px-4 text-slate-300">
                      {u.isVerified ? 'Sim' : 'Não'}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{u.status}</td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleUserModeration(u, {
                            role: u.role,
                            status: u.status,
                            isVerified: !u.isVerified,
                          })
                        }
                        className="px-3 py-1 rounded-full bg-teal-400/20 hover:bg-teal-400/35 text-xs text-teal-200"
                      >
                        {u.isVerified ? 'Remover Selo' : 'Verificar'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUserModeration(u, {
                            role: u.role,
                            status: u.status === 'active' ? 'suspended' : 'active',
                            isVerified: u.isVerified,
                          })
                        }
                        className="px-3 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 text-xs text-rose-200"
                      >
                        {u.status === 'active' ? 'Suspender' : 'Reativar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'reports' ? (
          <div className="divide-y divide-white/8">
            {reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Nenhuma denúncia na fila.
              </div>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-400" />
                      <span>
                        {rep.reason} · Status: {rep.status}
                      </span>
                    </p>
                    <p className="text-xs text-slate-300">{rep.details}</p>
                    <p className="text-[11px] font-mono-tabular text-slate-500">
                      Sala: {rep.roomId} · Alvo: {rep.targetUserId}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReportStatus(rep.id, 'resolved')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 text-xs text-emerald-200 flex items-center gap-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Resolver</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportStatus(rep.id, 'dismissed')}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-slate-200"
                    >
                      Arquivar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : tab === 'finance' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs text-slate-400">
                <tr>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Tipo</th>
                  <th className="py-3 px-4">Usuário</th>
                  <th className="py-3 px-4 text-right">Moedas</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-400">{tx.id}</td>
                    <td className="py-3 px-4 text-white">{tx.type}</td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-300">{tx.userId}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-white">
                      {tx.amountCoins}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                      {formatLocalizedCurrency(tx.amountCents, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'audit' ? (
          <div className="divide-y divide-white/8">
            {auditLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Nenhum evento de auditoria registrado ainda.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-white">
                      {log.action} · {log.entityType} ({log.entityId})
                    </p>
                    <p className="text-xs text-slate-400">
                      {log.actorEmail} — {log.details}
                    </p>
                  </div>
                  <span className="text-xs font-mono-tabular text-slate-500 whitespace-nowrap">
                    {log.createdAt ? formatLocalizedTime(log.createdAt.toDate(), locale) : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-white font-display font-semibold">
              <FileCode2 className="w-5 h-5 text-teal-300" />
              <span>Estrutura Multiplataforma & Infraestrutura (Repositório)</span>
            </div>
            {blueprintMeta ? (
              <div className="space-y-4 text-sm text-slate-300">
                <div>
                  <p className="text-xs font-semibold text-[#8FA5B5] mb-1">Plataformas Alvo</p>
                  <p>{blueprintMeta.platforms.join(' · ')}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#8FA5B5] mb-1">Backend Corporativo</p>
                  <p>{blueprintMeta.backend}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#8FA5B5] mb-1">Módulos Gerados no Projeto</p>
                  <ul className="space-y-1 font-mono-tabular text-xs text-teal-300">
                    {blueprintMeta.paths.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400">Carregando metadados dos módulos...</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
