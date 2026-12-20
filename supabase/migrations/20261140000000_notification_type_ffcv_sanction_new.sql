-- Competición — tipo de aviso nuevo: una sanción NUEVA de la FFCV para un equipo
-- (decisiones de Jose, 20-12 y 21-12-2026). Lo emite `ffcv_avisar_sanciones_nuevas`
-- (migración 20261141000000) al cuerpo técnico del equipo; campana al momento y push en
-- la cola normal (no es perecedero).
--
-- Va en su propia migración, como los demás tipos: un valor recién añadido a un enum no
-- se puede USAR en la misma transacción que lo añade.
--
-- ALTER TYPE ADD VALUE es IRREVERSIBLE. El nombre es definitivo: 'ffcv_sanction_new'.
-- Idempotente (IF NOT EXISTS). La aplica Jose; después: `pnpm db:types`.
alter type public.notification_type
  add value if not exists 'ffcv_sanction_new';
