/**
 * Creatività per le ADV dalla Copertina di una pagina.
 *
 * Parte da solo alla pubblicazione in Storyblok (pages/api/creativita.ts avvia
 * il workflow "Genera creatività"), oppure a mano dal workflow.
 *
 * 1. Fotografa /creativita/<codice>/<pagina> del sito nei 4 formati ADV, per la
 *    predefinita e per ogni Variante (la copertina vera, senza menu né banner).
 * 2. Storyblok: la 1200x630 della predefinita è la meta image della pagina, un
 *    solo asset per pagina nella cartella "Creatività", sostituito se cambia.
 *    Se la pagina non la usa ancora, la mette nel campo Immagine e ripubblica
 *    (solo se non ci sono modifiche non pubblicate, altrimenti la lascia nella bozza).
 * 3. Drive: i 4 formati di ogni Variante in Creatività / "<pagina> - <id>" /
 *    <id>-<formato>.png; un file che esiste già viene sostituito (Drive tiene le versioni).
 *
 * Se l'impronta della Copertina è quella dell'ultima volta non rifà niente
 * (--forza per rifare comunque): così la ripubblicazione del punto 2 non lo riavvia.
 *
 *   node scripts/creativita.mjs --pagina corsi/interior-design --sito https://www.miia.it [--impronta abc] [--forza]
 *
 * Variabili: STORYBLOK_MANAGEMENT, GOOGLE_SERVICE_ACCOUNT_JSON, DRIVE_CARTELLA
 * (id della cartella Creatività, facoltativa), VERCEL_AUTOMATION_BYPASS_SECRET per le anteprime.
 */
import { createHash, createSign } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

// Dimensioni CSS × densità: il testo si impagina come su un telefono, l'immagine esce nitida.
// Le stesse di CREATIVE_FORMATS in modules/cover.ts.
const FORMATI = [
  { width: 1200, height: 630, scale: 1 },
  { width: 540, height: 540, scale: 2 },
  { width: 540, height: 675, scale: 2 },
  { width: 540, height: 960, scale: 2 },
].map((f) => ({ ...f, nome: `${f.width * f.scale}x${f.height * f.scale}` }))
const META = FORMATI[0]

const SPACE = 311109
const MAPI = `https://mapi.storyblok.com/v1/spaces/${SPACE}`
const CARTELLA_ASSET = 'Creatività'
const CARTELLA_DRIVE = process.env.DRIVE_CARTELLA || '1lRTYkG9ga619ydkeDbqiVNPngUvMuY2r'
const PREDEFINITA = 'predefinita'
/** Tentativi per trovare la Copertina sul sito appena pubblicato, e attesa tra uno e l'altro. */
const TENTATIVI = 4
const ATTESA = 20_000

function argomenti() {
  const args = process.argv.slice(2)
  const valore = (nome) => {
    const i = args.indexOf(`--${nome}`)
    return i >= 0 ? args[i + 1] : undefined
  }
  const pagina = (valore('pagina') || '').replace(/^\/+|\/+$/g, '')
  const sito = (valore('sito') || process.env.BASE_URL || '').replace(/\/+$/, '')
  if (!pagina || !sito) {
    console.error(
      'Uso: node scripts/creativita.mjs --pagina corsi/interior-design --sito https://… [--impronta x] [--forza]',
    )
    process.exit(1)
  }
  return { pagina, sito, impronta: valore('impronta') || '', forza: args.includes('--forza') }
}

/** Percorso della pagina dopo il codice: "home" è la radice. */
const percorso = (pagina) => (pagina === 'home' ? '' : `/${pagina}`)

/** Nome della pagina nei file: "corsi/interior-design" → "corsi-interior-design". */
const nomePagina = (pagina) => pagina.replace(/\//g, '-')

// ---------------------------------------------------------------- Fotografie

async function fotografa({ pagina, sito }) {
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  const browser = await chromium.launch()
  const headers = bypass ? { 'x-vercel-protection-bypass': bypass, 'x-vercel-set-bypass-cookie': 'true' } : undefined
  const cartella = join('creativita', nomePagina(pagina))
  await mkdir(cartella, { recursive: true })

  // I codici delle Varianti li scrive la pagina della predefinita
  // Subito dopo la pubblicazione il sito può avere ancora la versione vecchia:
  // se la Copertina non c'è, aspettiamo e riproviamo
  const prima = await browser.newPage({ extraHTTPHeaders: headers })
  let codici = null
  for (let tentativo = 1; tentativo <= TENTATIVI && codici === null; tentativo++) {
    if (tentativo > 1) {
      console.log(`  Copertina non ancora sul sito, riprovo tra ${ATTESA / 1000} secondi (${tentativo}/${TENTATIVI})`)
      await new Promise((r) => setTimeout(r, ATTESA))
    }
    const risposta = await prima.goto(`${sito}/creativita/${PREDEFINITA}${percorso(pagina)}`, {
      waitUntil: 'networkidle',
    })
    if (!risposta?.ok()) continue
    codici = await prima
      .locator('[data-cover-codes]')
      .first()
      .getAttribute('data-cover-codes', { timeout: 5000 })
      .catch(() => null)
  }
  if (codici === null) throw new Error(`Nella pagina ${pagina} non c'è un blocco Copertina.`)
  await prima.close()

  const file = []
  for (const codice of [PREDEFINITA, ...codici.split(',').filter(Boolean)]) {
    for (const formato of FORMATI) {
      const scheda = await browser.newPage({
        viewport: { width: formato.width, height: formato.height },
        deviceScaleFactor: formato.scale,
        extraHTTPHeaders: headers,
      })
      await scheda.goto(`${sito}/creativita/${codice}${percorso(pagina)}`, { waitUntil: 'networkidle' })
      await scheda.evaluate(() => document.fonts.ready)
      // Le misure del testo ADV arrivano dopo il caricamento (adTypeSizes)
      await scheda.waitForSelector('.cover-ad[style*="--ad-title"]', { timeout: 5000 }).catch(() => {})
      const path = join(cartella, `${codice}-${formato.nome}.png`)
      await scheda.screenshot({ path })
      await scheda.close()
      file.push({ codice, formato, path })
      console.log(`✓ ${path}`)
    }
  }
  await browser.close()
  return file
}

// ---------------------------------------------------------------- Storyblok

async function storyblok(path, init = {}) {
  const token = process.env.STORYBLOK_MANAGEMENT
  if (!token) throw new Error('Serve STORYBLOK_MANAGEMENT.')
  const res = await fetch(`${MAPI}${path}`, {
    ...init,
    headers: { Authorization: token, 'Content-Type': 'application/json', ...init.headers },
  })
  if (!res.ok) throw new Error(`Storyblok ${init.method || 'GET'} ${path}: ${res.status} ${await res.text()}`)
  return res.status === 204 ? {} : res.json()
}

/** Id della cartella degli asset "Creatività" (la crea se manca). */
async function cartellaAsset() {
  const { asset_folders: cartelle } = await storyblok('/asset_folders/')
  const trovata = cartelle.find((c) => c.name === CARTELLA_ASSET && !c.parent_id)
  if (trovata) return trovata.id
  const { asset_folder: nuova } = await storyblok('/asset_folders/', {
    method: 'POST',
    body: JSON.stringify({ asset_folder: { name: CARTELLA_ASSET } }),
  })
  return nuova.id
}

/** L'asset della meta image della pagina, se esiste già. */
async function assetEsistente(cartella, nome) {
  const { assets } = await storyblok(`/assets/?in_folder=${cartella}&search=${encodeURIComponent(nome)}&per_page=100`)
  return (assets || []).find((a) => a.filename?.endsWith(`/${nome}`))
}

/** Carica (o sostituisce, con `id`) un PNG negli asset: richiesta firmata, invio, conferma. */
async function caricaAsset(path, nome, formato, cartella, id) {
  const firmato = await storyblok('/assets/', {
    method: 'POST',
    body: JSON.stringify({
      filename: nome,
      size: `${formato.width * formato.scale}x${formato.height * formato.scale}`,
      asset_folder_id: cartella,
      validate_upload: 1,
      ...(id ? { id } : {}),
    }),
  })
  const form = new FormData()
  for (const [chiave, valore] of Object.entries(firmato.fields)) form.append(chiave, valore)
  form.append('file', new Blob([await readFile(path)], { type: 'image/png' }), nome)
  const s3 = await fetch(firmato.post_url, { method: 'POST', body: form })
  if (!s3.ok) throw new Error(`Caricamento di ${nome} non riuscito: ${s3.status}`)
  await storyblok(`/assets/${firmato.id}/finish_upload`)
  return storyblok(`/assets/${firmato.id}`)
}

/** Storia della pagina dal suo percorso completo. */
async function storia(pagina) {
  // Una cartella e la sua pagina principale hanno lo stesso percorso ("corsi" e
  // "corsi/"): cerchiamo prima con la barra finale e scartiamo sempre le cartelle
  let trovata
  for (const slug of [`${pagina}/`, pagina]) {
    const { stories } = await storyblok(`/stories/?with_slug=${encodeURIComponent(slug)}`)
    trovata = (stories || []).find((s) => !s.is_folder && s.full_slug.replace(/\/+$/, '') === pagina)
    if (trovata) break
  }
  if (!trovata) throw new Error(`Pagina ${pagina} non trovata in Storyblok.`)
  const { story } = await storyblok(`/stories/${trovata.id}`)
  return story
}

/** True se la Copertina è quella dell'ultima volta (impronta salvata nel titolo della meta image). */
async function giaFatta({ pagina, impronta, forza }) {
  if (!impronta || forza) return false
  const esistente = await assetEsistente(await cartellaAsset(), `${nomePagina(pagina)}.png`)
  return esistente?.title === impronta
}

/**
 * Meta image: un asset per pagina, sostituito se cambia. Se il campo Immagine
 * della pagina non punta già a quell'asset, lo aggiorna e ripubblica.
 */
async function metaImage({ pagina }, path) {
  const cartella = await cartellaAsset()
  const nome = `${nomePagina(pagina)}.png`
  const esistente = await assetEsistente(cartella, nome)
  const asset = await caricaAsset(path, nome, META, cartella, esistente?.id)
  console.log(`↑ meta image ${asset.filename}`)

  const story = await storia(pagina)
  if (story.content?.image?.id === asset.id && story.content?.image?.filename === asset.filename) {
    console.log('  La pagina usa già questa immagine: nessuna ripubblicazione.')
    return asset
  }
  const content = {
    ...story.content,
    image: {
      id: asset.id,
      filename: asset.filename,
      fieldtype: 'asset',
      alt: story.content?.title || '',
      name: '',
      title: '',
    },
  }
  // Con modifiche non pubblicate non pubblichiamo: andrebbero online anche quelle
  const pubblica = story.published && !story.unpublished_changes
  await storyblok(`/stories/${story.id}`, {
    method: 'PUT',
    body: JSON.stringify({ story: { content }, publish: pubblica ? 1 : 0 }),
  })
  console.log(
    pubblica
      ? '  Immagine messa nella pagina e ripubblicata.'
      : '  Immagine messa nella bozza: andrà online alla prossima pubblicazione.',
  )
  return asset
}

// ---------------------------------------------------------------- Drive

/** Token di accesso a Drive dal service account (JWT firmato con la sua chiave). */
async function tokenDrive() {
  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!json) throw new Error('Serve GOOGLE_SERVICE_ACCOUNT_JSON.')
  const chiave = JSON.parse(json)
  const adesso = Math.floor(Date.now() / 1000)
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const corpo = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: chiave.client_email,
    scope: 'https://www.googleapis.com/auth/drive',
    aud: 'https://oauth2.googleapis.com/token',
    iat: adesso,
    exp: adesso + 3600,
  })}`
  const firma = createSign('RSA-SHA256').update(corpo).sign(chiave.private_key, 'base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${corpo}.${firma}`,
    }),
  })
  if (!res.ok) throw new Error(`Accesso a Drive non riuscito: ${res.status} ${await res.text()}`)
  return (await res.json()).access_token
}

async function drive(token, path, init = {}) {
  const sep = path.includes('?') ? '&' : '?'
  const res = await fetch(`https://www.googleapis.com${path}${sep}supportsAllDrives=true`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...init.headers },
  })
  if (!res.ok) throw new Error(`Drive ${init.method || 'GET'} ${path}: ${res.status} ${await res.text()}`)
  return res.json()
}

const virgolette = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

/** File o cartella con quel nome dentro `padre`, se c'è. */
async function cercaDrive(token, padre, nome, cartella) {
  const q = [`'${padre}' in parents`, `name = '${virgolette(nome)}'`, 'trashed = false']
  if (cartella) q.push("mimeType = 'application/vnd.google-apps.folder'")
  const { files } = await drive(
    token,
    `/drive/v3/files?q=${encodeURIComponent(q.join(' and '))}&fields=files(id,md5Checksum)&includeItemsFromAllDrives=true&corpora=allDrives`,
  )
  return files?.[0]
}

async function cartellaDrive(token, padre, nome) {
  const trovata = await cercaDrive(token, padre, nome, true)
  if (trovata) return trovata.id
  const nuova = await drive(token, '/drive/v3/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome, parents: [padre], mimeType: 'application/vnd.google-apps.folder' }),
  })
  return nuova.id
}

/** Carica un PNG in Drive: se c'è già lo sostituisce (se uguale non lo tocca). */
async function caricaDrive(token, padre, nome, path) {
  const dati = await readFile(path)
  const esistente = await cercaDrive(token, padre, nome, false)
  if (esistente?.md5Checksum === createHash('md5').update(dati).digest('hex')) return 'uguale'
  if (esistente) {
    await drive(token, `/upload/drive/v3/files/${esistente.id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'image/png' },
      body: dati,
    })
    return 'sostituito'
  }
  const confine = 'creativita'
  const corpo = Buffer.concat([
    Buffer.from(
      `--${confine}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name: nome, parents: [padre] })}\r\n` +
        `--${confine}\r\nContent-Type: image/png\r\n\r\n`,
    ),
    dati,
    Buffer.from(`\r\n--${confine}--`),
  ])
  await drive(token, '/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${confine}` },
    body: corpo,
  })
  return 'nuovo'
}

async function salvaInDrive({ pagina }, file) {
  const varianti = file.filter((f) => f.codice !== PREDEFINITA)
  if (varianti.length === 0) return console.log('Nessuna Variante: niente da mettere in Drive.')
  const token = await tokenDrive()
  const cartelle = new Map()
  for (const { codice, formato, path } of varianti) {
    if (!cartelle.has(codice))
      cartelle.set(codice, await cartellaDrive(token, CARTELLA_DRIVE, `${nomePagina(pagina)} - ${codice}`))
    const nome = `${codice}-${formato.nome}.png`
    const esito = await caricaDrive(token, cartelle.get(codice), nome, path)
    console.log(`↑ Drive ${nomePagina(pagina)} - ${codice}/${nome} (${esito})`)
  }
}

// ---------------------------------------------------------------- Avvio

const opzioni = argomenti()
if (await giaFatta(opzioni)) {
  console.log(`Copertina di ${opzioni.pagina} invariata dall'ultima volta: niente da rifare (--forza per rifare).`)
} else {
  const file = await fotografa(opzioni)
  const meta = file.find((f) => f.codice === PREDEFINITA && f.formato === META)
  const asset = await metaImage(opzioni, meta.path)
  await salvaInDrive(opzioni, file)
  // L'impronta si salva alla fine: se qualcosa non riesce, la volta dopo si rifà tutto
  if (opzioni.impronta) {
    await storyblok(`/assets/${asset.id}`, {
      method: 'PUT',
      body: JSON.stringify({ asset: { title: opzioni.impronta } }),
    })
  }
  console.log(`\n${file.length} creatività per ${opzioni.pagina}.`)
}
