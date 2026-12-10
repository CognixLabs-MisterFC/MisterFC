/**
 * PDF de los informes por equipo en cuadrícula (asistencia y minutos). A4
 * APAISADO: jugadores en filas, fechas en columnas y el total como primera
 * columna. Las columnas se reparten en páginas de `COLUMNS_PER_PAGE` (una
 * temporada tiene ~80 entrenos); cada página repite nombres y total.
 *
 * ✓ y ✗ se DIBUJAN (Svg): la Helvetica estándar del PDF no trae esos glifos.
 * SOLO se importa desde Route Handlers (runtime nodejs), como el resto de PDFs.
 */

import { Document, Page, Path, Svg, Text, View } from '@react-pdf/renderer';
import type { ReactElement } from 'react';
import type { DocumentProps } from '@react-pdf/renderer';
import { chunkGridColumns } from '@misterfc/core';
import { BrandHeader, pdfStyles } from './shared';

export const COLUMNS_PER_PAGE = 20;

export type GridPdfColumn = { key: string; label: string };

export type GridPdfCell = { kind: 'text'; text: string } | { kind: 'check' } | { kind: 'cross' };

export type GridPdfRow = {
  key: string;
  label: string;
  total: string;
  cells: GridPdfCell[];
};

type Props = {
  clubName: string;
  logoDataUrl: string | null;
  title: string;
  subtitle: string;
  legend: string;
  emptyText: string | null;
  headers: { player: string; total: string };
  columns: GridPdfColumn[];
  rows: GridPdfRow[];
};

// A4 apaisado: 841,89 pt − 2 × 32 de margen = 777,9 pt útiles. Con 20 columnas:
// 150 + 44 + 20 × 28 = 754 pt. Medido en el PDF: hasta 29 pt las celdas guardan su
// ancho; con 30 (794 pt) el motor las estrecha para que quepan.
const PLAYER_W = 150;
const TOTAL_W = 44;
const CELL_W = 28;

function Mark({ cell }: { cell: GridPdfCell }): ReactElement | null {
  if (cell.kind === 'text') return <Text>{cell.text}</Text>;
  if (cell.kind === 'check') {
    return (
      <Svg width={9} height={9} viewBox="0 0 12 12">
        <Path d="M2 6.5 L5 9.5 L10 2.5" stroke="#059669" strokeWidth={2} fill="none" />
      </Svg>
    );
  }
  return (
    <Svg width={8} height={8} viewBox="0 0 12 12">
      <Path d="M2.5 2.5 L9.5 9.5 M9.5 2.5 L2.5 9.5" stroke="#DC2626" strokeWidth={2} fill="none" />
    </Svg>
  );
}

const cellBox = {
  width: CELL_W,
  paddingVertical: 3,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
};

export function TeamGridPdfDocument(props: Props): ReactElement<DocumentProps> {
  const indexes = props.columns.map((_, i) => i);
  const pages = chunkGridColumns(indexes, COLUMNS_PER_PAGE);

  return (
    <Document>
      {pages.map((cols, p) => (
        <Page key={p} size="A4" orientation="landscape" style={pdfStyles.page}>
          <BrandHeader
            clubName={props.clubName}
            title={props.title}
            subtitle={props.subtitle}
            logoDataUrl={props.logoDataUrl}
          />
          {props.emptyText ? (
            <Text style={pdfStyles.emptyText}>{props.emptyText}</Text>
          ) : (
            <View style={pdfStyles.table}>
              <View style={pdfStyles.headRow} fixed>
                <Text style={[pdfStyles.cellHead, { width: PLAYER_W }]}>
                  {props.headers.player}
                </Text>
                <Text style={[pdfStyles.cellHead, pdfStyles.cellNum, { width: TOTAL_W }]}>
                  {props.headers.total}
                </Text>
                {cols.map((i) => (
                  <View key={props.columns[i]!.key} style={cellBox}>
                    <Text style={{ fontSize: 7, fontFamily: 'Helvetica-Bold', color: '#64748B' }}>
                      {props.columns[i]!.label}
                    </Text>
                  </View>
                ))}
              </View>
              {props.rows.map((r, ri) => (
                <View
                  key={r.key}
                  style={ri === props.rows.length - 1 ? pdfStyles.rowLast : pdfStyles.row}
                  wrap={false}
                >
                  <Text style={[pdfStyles.cell, { width: PLAYER_W }]}>{r.label}</Text>
                  <Text
                    style={[pdfStyles.cell, pdfStyles.cellNum, pdfStyles.bold, { width: TOTAL_W }]}
                  >
                    {r.total}
                  </Text>
                  {cols.map((i) => (
                    <View key={props.columns[i]!.key} style={cellBox}>
                      <Mark cell={r.cells[i] ?? { kind: 'text', text: '' }} />
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
          <Text style={[pdfStyles.muted, { fontSize: 7, marginTop: 8 }]}>{props.legend}</Text>
        </Page>
      ))}
    </Document>
  );
}
