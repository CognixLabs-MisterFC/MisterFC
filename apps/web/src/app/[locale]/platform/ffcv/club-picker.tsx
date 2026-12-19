'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';

/** Elegir el club: el portal es de plataforma y no tiene club activo. */
export function ClubPicker({
  clubs,
  elegido,
}: {
  clubs: { id: string; name: string }[];
  elegido: string | null;
}) {
  const t = useTranslations('platform.ffcv');
  const router = useRouter();
  return (
    <label className="flex flex-col gap-1.5 text-sm sm:max-w-sm">
      <span className="font-medium">{t('club_label')}</span>
      <select
        className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        value={elegido ?? ''}
        onChange={(e) => {
          const id = e.target.value;
          router.push(id ? `/platform/ffcv?club=${id}` : '/platform/ffcv');
        }}
      >
        <option value="">{t('club_placeholder')}</option>
        {clubs.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
