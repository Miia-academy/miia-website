/**
 * Creatività per le ADV dalla Copertina di una pagina.
 *
 * Fotografa la versione predefinita e ogni Versione della Copertina nei
 * formati delle ADV, aprendo /creativita/<codice>/<pagina> del sito indicato
 * (la copertina vera, senza menu né banner). Con --carica mette le immagini
 * negli asset di Storyblok, cartella "Creatività/<pagina>".
 *
 *   node scripts/creativita.mjs --pagina corsi/interior-design --sito https://…vercel.app [--carica]
 *
 * Variabili: VERCEL_AUTOMATION_BYPASS_SECRET per le anteprime protette,
 * STORYBLOK_MANAGEMENT per --carica. Le immagini restano anche in creativita/<pagina>/.
 */
import { mkdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

// Dimensioni CSS × densità: il testo si impagina come su un telefono, l'immagine esce nitida
const FORMATI = [
  { nome: 'link-1200x630', width: 1200, height: 630, scale: 1 },
  { nome: 'quadrato-1080x1080', width: 540, height: 540, scale: 2 },
  { nome: 'verticale-1080x1350', width: 540, height: 675, scale: 2 },
  { nome: 'storia-1080x1920', width: 540, height: 960, scale: 2 },
]

const SPACE = 311109
const MAPI = `https://mapi.storyblok.com/v1/spaces/${SPACE}`
const CARTELLA = 'Creatività'

function argomenti() {
  const args = process.argv.slice(2)
  const valore = (nome) => {
    const i = args.indexOf(`--${nome}`)
    return i >= 0 ? args[i + 1] : undefined
  }
  const pagina = (valore('pagina') || '').replace(/^\/+|\/+$/g, '')
  const sito = (valore('sito') || process.env.BASE_URL || '').replace(/\/+$/, '')
  if (!pagina || !sito) {
    console.error('Uso: node scripts/creativita.mjs --pagina corsi/interior-design --sito https://… [--carica]')
    process.exit(1)
  }
  return { pagina, sito, carica: args.includes('--carica') }
}

async function fotografa({ pagina, sito }) {
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}
  )
  const headers = bypass ? { 'x-vercel-protection-bypass': bypass, 'x-vercel-set-bypass-cookie': 'true' } : undefined
  const cartella = join('creativita', pagina)
  await mkdir(cartella, { recursive: true })

  // I codici delle Versioni li scrive la pagina della predefinita
  const prima = await browser.newPage({ extraHTTPHeaders: headers })
  const risposta = await prima.goto(`${sito}/creativita/predefinita/${pagina}`, { waitUntil: 'networkidle' })
  if (!risposta?.ok()) throw new Error(`La pagina non risponde (${risposta?.status()}): ${pagina}`)
  const codici = (await prima.locator('[data-cover-codes]').first().getAttribute('data-cover-codes').catch(() => null)) ?? null
  if (codici === null) throw new Error(`Nella pagina ${pagina} non c'è un blocco Copertina.`)
  await prima.close()

  const file = []
  for (const codice of ['predefinita', ...codici.split(',').filter(Boolean)]) {
    for (const formato of FORMATI) {
      const scheda = await browser.newPage({
        viewport: { width: formato.width, height: formato.height },
        deviceScaleFactor: formato.scale,
        extraHTTPHeaders: headers,
      })
      await scheda.goto(`${sito}/creativita/${codice}/${pagina}`, { waitUntil: 'networkidle' })
      await scheda.evaluate(() => document.fonts.ready)
      const percorso = join(cartella, `${codice}-${formato.nome}.png`)
      await scheda.screenshot({ path: percorso })
      await scheda.close()
      file.push({ percorso, size: `${formato.width * formato.scale}x${formato.height * formato.scale}` })
      console.log(`✓ ${percorso}`)
    }
  }
  await browser.close()
  return file
}

async function storyblok(percorso, init = {}) {
  const token = process.env.STORYBLOK_MANAGEMENT
  if (!token) throw new Error('Per caricare in Storyblok serve STORYBLOK_MANAGEMENT.')
  const res = await fetch(`${MAPI}${percorso}`, {
    ...init,
    headers: { Authorization: token, 'Content-Type': 'application/json', ...init.headers },
  })
  if (!res.ok) throw new Error(`Storyblok ${init.method || 'GET'} ${percorso}: ${res.status} ${await res.text()}`)
  return res.json()
}

/** Id della cartella degli asset con quel nome sotto `padre` (la crea se manca). */
async function cartellaAsset(nome, padre = null) {
  const { asset_folders: cartelle } = await storyblok('/asset_folders/')
  const trovata = cartelle.find((c) => c.name === nome && (c.parent_id ?? null) === padre)
  if (trovata) return trovata.id
  const { asset_folder: nuova } = await storyblok('/asset_folders/', {
    method: 'POST',
    body: JSON.stringify({ asset_folder: { name: nome, parent_id: padre } }),
  })
  return nuova.id
}

/** Carica un file negli asset: richiesta firmata, invio a S3, conferma. */
async function caricaAsset({ percorso, size }, cartellaId) {
  const nome = percorso.split('/').pop()
  const { size: byte } = await stat(percorso)
  const firmato = await storyblok('/assets/', {
    method: 'POST',
    body: JSON.stringify({ filename: nome, size, asset_folder_id: cartellaId, validate_upload: 1 }),
  })
  const form = new FormData()
  for (const [chiave, valore] of Object.entries(firmato.fields)) form.append(chiave, valore)
  form.append('file', new Blob([await readFile(percorso)], { type: 'image/png' }), nome)
  const s3 = await fetch(firmato.post_url, { method: 'POST', body: form })
  if (!s3.ok) throw new Error(`Caricamento di ${nome} non riuscito: ${s3.status}`)
  await storyblok(`/assets/${firmato.id}/finish_upload`)
  console.log(`↑ ${nome} (${Math.round(byte / 1024)} KB) → https:${firmato.pretty_url ?? ''}`)
}

const opzioni = argomenti()
const file = await fotografa(opzioni)
if (opzioni.carica) {
  const radice = await cartellaAsset(CARTELLA)
  const cartella = await cartellaAsset(opzioni.pagina, radice)
  for (const creativita of file) await caricaAsset(creativita, cartella)
}
console.log(`\n${file.length} creatività per ${opzioni.pagina}.`)
