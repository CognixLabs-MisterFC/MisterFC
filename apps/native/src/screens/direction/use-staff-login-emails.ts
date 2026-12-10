import { useEffect, useState } from 'react';
import {
  getStaffLoginEmailsFromClient,
  type Role,
  type StaffLoginEmails,
} from '@misterfc/core';
import { supabase } from '@/lib/supabase';
import { reportDataError } from '@/lib/report-error';
import { leerEmailsDeEntrada } from './staff-login-emails';

/**
 * Los emails de entrada del cuerpo técnico del club activo, para la dirección
 * (admin_club/director; a los demás, `hidden` sin llamar a la base). `null` mientras
 * carga.
 *
 * NO pasa por `useCached`, a propósito:
 *  - W-4 dejó el contacto FUERA de la lectura club-wide para no guardar en el
 *    dispositivo los correos de todo el cuerpo técnico por abrir una lista. Esto es
 *    también una lista de correos de todo el club.
 *  - El resultado lleva un `Map`, que no sobrevive al JSON de la caché.
 * Consecuencia: sin conexión no se ven y la pantalla muestra el aviso de error, no
 * una lista sin emails.
 */
export function useStaffLoginEmails(
  clubId: string | null,
  role: Role | null | undefined,
): StaffLoginEmails | null {
  // El resultado va con la clave (club·rol) que lo pidió: al cambiar de club no se
  // pintan, ni un instante, los emails del club anterior.
  const clave = `${clubId ?? ''}|${role ?? ''}`;
  const [estado, setEstado] = useState<{ clave: string; valor: StaffLoginEmails } | null>(
    null,
  );

  useEffect(() => {
    let vigente = true;
    const informar = (e: unknown) => reportDataError('staff-login-emails', e);
    void leerEmailsDeEntrada(
      () =>
        clubId && role
          ? getStaffLoginEmailsFromClient(supabase, clubId, role, informar)
          : Promise.resolve<StaffLoginEmails>({ kind: 'hidden' }),
      informar,
    ).then((r) => {
      if (vigente) setEstado({ clave, valor: r });
    });
    return () => {
      vigente = false;
    };
  }, [clubId, role, clave]);

  return estado?.clave === clave ? estado.valor : null;
}
