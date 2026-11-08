// The title of an incident: the one the medium model wrote from its facts, or one the interface composes from them

import type { IncidentKind } from './api.ts'
import { attackName } from './format.ts'
import type { Lang, Messages } from './i18n.ts'

// What a title is made of: an incident of the API, or one of a report
interface Titled {
  kind: IncidentKind
  attack: string | null
  title_en: string | null
  title_fr: string | null
  main_chain: { src: string | null; dest: string | null; title_en?: string | null; title_fr?: string | null; signature?: string } | null
}

export function incidentTitle(incident: Titled, lang: Lang, t: Messages) {
  const written = lang === 'fr' ? incident.title_fr : incident.title_en
  if (written) return written
  const chain = incident.main_chain
  const signature = (chain && ((lang === 'fr' ? chain.title_fr : chain.title_en) ?? chain.signature)) ?? '–'
  const src = chain?.src ?? '–'
  switch (incident.kind) {
    case 'attack':
      return t.incidents.titles.attack(attackName(incident.attack ?? '–', lang), src, chain?.dest ?? '–')
    case 'burst':
      return t.incidents.titles.burst(src)
    case 'new_signature':
      return t.incidents.titles.newSignature(signature)
    default:
      return t.incidents.titles.other(signature, src)
  }
}

// What the medium model wrote of it, if it did
export function incidentSummary(incident: { summary_en: string | null; summary_fr: string | null }, lang: Lang) {
  return (lang === 'fr' ? incident.summary_fr : incident.summary_en) || null
}
