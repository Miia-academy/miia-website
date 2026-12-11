/* eslint-disable @typescript-eslint/no-unused-vars -- main() is called by Google Ads */
/**
 * Script da incollare in Google Ads: Strumenti → Azioni collettive → Script → +.
 * Ogni notte manda al sito la spesa per campagna e per giorno degli ultimi 30
 * giorni (i giorni già inviati si riscrivono, perché Google assesta i numeri).
 *
 * Prima di salvarlo:
 * 1. in SITE_URL l'indirizzo del sito (produzione: https://miia.it);
 * 2. in KEY lo stesso valore della variabile ADV_INGEST_SECRET su Vercel.
 * Poi "Autorizza", "Anteprima" per provarlo e frequenza "Ogni giorno", di notte.
 */
var SITE_URL = 'https://miia.it'
var KEY = 'INCOLLA_QUI_ADV_INGEST_SECRET'

function main() {
  var query =
    'SELECT segments.date, campaign.id, campaign.name, campaign.advertising_channel_type, ' +
    'metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions ' +
    'FROM campaign WHERE segments.date DURING LAST_30_DAYS AND metrics.impressions > 0'
  var rows = []
  var report = AdsApp.search(query)
  while (report.hasNext()) {
    var r = report.next()
    rows.push({
      giorno: r.segments.date,
      campagna_id: String(r.campaign.id),
      campagna: r.campaign.name,
      tipo: r.campaign.advertisingChannelType,
      spesa: Number(r.metrics.costMicros || 0) / 1000000,
      impression: Number(r.metrics.impressions || 0),
      clic: Number(r.metrics.clicks || 0),
      conversioni: Number(r.metrics.conversions || 0),
    })
  }
  var response = UrlFetchApp.fetch(SITE_URL + '/api/admin/adv/google', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-miia-key': KEY },
    payload: JSON.stringify({ rows: rows }),
    muteHttpExceptions: true,
  })
  Logger.log('Righe inviate: ' + rows.length + ' · risposta ' + response.getResponseCode() + ' ' + response.getContentText())
  if (response.getResponseCode() !== 200) throw new Error('Invio non riuscito')
}
