import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'pill' | 'menu-row';
}

export function PWAInstallButton({ variant = 'pill' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'menu-row' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-teal-400/10 transition-colors"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-teal-200">
            <Smartphone className="w-5 h-5 text-teal-300" />
            <span>Instalar app no celular</span>
          </span>
          <Download className="w-4 h-4 text-teal-300" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="h-9 px-3 rounded-full bg-[#15222D] hover:bg-[#1D303F] border border-teal-400/30 text-xs font-semibold text-teal-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Instalar App</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#0F1820] border border-white/10 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-teal-300" />
                <span>Instalar Orbis Live</span>
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowGuide(false)}
                className="h-8 w-8 rounded-full bg-[#15222D] text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-sm text-slate-200 leading-relaxed">
                <p className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-teal-400/20 text-teal-300 text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Toque em <Share className="inline w-4 h-4 text-teal-300 mx-0.5" />{' '}
                    <strong>Compartilhar</strong> no Safari.
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-teal-400/20 text-teal-300 text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Toque em <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm text-slate-200 leading-relaxed">
                <p className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-teal-400/20 text-teal-300 text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Abra o menu do navegador (<strong>⋮</strong> no Chrome).
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-teal-400/20 text-teal-300 text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Toque em <strong>Instalar aplicativo</strong> ou{' '}
                    <strong>Adicionar à tela inicial</strong>.
                  </span>
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-11 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 text-sm font-bold text-[#041214]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-[#140D00] shadow-lg">
      <span className="h-2 w-2 rounded-full bg-[#140D00] animate-pulse" />
      <span>Modo offline — usando cache local</span>
    </div>
  );
}
