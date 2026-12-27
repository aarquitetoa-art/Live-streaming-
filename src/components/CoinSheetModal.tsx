import { useState } from 'react';
import { Coins, X } from 'lucide-react';
import { TRANSLATIONS, formatLocalizedCurrency } from '../i18n/translations.ts';
import { purchaseCoinPack } from '../lib/firestoreService.ts';
import {
  COIN_PACKS,
  type CoinPack,
  type SupportedLocale,
} from '../shared/catalog.ts';

interface CoinSheetModalProps {
  open: boolean;
  locale: SupportedLocale;
  uid: string | null;
  currentBalance: number;
  onClose: () => void;
  onBalanceUpdated: (deltaCoins: number) => void;
  onRequireAuth: () => void;
}

export function CoinSheetModal({
  open,
  locale,
  uid,
  currentBalance,
  onClose,
  onBalanceUpdated,
  onRequireAuth,
}: CoinSheetModalProps) {
  const t = TRANSLATIONS[locale];
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const handleBuy = async (pack: CoinPack) => {
    if (!uid) {
      onRequireAuth();
      return;
    }
    setPurchasingId(pack.id);
    setFeedback(null);
    const idempotencyKey = `buy_${uid.slice(0, 8)}_${Date.now().toString(36)}`;
    try {
      const added = await purchaseCoinPack(uid, pack, idempotencyKey);
      if (added > 0) {
        onBalanceUpdated(added);
        setFeedback(`+${added.toLocaleString()} moedas adicionadas à sua carteira!`);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao processar recarga.');
    } finally {
      setPurchasingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#0F1820] border-t sm:border border-white/15 overflow-hidden shadow-2xl"
      >
        {/* Subtle warm-amber top tint echoing the coin store sheet */}
        <div className="bg-gradient-to-b from-amber-500/15 to-transparent px-5 pt-5 pb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">{t.getTokensTitle}</h2>
            <p className="text-xs text-[#8FA5B5] flex items-center gap-1.5 mt-0.5">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-mono-tabular text-amber-300 font-semibold">
                {currentBalance.toLocaleString()}
              </span>
              <span>disponíveis</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pb-6 pt-2 space-y-4">
          {feedback && (
            <div className="rounded-xl bg-teal-400/15 border border-teal-400/35 px-3.5 py-2 text-xs text-teal-200">
              {feedback}
            </div>
          )}

          {/* 3x2 Coin Pack Grid */}
          <div className="grid grid-cols-3 gap-2.5">
            {COIN_PACKS.map((pack) => {
              const isBusy = purchasingId === pack.id;
              return (
                <div
                  key={pack.id}
                  className={`relative rounded-2xl p-2.5 pt-4 flex flex-col items-center justify-between gap-2.5 border transition-colors ${
                    pack.popular
                      ? 'bg-[#15222D] border-teal-400/60 shadow-lg shadow-teal-500/10'
                      : 'bg-[#111C26] border-white/10 hover:border-white/20'
                  }`}
                >
                  {pack.popular && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-orange-600 text-[10px] font-bold text-white whitespace-nowrap shadow">
                      Popular
                    </span>
                  )}

                  <div className="flex flex-col items-center gap-1">
                    <div className="h-9 w-9 rounded-full bg-amber-400/15 border border-amber-400/35 flex items-center justify-center">
                      <Coins className="w-5 h-5 text-amber-400" />
                    </div>
                    <span className="font-mono-tabular text-base font-bold text-white">
                      {pack.coins.toLocaleString()}
                    </span>
                    {pack.discountLabel ? (
                      <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-[10px] font-semibold text-orange-300">
                        {pack.discountLabel}
                      </span>
                    ) : (
                      <span className="h-4" />
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleBuy(pack)}
                    className="w-full py-1.5 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-[11px] font-bold text-[#041214] font-mono-tabular transition-all disabled:opacity-50 whitespace-nowrap"
                  >
                    {isBusy ? '...' : formatLocalizedCurrency(pack.priceUsdCents, locale)}
                  </button>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-center text-[#8FA5B5]">
            Recarga protegida com idempotência · repasse de 70% ao criador
          </p>
        </div>
      </div>
    </div>
  );
}
