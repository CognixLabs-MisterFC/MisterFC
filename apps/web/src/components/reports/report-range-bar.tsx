/**
 * Rango de los informes en cuadrícula (decisión de Jose, 10-12-2026): TEMPORADA
 * (por meses), MES (con flechas) o FECHAS concretas (por días, nunca agrupadas).
 * Todo son enlaces o un formulario GET: el rango viaja en la URL y el PDF lo lee
 * igual que la página.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { reportViewQuery, shiftReportMonth, type ReportView } from '@misterfc/core';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { ReportRangeForm } from '@/components/reports/report-range-form';
import { cn } from '@/lib/utils';

type Props = {
  view: ReportView;
  /** Mes de hoy 'YYYY-MM': no se avanza más allá. */
  thisMonth: string;
  /** Enlace a la pantalla con este rango (y el equipo de ahora). */
  href: (viewQuery: string) => string;
  /** Campos que el formulario de fechas tiene que conservar (el equipo). */
  hidden: Record<string, string>;
  monthLabel: string;
  labels: {
    season: string;
    month: string;
    dates: string;
    prevMonth: string;
    nextMonth: string;
    from: string;
    to: string;
    apply: string;
  };
};

export function ReportRangeBar({ view, thisMonth, href, hidden, monthLabel, labels }: Props) {
  const month = view.mode === 'month' ? view.month : thisMonth;
  const tabs = [
    { key: 'season', label: labels.season, query: reportViewQuery({ mode: 'season' }) },
    { key: 'month', label: labels.month, query: reportViewQuery({ mode: 'month', month }) },
    {
      key: 'dates',
      label: labels.dates,
      query: reportViewQuery({ mode: 'dates', range: view.range }),
    },
  ] as const;
  const next = shiftReportMonth(month, 1);

  return (
    <div className="flex flex-col gap-3">
      <div className="inline-flex w-fit rounded-md border border-border p-0.5" role="tablist">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={href(tab.query)}
            role="tab"
            aria-selected={view.mode === tab.key}
            className={cn(
              'rounded px-3 py-1.5 text-sm',
              view.mode === tab.key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {view.mode === 'month' && (
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="icon" aria-label={labels.prevMonth}>
            <Link
              href={href(reportViewQuery({ mode: 'month', month: shiftReportMonth(month, -1) }))}
            >
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
          </Button>
          <span className="min-w-40 text-center text-sm font-medium capitalize">{monthLabel}</span>
          {next <= thisMonth ? (
            <Button asChild variant="outline" size="icon" aria-label={labels.nextMonth}>
              <Link href={href(reportViewQuery({ mode: 'month', month: next }))}>
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="icon" disabled aria-label={labels.nextMonth}>
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      )}

      {view.mode === 'dates' && (
        <ReportRangeForm
          from={view.range.from}
          to={view.range.to}
          hidden={{ ...hidden, rango: 'fechas' }}
          labels={{ from: labels.from, to: labels.to, apply: labels.apply }}
        />
      )}
    </div>
  );
}
