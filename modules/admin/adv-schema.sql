-- Spesa pubblicitaria per giorno e campagna, per il cruscotto /admin.
-- Si esegue una volta sola dalla console Neon (SQL Editor).
--
-- Google Ads: la scrive lo script dentro Google Ads (scripts/google-ads-script.js)
-- chiamando /api/admin/adv/google ogni notte.
-- Meta: la scarica il sito dall'API di Meta (/api/admin/adv/meta, ogni mattina).
-- Ogni invio riscrive gli ultimi giorni: i numeri delle piattaforme si assestano.

CREATE SCHEMA IF NOT EXISTS promozione;

CREATE TABLE IF NOT EXISTS promozione.spesa (
  giorno date NOT NULL,
  piattaforma text NOT NULL CHECK (piattaforma IN ('google', 'meta')),
  campagna_id text NOT NULL,
  campagna text NOT NULL DEFAULT '',
  -- Google: tipo di campagna (SEARCH, PERFORMANCE_MAX, DISPLAY, VIDEO...); Meta: obiettivo
  tipo text NOT NULL DEFAULT '',
  spesa numeric(12, 2) NOT NULL DEFAULT 0,      -- euro
  impression integer NOT NULL DEFAULT 0,
  clic integer NOT NULL DEFAULT 0,
  conversioni numeric(12, 2) NOT NULL DEFAULT 0, -- come le conta la piattaforma
  aggiornata_il timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (giorno, piattaforma, campagna_id)
);
