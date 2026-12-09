'use client';

/**
 * 09-12-2026 — La SEÑA de un equipo en «Editar jugada», junto al tipo de estrategia
 * (decisión de Jose, opción a). La seña sigue siendo POR EQUIPO (`team_plays`,
 * mig 20260814000000): este campo solo aparece cuando se entra en la jugada desde el
 * Playbook de un equipo (`?equipo=`), y edita la seña de ESE equipo con la misma
 * acción y el mismo selector que el Playbook. Desde el banco del club no hay equipo
 * y no se pinta.
 *
 * Quien no es staff del equipo (la RLS de team_plays no le deja cambiarla) la ve
 * sin botón.
 */

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Pencil } from 'lucide-react';
import type { PlaySignalId } from '@misterfc/core';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { SignalIcon } from '@/components/plays/signal-icon';
import { useRouter } from '@/i18n/navigation';
import { setPlaySignal } from '../actions';
import { SignalPickerDialog } from './signal-picker-dialog';

export function TeamSignalField({
  teamId,
  teamName,
  playId,
  playName,
  signalId,
  canManage,
}: {
  teamId: string;
  teamName: string;
  playId: string;
  playName: string;
  signalId: PlaySignalId | null;
  canManage: boolean;
}) {
  const t = useTranslations('playbook_equipo.signal');
  const tSignal = useTranslations('jugadas.signals');
  const tJ = useTranslations('jugadas');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function onConfirm(next: PlaySignalId) {
    startTransition(async () => {
      const res = await setPlaySignal({ teamId, playId, signalId: next });
      if (res.error) {
        toast.error(tJ(`errors.${res.error}`));
        return;
      }
      toast.success(t('toast_set'));
      setOpen(false);
      router.refresh();
    });
  }

  const actual = signalId ? (
    <span className="flex items-center gap-2">
      <SignalIcon signalId={signalId} className="size-6 text-foreground" />
      <span className="text-sm">{tSignal(signalId)}</span>
    </span>
  ) : (
    <span className="text-sm text-destructive">{t('none')}</span>
  );

  return (
    <div className="flex flex-col gap-1.5 sm:max-w-xs">
      <Label>{t('field_label', { team: teamName })}</Label>
      {canManage ? (
        <Button
          type="button"
          variant="outline"
          className="h-auto justify-between gap-2 py-1.5"
          onClick={() => setOpen(true)}
          title={t('change')}
          disabled={pending}
        >
          {actual}
          <Pencil className="size-3.5 text-muted-foreground" aria-hidden />
        </Button>
      ) : (
        <div className="py-1.5">{actual}</div>
      )}
      <SignalPickerDialog
        key={open ? 'abierto' : 'cerrado'}
        open={open}
        onOpenChange={setOpen}
        title={t('change')}
        description={t('pick_description', { name: playName })}
        initial={signalId}
        pending={pending}
        onConfirm={onConfirm}
      />
    </div>
  );
}
