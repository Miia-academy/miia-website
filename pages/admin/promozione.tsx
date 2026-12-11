import { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React, { useState } from 'react'
import jwt from 'jsonwebtoken'
import type { AuthPayload } from '@modules/auth'
import { getJwtSecret } from '@modules/jwt-secret'
import { Button } from '@components/ui/button'
import { PeriodPicker } from '@components/admin/PeriodPicker'
import { loadPromotion, type PromotionData } from '@modules/admin/promozione'
import type { AdvChannel, CampaignSpend } from '@modules/admin/adv'
import { dayText, periodQuery } from '@modules/admin/periods'

const euro = (v: number | null | undefined) =>
  v === null || v === undefined ? '–' : v.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const num = (v: number | null | undefined) => (v === null || v === undefined ? '–' : v.toLocaleString('it-IT'))
const div = (a: number, b: number) => (b > 0 ? a / b : null)

const CHANNELS: Record<AdvChannel, { titolo: string; spiega: string }> = {
  push: {
    titolo: 'Push',
    spiega: 'Siamo noi a proporre il corso: Meta (Facebook e Instagram) e le campagne Google non di ricerca.',
  },
  pull: { titolo: 'Pull', spiega: 'La persona ci cerca: campagne di ricerca di Google.' },
}

const PLATFORM: Record<string, string> = { google: 'Google', meta: 'Meta' }

function CampaignTable({ rows }: { rows: CampaignSpend[] }) {
  if (!rows.length) return <div className="text-sm text-neutral-500">Nessuna spesa nel periodo.</div>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-neutral-500">
          <tr>
            <th className="py-2 pr-3">Campagna</th>
            <th className="pr-3">Tipo</th>
            <th className="pr-3 text-right">Spesa</th>
            <th className="pr-3 text-right">Impression</th>
            <th className="pr-3 text-right">Clic</th>
            <th className="pr-3 text-right">CTR</th>
            <th className="pr-3 text-right">Costo per clic</th>
            <th className="pr-3 text-right">Conversioni*</th>
            <th className="text-right">Costo per conversione</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const ctr = div(r.clic, r.impression)
            return (
              <tr key={`${r.piattaforma}-${r.campagna_id}`} className="border-t border-neutral-100">
                <td className="py-2 pr-3">
                  <span className="mr-1 text-xs text-neutral-500">{PLATFORM[r.piattaforma]}</span>
                  {r.campagna || r.campagna_id}
                </td>
                <td className="pr-3 text-xs text-neutral-500">{r.tipo.toLowerCase().replace(/_/g, ' ')}</td>
                <td className="pr-3 text-right tabular-nums">{euro(r.spesa)}</td>
                <td className="pr-3 text-right tabular-nums">{num(r.impression)}</td>
                <td className="pr-3 text-right tabular-nums">{num(r.clic)}</td>
                <td className="pr-3 text-right tabular-nums">
                  {ctr === null ? '–' : `${(ctr * 100).toLocaleString('it-IT', { maximumFractionDigits: 2 })}%`}
                </td>
                <td className="pr-3 text-right tabular-nums">{euro(div(r.spesa, r.clic))}</td>
                <td className="pr-3 text-right tabular-nums">{num(Math.round(r.conversioni * 10) / 10)}</td>
                <td className="text-right tabular-nums">{euro(div(r.spesa, r.conversioni))}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function MetaRefresh({ enabled }: { enabled: boolean }) {
  const router = useRouter()
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle')
  if (!enabled) return <span className="text-xs text-neutral-500">Meta non collegato</span>
  return (
    <Button
      size="sm"
      variant="bordered"
      isLoading={state === 'busy'}
      onPress={async () => {
        setState('busy')
        const res = await fetch('/api/admin/adv/meta', { method: 'POST' }).catch(() => null)
        if (res?.ok) {
          setState('idle')
          router.replace(router.asPath)
        } else setState('error')
      }}
    >
      {state === 'error' ? 'Aggiornamento non riuscito, riprova' : 'Aggiorna Meta adesso'}
    </Button>
  )
}

export default function AdminPromotion({ data }: { data: PromotionData }) {
  const when = (iso?: string) =>
    iso
      ? new Date(iso).toLocaleString('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
      : 'mai'

  return (
    <div className="min-h-screen bg-neutral-50 px-4 py-10 sm:px-6 lg:px-8">
      <Head>
        <title>Promozione | Admin MIIA</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <Link href={{ pathname: '/admin', query: periodQuery(data.period) }} className="text-sm text-neutral-500 underline">
            Cruscotto
          </Link>
          <h1 className="type-title-3 mt-2 tracking-tight text-neutral-900">Promozione</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {data.period.label} · dal {dayText(data.period.from)} al {dayText(data.period.to)}
          </p>
        </div>

        <PeriodPicker key={data.period.id} period={data.period} cycles={data.cycles} pathname="/admin/promozione" />

        <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
          <span>Ultimo dato Google Ads: {when(data.ultimi.google)}</span>
          <span>Ultimo dato Meta: {when(data.ultimi.meta)}</span>
          <MetaRefresh enabled={data.meta} />
        </div>

        {data.error ? (
          <div className="rounded border border-dashed border-neutral-300 p-4 text-sm text-neutral-600">
            Spesa ADV {data.error}.
          </div>
        ) : (
          <>
            {data.fasi.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Per fase del ciclo</h2>
                <div className="grid gap-3 md:grid-cols-3">
                  {data.fasi.map((f) => (
                    <div key={f.id} className="rounded border border-neutral-200 bg-white p-4 text-sm">
                      <div className="font-semibold">{f.label}</div>
                      <div className="mb-2 text-xs text-neutral-500">
                        {dayText(f.from)} – {dayText(f.to)}
                      </div>
                      {(['push', 'pull'] as const).map((k) => (
                        <div key={k} className="flex justify-between">
                          <span>{CHANNELS[k].titolo}</span>
                          <span className="tabular-nums">
                            {euro(f.spesa[k].spesa)} · {num(f.contatti?.[k])} contatti
                            {f.contatti && f.contatti[k] > 0 && ` · ${euro(f.spesa[k].spesa / f.contatti[k])} l’uno`}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(['push', 'pull'] as const).map((k) => (
              <section key={k} className="space-y-3 rounded border border-neutral-200 bg-white p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">{CHANNELS[k].titolo}</h2>
                    <p className="text-xs text-neutral-500">{CHANNELS[k].spiega}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold tabular-nums">{euro(data.totali?.[k].spesa)}</div>
                    <div className="text-xs text-neutral-500">
                      {num(data.totali?.[k].clic)} clic · {euro(div(data.totali?.[k].spesa || 0, data.totali?.[k].clic || 0))} a clic
                    </div>
                  </div>
                </div>
                <CampaignTable rows={(data.campagne || []).filter((c) => c.canale === k)} />
              </section>
            ))}
            <p className="text-xs text-neutral-500">
              * Conversioni come le conta ogni piattaforma (Google: azioni di conversione dell’account; Meta: lead e
              registrazioni). Non sono confrontabili tra loro: per il costo reale per contatto e per iscritto usa il
              cruscotto, che conta i contatti dalla provenienza salvata in Brevo e nel database.
            </p>
          </>
        )}
      </div>
    </div>
  )
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  const token = context.req.cookies['miia_auth_token']
  if (!token) return { redirect: { destination: '/admin/login', permanent: false } }
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthPayload
    if (decoded.tipo_utente !== 'Admin') return { redirect: { destination: '/', permanent: false } }
  } catch {
    return { redirect: { destination: '/admin/login', permanent: false } }
  }
  context.res.setHeader('Cache-Control', 'private, no-store')
  const data = await loadPromotion(context.query)
  return { props: { data: JSON.parse(JSON.stringify(data)) } }
}
