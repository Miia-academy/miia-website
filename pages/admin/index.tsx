import { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React, { useState } from 'react'
import jwt from 'jsonwebtoken'
import type { AuthPayload } from '@modules/auth'
import { getJwtSecret } from '@modules/jwt-secret'
import { Button } from '@components/ui/button'
import { LogoutButton } from '@components/shared/LogoutButton'
import { loadDashboard, STEP_LABELS, type DashboardData, type Step } from '@modules/admin/dashboard'
import type { Breakdown } from '@modules/admin/contacts'
import { daysBetween, dayText, PHASE_LABELS, type Period } from '@modules/admin/periods'

const num = (value: number | null | undefined) =>
  value === null || value === undefined ? '–' : value.toLocaleString('it-IT')

const pct = (part: number, whole: number) =>
  whole > 0 ? `${(Math.round((part / whole) * 1000) / 10).toLocaleString('it-IT')}%` : '–'

function PeriodPicker({ data }: { data: DashboardData }) {
  const router = useRouter()
  const [da, setDa] = useState(data.period.from)
  const [a, setA] = useState(data.period.to)
  const go = (query: Record<string, string>) => router.push({ pathname: '/admin', query })
  const selected = data.period.kind === 'ciclo' ? data.period.id : ''

  return (
    <div className="flex flex-col gap-3 rounded border border-neutral-200 bg-white p-4 lg:flex-row lg:items-end">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-500">Ciclo di promozione</span>
        <select
          className="rounded border border-neutral-300 px-2 py-1.5"
          value={selected}
          onChange={(e) => e.target.value && go({ ciclo: e.target.value })}
        >
          {!selected && <option value="">Periodo libero</option>}
          {data.cycles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} ({dayText(c.from)} – {dayText(c.to)})
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {[30, 90].map((g) => (
          <Button key={g} size="sm" variant="bordered" onPress={() => go({ giorni: String(g) })}>
            Ultimi {g} giorni
          </Button>
        ))}
      </div>
      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          if (da && a) go({ da, a })
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-neutral-500">Dal</span>
          <input type="date" className="rounded border border-neutral-300 px-2 py-1" value={da} onChange={(e) => setDa(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-500">Al</span>
          <input type="date" className="rounded border border-neutral-300 px-2 py-1" value={a} onChange={(e) => setA(e.target.value)} />
        </label>
        <Button size="sm" type="submit" color="primary">
          Mostra
        </Button>
      </form>
    </div>
  )
}

/** Le tre fasi del ciclo in una barra, con il segno di oggi. */
function CycleTimeline({ period, today, phase }: { period: Period; today: string; phase: DashboardData['phase'] }) {
  if (!period.phases) return null
  const total = daysBetween(period.from, period.to) + 1
  const colors: Record<string, string> = {
    informazione: 'bg-sky-200',
    conversione_openday: 'bg-amber-200',
    conversione_iscrizione: 'bg-emerald-200',
  }
  const todayPos = today >= period.from && today <= period.to ? (daysBetween(period.from, today) + 0.5) / total : null

  return (
    <div className="space-y-2 rounded border border-neutral-200 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-semibold">{period.label}</div>
        <div className="text-sm text-neutral-600">
          {phase
            ? `Oggi: ${PHASE_LABELS[phase.phase.id].toLowerCase()}, ${
                phase.giorniAllaFine === 0 ? 'ultimo giorno della fase' : `ancora ${phase.giorniAllaFine} giorni`
              }`
            : today < period.from
              ? `Inizia tra ${daysBetween(today, period.from)} giorni`
              : 'Ciclo concluso'}
        </div>
      </div>
      {period.titoli?.length ? <div className="text-xs text-neutral-500">{period.titoli.join(' · ')}</div> : null}
      <div className="relative flex h-8 overflow-hidden rounded text-xs">
        {period.phases.map((p) => (
          <div
            key={p.id}
            className={`${colors[p.id]} flex items-center justify-center truncate border-r border-white px-1`}
            style={{ width: `${((daysBetween(p.from, p.to) + 1) / total) * 100}%` }}
            title={`${PHASE_LABELS[p.id]}: ${dayText(p.from)} – ${dayText(p.to)}`}
          >
            {PHASE_LABELS[p.id]}
          </div>
        ))}
        {todayPos !== null && (
          <div className="absolute inset-y-0 w-0.5 bg-neutral-900" style={{ left: `${todayPos * 100}%` }} aria-label="oggi" />
        )}
      </div>
      <div className="flex justify-between text-xs text-neutral-500">
        <span>{dayText(period.from)}</span>
        <span>Open day {period.openday && dayText(period.openday)}</span>
        <span>{dayText(period.to)}</span>
      </div>
    </div>
  )
}

function Delta({ now, before }: { now: number | null; before: number | null | undefined }) {
  if (now === null || before === null || before === undefined) return null
  if (before === 0) return <span className="text-xs text-neutral-400">prima: 0</span>
  const change = Math.round(((now - before) / before) * 100)
  const color = change > 0 ? 'text-emerald-700' : change < 0 ? 'text-rose-700' : 'text-neutral-500'
  return (
    <span className={`text-xs ${color}`}>
      {change > 0 ? '+' : ''}
      {change}% sul periodo prima ({num(before)})
    </span>
  )
}

function Funnel({ data }: { data: DashboardData }) {
  const steps = data.current.steps
  const before = new Map((data.previous?.steps || []).map((s) => [s.id, s.value]))
  // Le barre partono dai nuovi contatti: le visite sono un ordine di grandezza sopra
  const scale = Math.max(1, ...steps.filter((s) => s.id !== 'visite').map((s) => s.value || 0))
  let prev: Step | null = null

  return (
    <ol className="space-y-1">
      {steps.map((s) => {
        const ratio = prev && prev.value && s.value !== null ? pct(s.value, prev.value) : null
        const row = (
          <li key={s.id}>
            {ratio && (
              <div className="py-1 pl-4 text-xs text-neutral-500">
                ↓ {ratio} {prev && `di ${STEP_LABELS[prev.id].toLowerCase()}`}
              </div>
            )}
            <div className="grid grid-cols-[minmax(0,14rem)_1fr] items-center gap-3 rounded border border-neutral-200 bg-white p-3">
              <div>
                <div className="text-sm text-neutral-600">{STEP_LABELS[s.id]}</div>
                <div className="text-2xl font-bold tabular-nums">{num(s.value)}</div>
                {s.note ? (
                  <div className="text-xs text-amber-700">{s.note}</div>
                ) : (
                  <Delta now={s.value} before={before.get(s.id)} />
                )}
              </div>
              <div className="h-6 rounded bg-neutral-100">
                {s.value !== null && (
                  <div
                    className={`h-6 rounded ${s.id === 'visite' ? 'bg-neutral-300' : 'bg-neutral-800'}`}
                    style={{ width: s.id === 'visite' ? '100%' : `${Math.max(1, (s.value / scale) * 100)}%` }}
                  />
                )}
              </div>
            </div>
          </li>
        )
        prev = s
        return row
      })}
    </ol>
  )
}

function InsightCard({ b }: { b: Breakdown }) {
  const indicati = b.totale - b.nonIndicato
  return (
    <div className="rounded border border-neutral-200 bg-white p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <div className="font-semibold">{b.titolo}</div>
        <div className="text-xs text-neutral-500">
          {indicati} su {b.totale} indicano
        </div>
      </div>
      {b.righe.length ? (
        <ul className="space-y-1.5 text-sm">
          {b.righe.slice(0, 6).map((r) => (
            <li key={r.label}>
              <div className="flex justify-between">
                <span>{r.label}</span>
                <span className="tabular-nums text-neutral-600">
                  {r.n} · {pct(r.n, indicati)}
                </span>
              </div>
              <div className="h-1.5 rounded bg-neutral-100">
                <div className="h-1.5 rounded bg-neutral-700" style={{ width: `${indicati ? (r.n / indicati) * 100 : 0}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-neutral-500">Nessun dato nel periodo.</div>
      )}
    </div>
  )
}

export default function AdminDashboard({ data, email }: { data: DashboardData; email: string }) {
  const updated = new Date(data.generatedAt).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="min-h-screen bg-neutral-50 px-4 py-10 sm:px-6 lg:px-8">
      <Head>
        <title>Cruscotto | Admin MIIA</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="type-title-3 tracking-tight text-neutral-900">Cruscotto</h1>
            <p className="mt-1 text-sm text-neutral-500">
              Aggiornato {updated} · <span className="font-mono">{email}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button as={Link} href="/admin/iscrizioni" variant="bordered">
              Iscrizioni
            </Button>
            <Button as={Link} href="/admin/profilo" variant="bordered">
              Candidature e lavoro
            </Button>
            <LogoutButton redirectTo="/admin/login" variant="light" color="default" label="Esci" />
          </div>
        </div>

        <PeriodPicker data={data} />

        {data.period.kind === 'ciclo' ? (
          <CycleTimeline period={data.period} today={data.today} phase={data.phase} />
        ) : (
          <div className="font-semibold">{data.period.label}</div>
        )}

        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          <section aria-label="Funnel" className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Funnel del periodo</h2>
            <Funnel data={data} />
            {data.previous && (
              <p className="text-xs text-neutral-500">
                Confronto con {data.previous.period.kind === 'ciclo' ? 'il ciclo' : 'il periodo'} prima:{' '}
                {data.previous.period.label.toLowerCase()} ({dayText(data.previous.period.from)} –{' '}
                {dayText(data.previous.period.to)}).
              </p>
            )}
          </section>

          <section aria-label="Totali" className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">In Brevo oggi</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded border border-neutral-200 bg-white p-4">
                <div className="text-sm text-neutral-500">Iscritti alla newsletter</div>
                <div className="text-2xl font-bold tabular-nums">{num(data.totals.newsletter)}</div>
                <div className="text-xs text-neutral-500">+{num(data.current.newsletter)} nuovi nel periodo</div>
              </div>
              <div className="rounded border border-neutral-200 bg-white p-4">
                <div className="text-sm text-neutral-500">Lista brochure</div>
                <div className="text-2xl font-bold tabular-nums">{num(data.totals.brochure)}</div>
                <div className="text-xs text-neutral-500">contatti in totale</div>
              </div>
            </div>
            <div className="rounded border border-dashed border-neutral-300 p-4 text-sm text-neutral-500">
              Spesa ADV push e pull e costo per risultato: in arrivo.
            </div>
          </section>
        </div>

        <section aria-label="Chi sono i contatti" className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
            Chi sono i contatti del periodo {data.attivi !== null && `(${num(data.attivi)})`}
          </h2>
          {data.insights ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.insights.map((b) => (
                <InsightCard key={b.id} b={b} />
              ))}
            </div>
          ) : (
            <div className="text-sm text-amber-700">Brevo non disponibile.</div>
          )}
        </section>

        <p className="text-xs text-neutral-500">
          Visitatori da Google Analytics (solo chi accetta i cookie). Contatti, brochure e open day da Brevo: nuovi
          contatti = creati nel periodo; per un ciclo, gli iscritti all’open day sono quelli segnati su quella data.
          Brevo tiene solo l’ultimo open day di ogni persona, quindi i cicli passati possono risultare più bassi.
          Iscrizioni dal database del sito, prove @miia.it escluse. Contatti del periodo = nuovi, brochure o open day
          nel periodo.
        </p>
      </div>
    </div>
  )
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const token = context.req.cookies['miia_auth_token']
  if (!token) return { redirect: { destination: '/admin/login', permanent: false } }
  let email = ''
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthPayload
    if (decoded.tipo_utente !== 'Admin') return { redirect: { destination: '/', permanent: false } }
    email = decoded.email
  } catch {
    return { redirect: { destination: '/admin/login', permanent: false } }
  }
  context.res.setHeader('Cache-Control', 'private, no-store')
  const data = await loadDashboard(context.query)
  return { props: { data: JSON.parse(JSON.stringify(data)), email } }
}
