'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { guardarFuenteFfcv } from './actions';

type Fuente = 'web_club' | 'api_ffcv';

/** El selector de la fuente del club: la web del club (con su dirección) o la API. */
export function FuenteForm({
  clubId,
  actual,
}: {
  clubId: string;
  actual: { source: Fuente; webBaseUrl: string | null } | null;
}) {
  const t = useTranslations('platform.ffcv.fuente');
  const router = useRouter();
  const [source, setSource] = useState<Fuente>(actual?.source ?? 'web_club');
  const [web, setWeb] = useState(actual?.webBaseUrl ?? '');
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendiente, startTransition] = useTransition();

  const guardar = () => {
    setMensaje(null);
    startTransition(async () => {
      try {
        const r = await guardarFuenteFfcv(clubId, source, web);
        if (r.ok) {
          setMensaje({ ok: true, texto: t('guardado') });
          router.refresh();
        } else {
          setMensaje({ ok: false, texto: t(`errors.${r.error}`) });
        }
      } catch {
        // Una action que lanza (red, servidor caído) no puede dejar el botón callado.
        setMensaje({ ok: false, texto: t('errors.failed') });
      }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {actual === null && <p className="text-sm text-amber-400">{t('sin_fuente')}</p>}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t('label')}</legend>
        {(['web_club', 'api_ffcv'] as const).map((f) => (
          <label key={f} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="fuente"
              value={f}
              checked={source === f}
              onChange={() => setSource(f)}
              className="mt-1"
            />
            <span>
              <span className="font-medium">{t(`${f}.title`)}</span>
              <span className="block text-muted-foreground">{t(`${f}.help`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ffcv-web">{t('url_label')}</Label>
        <Input
          id="ffcv-web"
          type="url"
          inputMode="url"
          placeholder="https://www.ejemplo.es"
          value={web}
          onChange={(e) => setWeb(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">{t('url_help')}</p>
      </div>
      <div className="flex items-center gap-3">
        <Button onClick={guardar} disabled={pendiente}>
          {t('guardar')}
        </Button>
        {mensaje && (
          <p className={mensaje.ok ? 'text-sm text-emerald-400' : 'text-sm text-destructive'}>
            {mensaje.texto}
          </p>
        )}
      </div>
    </div>
  );
}
