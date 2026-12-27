import { useEffect, useState } from 'react';
import { Coins, CreditCard, Gift, ShieldCheck, TrendingUp } from 'lucide-react';
import {
  TRANSLATIONS,
  formatLocalizedCurrency,
  formatLocalizedTime,
} from '../i18n/translations.ts';
import {
  fetchWalletTransactions,
  purchaseCoinPack,
  type UserPrivateAccount,
  type WalletTransactionRecord,
} from '../lib/firestoreService.ts';
import {
  COIN_PACKS,
  GIFT_CATALOG,
  type CoinPack,
  type SupportedLocale,
} from '../shared/catalog.ts';

interface WalletViewProps {
  locale: SupportedLocale;
  uid: string;
  privateAccount: UserPrivateAccount;
  onBalanceUpdated: (deltaCoins: number) => void;
}

export function WalletView({
  locale,
  uid,
  privateAccount,
  onBalanceUpdated,
}: WalletViewProps) {
  const t = TRANSLATIONS[locale];
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasingPackId, setPurchasingPackId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchWalletTransactions(uid)
      .then((rows) => {
        if (active) setTransactions(rows);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  const handleBuyPack = async (pack: CoinPack) => {
    setPurchasingPackId(pack.id);
    setFeedback(null);
    const idempotencyKey = `buy_${uid.slice(0, 8)}_${Date.now().toString(36)}`;
    try {
      const added = await purchaseCoinPack(uid, pack, idempotencyKey);
      if (added > 0) {
        onBalanceUpdated(added);
        setFeedback(`+${added.toLocaleString()} moedas adicionadas com registro auditável.`);
        const updatedRows = await fetchWalletTransactions(uid);
        setTransactions(updatedRows);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao processar compra.');
    } finally {
      setPurchasingPackId(null);
    }
  };

  return (
    <div className="space-y-8 pb-24 lg:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">{t.walletTitle}</h1>
          <p className="text-sm text-slate-400">
            Registro contábil protegido com chave de idempotência e regra de repasse 70/30.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300 bg-[#0F1820] border border-white/10 px-3.5 py-2 rounded-full">
          <ShieldCheck className="w-4 h-4 text-teal-300" />
          <span>Proteção antifraude ativa</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#8FA5B5]">
            <span>{t.coinBalance}</span>
            <Coins className="w-4 h-4 text-teal-300" />
          </div>
          <p className="font-mono-tabular text-3xl font-bold text-white">
            {privateAccount.coinBalance.toLocaleString()}
          </p>
          <p className="text-xs text-[#8FA5B5]">Moedas disponíveis para presentes</p>
        </div>

        <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#8FA5B5]">
            <span>{t.creatorEarnings}</span>
            <TrendingUp className="w-4 h-4 text-cyan-300" />
          </div>
          <p className="font-mono-tabular text-3xl font-bold text-white">
            {formatLocalizedCurrency(privateAccount.creatorEarningsCents, locale)}
          </p>
          <p className="text-xs text-[#8FA5B5]">70% líquido sobre presentes recebidos</p>
        </div>

        <div className="rounded-3xl bg-[#0F1820] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#8FA5B5]">
            <span>Presentes no Catálogo</span>
            <Gift className="w-4 h-4 text-orange-400" />
          </div>
          <p className="font-mono-tabular text-3xl font-bold text-white">
            {GIFT_CATALOG.length}
          </p>
          <p className="text-xs text-[#8FA5B5]">De 10 a 1.000 moedas com animação</p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-teal-400/15 border border-teal-400/30 px-4 py-3 text-sm text-teal-200">
          {feedback}
        </div>
      )}

      {/* Coin Packs */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">{t.buyCoins}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {COIN_PACKS.map((pack) => (
            <div
              key={pack.id}
              className="rounded-3xl bg-[#0F1820] border border-white/10 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <p className="font-mono-tabular text-2xl font-bold text-white">
                  {pack.coins.toLocaleString()}
                </p>
                <p className="text-xs text-teal-300">
                  {pack.bonusCoins > 0 ? `+${pack.bonusCoins} bônus incluídos` : 'Pacote inicial'}
                </p>
              </div>
              <button
                type="button"
                disabled={purchasingPackId === pack.id}
                onClick={() => handleBuyPack(pack)}
                className="w-full min-h-[42px] px-4 py-2 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-sm font-semibold text-[#041214] flex items-center justify-center gap-2 transition-all disabled:opacity-50 whitespace-nowrap"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {purchasingPackId === pack.id
                    ? 'Processando...'
                    : formatLocalizedCurrency(pack.priceUsdCents, locale)}
                </span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Transactions Ledger */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-white">{t.transactions}</h2>
        <div className="rounded-3xl bg-[#0F1820] border border-white/10 overflow-hidden">
          {loading ? (
            <div className="p-6 text-sm text-slate-400">Carregando histórico...</div>
          ) : transactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Nenhuma movimentação registrada ainda. Adquira um pacote de moedas ou envie um presente em uma live.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">Tipo</th>
                    <th className="py-3 px-4 font-medium">Referência</th>
                    <th className="py-3 px-4 font-medium text-right">Moedas</th>
                    <th className="py-3 px-4 font-medium text-right">Valor</th>
                    <th className="py-3 px-4 font-medium text-right">Data</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 text-slate-200 font-medium">{tx.type}</td>
                      <td className="py-3 px-4 text-slate-400 font-mono-tabular text-xs">
                        {tx.giftSlug || tx.roomId}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-white">
                        {tx.type === 'gift_sent' ? `-${tx.amountCoins}` : `+${tx.amountCoins}`}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                        {formatLocalizedCurrency(tx.amountCents, locale)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-slate-400">
                        {tx.createdAt ? formatLocalizedTime(tx.createdAt.toDate(), locale) : 'Agora'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
