// The reasons of the triage, written in English by backend/triage.py, in the language of the interface.
// A reason this file does not know is shown as it is.

import { attackName } from './format.ts'
import type { Lang } from './i18n.ts'

// The reasons of the rules (NOISE_RULES and NOT_IP in backend/triage.py)
const RULE_REASONS: Record<string, string> = {
  'informational rule: describes normal activity': 'règle informative : décrit une activité normale',
  'TLS fingerprint shared by many ordinary programs': 'empreinte TLS partagée par beaucoup de programmes ordinaires',
  'DNS query to a top-level domain, without a known threat': 'requête DNS vers un domaine de premier niveau, sans menace connue',
  'ordinary software identifying itself': "un logiciel ordinaire qui s'identifie",
  'Kerberos protocol anomaly': 'anomalie du protocole Kerberos',
  'application protocol anomaly': 'anomalie de protocole applicatif',
  'QUIC protocol anomaly': 'anomalie du protocole QUIC',
  'SMB protocol anomaly': 'anomalie du protocole SMB',
  'ICMP protocol anomaly': 'anomalie du protocole ICMP',
  'not IP traffic: the sensor could not decode the frame': "trafic non IP : le capteur n'a pas pu décoder la trame",
  'no model trained yet: the analysts see every alert': "aucun modèle entraîné : les analystes voient toutes les alertes",
  'looks like a false alarm': 'ressemble à une fausse alerte',
}

// The reasons of the checkpoint, with a value in them
const PATTERNS: [RegExp, (match: RegExpMatchArray) => string][] = [
  [/^looks like (.+)$/, (m) => `ressemble à ${attackName(m[1], 'fr')}`],
  [/^signature new to the model \((\d+) alerts of it in the training\)$/,
    (m) => `signature nouvelle pour le modèle (${m[1]} alertes à l'entraînement)`],
  [/^burst: (\d+) alerts from this source in the last minute$/,
    (m) => `rafale : ${m[1]} alertes de cette source dans la dernière minute`],
]

export function triageReason(reason: string, lang: Lang): string {
  // The attack is named as everywhere else in the interface (format.ts)
  if (lang === 'en') return reason.replace(/^looks like (.+)$/, (_, attack: string) => `looks like ${attackName(attack, 'en')}`)
  const french = RULE_REASONS[reason] ?? PATTERNS.map(([pattern, write]) => {
    const match = reason.match(pattern)
    return match ? write(match) : null
  }).find(Boolean)
  // French puts a non-breaking space before a colon
  return (french ?? reason).replace(' :', ' :')
}
