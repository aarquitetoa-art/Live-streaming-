import { useState, type FormEvent } from 'react';
import { Radio, X } from 'lucide-react';
import {
  COUNTRIES,
  GENERATED_STREAM_COVERS,
  STREAM_CATEGORIES,
  type QualityPreset,
  type StreamCategory,
  type SupportedLocale,
} from '../shared/catalog.ts';

interface GoLiveModalProps {
  open: boolean;
  locale: SupportedLocale;
  defaultCountry: string;
  onClose: () => void;
  onStartLive: (input: {
    title: string;
    category: StreamCategory;
    country: string;
    language: SupportedLocale;
    visibility: 'public' | 'private';
    allowGuests: boolean;
    qualityPreset: QualityPreset;
    coverUrl: string;
  }) => Promise<void>;
}

const COVER_OPTIONS = [
  { id: 'podcast', label: 'Estúdio Podcast', url: GENERATED_STREAM_COVERS.podcast },
  { id: 'music', label: 'DJ & Sintetizador', url: GENERATED_STREAM_COVERS.music },
  { id: 'gaming', label: 'Arena Gaming', url: GENERATED_STREAM_COVERS.gaming },
  { id: 'travel', label: 'Caminhada Urbana', url: GENERATED_STREAM_COVERS.travel },
  { id: 'acoustic', label: 'Palco Acústico', url: GENERATED_STREAM_COVERS.acoustic },
];

export function GoLiveModal({
  open,
  locale,
  defaultCountry,
  onClose,
  onStartLive,
}: GoLiveModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<StreamCategory>('talk');
  const [country, setCountry] = useState(defaultCountry || 'BR');
  const [language, setLanguage] = useState<SupportedLocale>(locale);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [allowGuests, setAllowGuests] = useState(true);
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>('auto');
  const [coverUrl, setCoverUrl] = useState<string>(GENERATED_STREAM_COVERS.podcast);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setError('Informe um título com pelo menos 3 caracteres.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onStartLive({
        title: title.trim(),
        category,
        country,
        language,
        visibility,
        allowGuests,
        qualityPreset,
        coverUrl,
      });
      setTitle('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar a transmissão.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-3xl bg-[#0F1820] border border-white/10 p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-400/15 text-teal-300 flex items-center justify-center">
              <Radio className="w-5 h-5" />
            </div>
            <h2 className="font-display text-lg font-semibold text-white">
              Configurar Nova Transmissão
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Título da Live
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Sessão ao vivo com convidados"
              className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as StreamCategory)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-teal-400"
              >
                {STREAM_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label[locale]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                País
              </label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-teal-400"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name[locale]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Idioma
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLocale)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-teal-400"
              >
                <option value="pt">Português</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Visibilidade
              </label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-teal-400"
              >
                <option value="public">Pública</option>
                <option value="private">Privada</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Qualidade WebRTC
              </label>
              <select
                value={qualityPreset}
                onChange={(e) => setQualityPreset(e.target.value as QualityPreset)}
                className="w-full rounded-xl bg-[#070C10] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-teal-400"
              >
                <option value="auto">Adaptativa (Auto)</option>
                <option value="1080p">1080p HD</option>
                <option value="720p">720p</option>
                <option value="480p">480p</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Capa de Estúdio (Fallback WebRTC)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {COVER_OPTIONS.map((cov) => (
                <button
                  key={cov.id}
                  type="button"
                  onClick={() => setCoverUrl(cov.url)}
                  className={`relative aspect-square rounded-xl overflow-hidden border transition-all ${
                    coverUrl === cov.url
                      ? 'border-teal-400 ring-2 ring-teal-400/40'
                      : 'border-white/10 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={cov.url}
                    alt={cov.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl bg-[#070C10] border border-white/10 px-3.5 py-2.5 cursor-pointer">
            <span className="text-sm text-slate-200">Permitir entrada de convidados no palco</span>
            <input
              type="checkbox"
              checked={allowGuests}
              onChange={(e) => setAllowGuests(e.target.checked)}
              className="h-4 w-4 accent-teal-400"
            />
          </label>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full text-sm font-medium text-slate-300 hover:bg-white/5 transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-sm font-semibold text-[#041214] transition-all disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Abrindo Sala...' : 'Entrar ao Vivo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
