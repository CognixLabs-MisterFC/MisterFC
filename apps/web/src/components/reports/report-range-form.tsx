/**
 * Filtro de rango de los informes en cuadrícula: un formulario GET con dos fechas.
 * El rango viaja en la URL (`?desde=&hasta=`), así que el PDF lo lee igual que la
 * página (decisión de Jose, 10-12-2026: «filtro por rango, también en el PDF»).
 */

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = {
  from: string;
  to: string;
  labels: { from: string; to: string; apply: string };
};

export function ReportRangeForm({ from, to, labels }: Props) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="report-range-desde">{labels.from}</Label>
        <Input
          id="report-range-desde"
          type="date"
          name="desde"
          defaultValue={from}
          required
          className="w-40"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="report-range-hasta">{labels.to}</Label>
        <Input
          id="report-range-hasta"
          type="date"
          name="hasta"
          defaultValue={to}
          required
          className="w-40"
        />
      </div>
      <Button type="submit" variant="outline" size="sm">
        {labels.apply}
      </Button>
    </form>
  );
}
