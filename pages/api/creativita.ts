import type { NextApiRequest, NextApiResponse } from 'next'
import { coverFingerprint, coverPaths, findCover, pagePath, validKey, validSignature } from '@modules/creatives'

/**
 * Avviso di Storyblok alla pubblicazione di una storia (webhook "Story published").
 * Se la pagina ha la Copertina: aggiorna subito la pagina e le sue viste per le
 * creatività, poi avvia su GitHub il workflow "Genera creatività", che le
 * fotografa e le salva (meta image in Storyblok, formati ADV in Drive).
 *
 * Variabili: STORYBLOK_WEBHOOK_SECRET (il segreto della firma di Storyblok, oppure
 * la chiave scritta nell'indirizzo dell'avviso: ?chiave=…),
 * GITHUB_DISPATCH_TOKEN (token GitHub con "Actions: Read and write").
 */
export const config = { api: { bodyParser: false } }

const REPO = 'Miia-academy/miia-website'
const WORKFLOW = 'creativita.yml'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Solo POST' })

  const body = await rawBody(req)
  const secret = process.env.STORYBLOK_WEBHOOK_SECRET || ''
  if (!validSignature(body, req.headers['webhook-signature'], secret) && !validKey(req.query.chiave, secret)) {
    return res.status(401).json({ message: 'Firma o chiave non valida' })
  }

  let event: { action?: string; full_slug?: string; story_id?: number }
  try {
    event = JSON.parse(body)
  } catch {
    return res.status(400).json({ message: 'Corpo non valido' })
  }
  if (event.action !== 'published' || !event.full_slug)
    return res.status(200).json({ skipped: 'non è una pubblicazione' })

  const content = await publishedContent(event.full_slug)
  const cover = findCover(content)
  if (!cover) return res.status(200).json({ skipped: 'senza Copertina' })

  // Le pagine sono statiche (aggiornate ogni ora): le rifacciamo subito,
  // così il generatore fotografa la versione appena pubblicata
  const refreshed: string[] = []
  for (const path of coverPaths(event.full_slug, cover)) {
    try {
      await res.revalidate(path)
      refreshed.push(path)
    } catch (error) {
      console.error(`[creativita] aggiornamento di ${path} non riuscito`, error)
    }
  }

  const started = await startWorkflow({
    pagina: event.full_slug,
    sito: `https://${req.headers.host}`,
    impronta: coverFingerprint(cover),
  })
  return res.status(started ? 200 : 502).json({ page: pagePath(event.full_slug), refreshed, started })
}

function rawBody(req: NextApiRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => (data += chunk))
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

/** Contenuto pubblicato della storia, senza cache (cv = adesso). */
async function publishedContent(fullSlug: string): Promise<unknown> {
  const token = process.env.NEXT_PUBLIC_STORYBLOK_PREVIEW
  const url = `https://api.storyblok.com/v2/cdn/stories/${fullSlug}?version=published&token=${token}&cv=${Date.now()}`
  const response = await fetch(url)
  if (!response.ok) return undefined
  const data = await response.json()
  return data?.story?.content
}

async function startWorkflow(inputs: { pagina: string; sito: string; impronta: string }): Promise<boolean> {
  const token = process.env.GITHUB_DISPATCH_TOKEN
  if (!token) {
    console.error('[creativita] manca GITHUB_DISPATCH_TOKEN')
    return false
  }
  const ref = process.env.VERCEL_GIT_COMMIT_REF || 'main'
  const response = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref, inputs }),
  })
  if (!response.ok) console.error(`[creativita] GitHub ${response.status}: ${await response.text()}`)
  return response.ok
}
