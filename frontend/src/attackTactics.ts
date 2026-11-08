// The tactics of MITRE ATT&CK (Enterprise), in the order of its matrix, and the technique of each attack of
// CIC-IDS-2017 as the classifier names it. Their names, in each language, are in i18n.ts.

export type TacticId =
  | 'reconnaissance' | 'resource_development' | 'initial_access' | 'execution' | 'persistence'
  | 'privilege_escalation' | 'defense_evasion' | 'credential_access' | 'discovery' | 'lateral_movement'
  | 'collection' | 'command_and_control' | 'exfiltration' | 'impact'

// The colour of a tactic in which an attack of the data set falls; the others are never lit
export const TACTICS: { id: TacticId; code: string; tone: string }[] = [
  { id: 'reconnaissance', code: 'TA0043', tone: 'var(--chart-escalated)' },
  { id: 'resource_development', code: 'TA0042', tone: 'var(--status-closed)' },
  { id: 'initial_access', code: 'TA0001', tone: 'var(--severity-medium)' },
  { id: 'execution', code: 'TA0002', tone: 'var(--chart-pink)' },
  { id: 'persistence', code: 'TA0003', tone: 'var(--status-closed)' },
  { id: 'privilege_escalation', code: 'TA0004', tone: 'var(--status-closed)' },
  { id: 'defense_evasion', code: 'TA0005', tone: 'var(--status-closed)' },
  { id: 'credential_access', code: 'TA0006', tone: 'var(--chart-violet)' },
  { id: 'discovery', code: 'TA0007', tone: 'var(--status-closed)' },
  { id: 'lateral_movement', code: 'TA0008', tone: 'var(--status-closed)' },
  { id: 'collection', code: 'TA0009', tone: 'var(--status-closed)' },
  { id: 'command_and_control', code: 'TA0011', tone: 'var(--chart-teal)' },
  { id: 'exfiltration', code: 'TA0010', tone: 'var(--status-closed)' },
  { id: 'impact', code: 'TA0040', tone: 'var(--severity-high)' },
]

// Each attack in the tactic it serves, with its technique: a port scan from outside is active scanning, a web
// attack exploits a public application, the infiltration made a user run a file, brute force and Heartbleed take
// credentials, the botnet talks to its master, a denial of service is an impact
export const ATTACK_TECHNIQUES: Record<string, { tactic: TacticId; technique: string }> = {
  PortScan: { tactic: 'reconnaissance', technique: 'T1595' },
  'Web Attack - XSS': { tactic: 'initial_access', technique: 'T1190' },
  'Web Attack - Sql Injection': { tactic: 'initial_access', technique: 'T1190' },
  Infiltration: { tactic: 'execution', technique: 'T1204' },
  'FTP-Patator': { tactic: 'credential_access', technique: 'T1110' },
  'SSH-Patator': { tactic: 'credential_access', technique: 'T1110' },
  'Web Attack - Brute Force': { tactic: 'credential_access', technique: 'T1110' },
  Heartbleed: { tactic: 'credential_access', technique: 'T1212' },
  Bot: { tactic: 'command_and_control', technique: 'T1071' },
  DDoS: { tactic: 'impact', technique: 'T1498' },
  'DoS Hulk': { tactic: 'impact', technique: 'T1499' },
  'DoS GoldenEye': { tactic: 'impact', technique: 'T1499' },
  'DoS slowloris': { tactic: 'impact', technique: 'T1499' },
  'DoS Slowhttptest': { tactic: 'impact', technique: 'T1499' },
}

export function tacticOf(attack: string) {
  const id = ATTACK_TECHNIQUES[attack]?.tactic
  return TACTICS.find((tactic) => tactic.id === id) ?? null
}
