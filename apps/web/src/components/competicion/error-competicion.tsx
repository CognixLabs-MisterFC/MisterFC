import { getTranslations } from 'next-intl/server';
import { Card, CardContent } from '@/components/ui/card';

/** Una lectura que ha FALLADO: se dice así, no como «no hay datos». */
export async function ErrorCompeticion() {
  const t = await getTranslations('competicion');
  return (
    <Card>
      <CardContent className="py-10 text-center text-sm text-destructive" role="alert">
        {t('error')}
      </CardContent>
    </Card>
  );
}
