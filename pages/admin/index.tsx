import { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
import React from 'react'
import jwt from 'jsonwebtoken'
import type { AuthPayload } from '@modules/auth'
import { getJwtSecret } from '@modules/jwt-secret'
import { Button } from '@components/ui/button'
import { LogoutButton } from '@components/shared/LogoutButton'
import { loadDashboard, type DashboardData, type Kpi } from '@modules/admin/dashboard'

const number = (value: number | null) => (value === null ? '–' : value.toLocaleString('it-IT'))

function Tile({ label, kpi, href }: { label: string; kpi: Kpi; href?: string }) {
  const body = (
    <div className="h-full rounded border border-neutral-200 bg-white p-5">
      <div className="text-sm text-neutral-500">{label}</div>
      <div className="mt-1 text-4xl font-bold tabular-nums text-neutral-900">{number(kpi.value)}</div>
      {kpi.error ? (
        <div className="mt-2 text-xs text-amber-700">{kpi.error}</div>
      ) : (
        kpi.hint && <div className="mt-2 text-xs text-neutral-500">{kpi.hint}</div>
      )}
    </div>
  )
  return href ? (
    <Link href={href} className="block hover:opacity-80">
      {body}
    </Link>
  ) : (
    body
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
      <div className="mx-auto max-w-6xl space-y-8">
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

        <section aria-label="Promozione" className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Promozione</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Visitatori del sito" kpi={data.visite} />
            <Tile label="Iscritti alla newsletter" kpi={data.newsletter} />
            <Tile label="Brochure scaricate" kpi={data.brochure} />
            <Tile label="Iscritti al prossimo open day" kpi={data.openday} />
          </div>
        </section>

        <section aria-label="Iscrizioni" className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Iscrizioni online</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Tile label="Hanno iniziato l’iscrizione" kpi={data.iniziate} href="/admin/iscrizioni" />
            <Tile label="Iscritti" kpi={data.iscritti} href="/admin/iscrizioni" />
          </div>
        </section>

        <p className="text-xs text-neutral-500">
          Visitatori da Google Analytics (solo chi accetta i cookie). Newsletter, brochure e open day da Brevo: i
          nuovi del periodo sono i contatti creati in quei giorni. Iscrizioni dal database del sito, prove @miia.it
          escluse.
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
  const data = await loadDashboard()
  return { props: { data: JSON.parse(JSON.stringify(data)), email } }
}
