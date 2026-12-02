/**
 * Lista Brevo delle aziende approvate (oggi la 30). È l'unica che dà accesso
 * all'area aziende e riceve le aziende registrate o aggiunte dalla pagina admin
 * delle inserzioni. Il valore predefinito era 43 in due punti: in Brevo la 43 è la
 * newsletter studenti, quindi senza variabile le aziende finivano lì.
 */
export const DEFAULT_BUSINESS_LIST_ID = 30

export function businessListId(env: Record<string, string | undefined> = process.env): number {
  return Number(env.BREVO_BUSINESS_LIST_ID) || Number(env.BREVO_AZIENDE_LIST_ID) || DEFAULT_BUSINESS_LIST_ID
}
