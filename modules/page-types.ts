/**
 * Story types that are pages of the site, with their own address.
 * The others (person, course, event, location, form, banner, nav, term_condition, ...)
 * are data shown inside the pages and must not answer on their own address.
 */
export const PAGE_COMPONENTS = ['page', 'article', 'project']

/** True when a story of this content type is a page of the site. */
export function isPageComponent(component: string | null | undefined): boolean {
  return PAGE_COMPONENTS.includes(component || '')
}

/**
 * Whether the catch-all route shows the story. In draft (Visual Editor, preview, local)
 * every story is shown, so data stories can still be edited; on the published site
 * only pages, articles and projects, the others are a 404.
 */
export function canShowStory(component: string | null | undefined, draft: boolean): boolean {
  return draft || isPageComponent(component)
}

/**
 * Where a person story (student or teacher) sends visitors on the published site:
 * Google already knows some of these addresses, so they land on the list page instead of a 404.
 */
export function personRedirect(fullSlug: string): string | null {
  const slug = fullSlug.replace(/^\/+|\/+$/g, '')
  if (slug.startsWith('docenti/')) return '/docenti/'
  if (slug.includes('/studenti/') || slug.startsWith('studenti/')) return '/studenti/'
  return null
}
