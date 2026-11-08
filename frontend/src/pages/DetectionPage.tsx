import { useQuery } from '@tanstack/react-query'
import {
  IconAlertOctagon,
  IconAlertTriangle,
  IconArrowRight,
  IconBulb,
  IconChevronLeft,
  IconChevronRight,
  IconCircleCheck,
  IconLoader2,
  IconPlayerPlay,
  IconRefresh,
  IconRobot,
  IconServerOff,
  type TablerIcon,
} from '@tabler/icons-react'
import { useState, type CSSProperties } from 'react'
import { TONES, VERDICTS, VERDICT_TONES } from '../alertValues.ts'
import { countOf, fetchTriage, type Advice, type EvaluationSuite, type LlmEvaluation, type SignatureFigures, type TriageReport } from '../api.ts'
import { Bead, BarList, ShareBar, SplitBar } from '../components/charts.tsx'
import { Columns } from '../components/Columns.tsx'
import { GlassIcon } from '../components/GlassIcon.tsx'
import { FilterChip } from '../components/FilterBar.tsx'
import { GlowButton } from '../components/GlowButton.tsx'
import { JobProgress } from '../components/JobProgress.tsx'
import { Empty, Facts, PageMessage, Section } from '../components/Panels.tsx'
import { attackName, formatDateTime, formatNumber, formatShare, weekdayOf, WEEKDAYS } from '../format.ts'
import { useI18n, type Messages } from '../i18n.ts'
import { useJob } from '../jobs.ts'
import { triageReason } from '../triageReasons.ts'
import { alertsHref, incidentsHref } from './index.ts'

const REFRESH_MS = 30000
// Read again once a retraining or an evaluation is done
const AFTER_A_JOB = ['triage', 'dashboard']
const SUITES: EvaluationSuite[] = ['titles', 'incidents', 'assistant', 'second_opinion', 'verdicts']
const RULES_PAGE = 12
type RuleSort = 'alerts' | 'escalated' | 'last'
const RULE_SORTS: RuleSort[] = ['escalated', 'last']

const ADVICE_ICONS: Record<Advice['tone'], TablerIcon> = {
  critical: IconAlertOctagon,
  warning: IconAlertTriangle,
  info: IconBulb,
}

const ADVICE_TONES: Record<Advice['tone'], string> = {
  critical: 'var(--severity-critical)',
  warning: 'var(--severity-high)',
  info: 'var(--chart-escalated)',
}

// Where a piece of advice leads: a list filtered for it, or a section of this page
function adviceAction(item: Advice, t: Messages): { href?: string; section?: string; label: string } | null {
  const a = t.detection.actions
  switch (item.kind) {
    case 'critical_attacks':
      return { href: incidentsHref({ kind: 'attack', status: 'open' }), label: a.seeAttacks }
    case 'review_waiting':
      return { href: alertsHref({ review: 'waiting' }), label: a.check }
    case 'noisy_signature':
      return { href: alertsHref({ signature: item.signature }), label: a.seeAlerts }
    case 'bursts':
      return { href: incidentsHref({ kind: 'burst', status: 'open' }), label: a.seeIncidents }
    case 'new_signatures':
      return { href: incidentsHref({ kind: 'new_signature', status: 'open' }), label: a.seeIncidents }
    case 'retrain_ready':
      return { section: 'retraining', label: a.retrain }
    case 'model_failing':
    case 'model_paused':
      return { section: 'health', label: a.seeHealth }
    case 'evaluate_models':
      return { section: 'evaluations', label: a.evaluate }
    default:
      return null
  }
}

// What the team could do next, the most urgent first: each piece of advice is a fact the API counted
function Recommendations({ items }: { items: Advice[] }) {
  const { lang, t } = useI18n()
  return (
    <Section id="advice" title={t.detection.recommendations}>
      {items.length === 0 ? (
        <div className="panel-body">
          <span className="state">
            <IconCircleCheck size={16} stroke={2} className="text-[var(--severity-low)]" />
            {t.detection.allClear}
          </span>
        </div>
      ) : (
        <ul className="advice-list">
          {items.map((item, index) => {
            const Icon = ADVICE_ICONS[item.tone]
            const text = t.detection.advice[item.kind]
            const action = adviceAction(item, t)
            return (
              <li key={`${item.kind}-${index}`} className="advice" style={{ '--tone': ADVICE_TONES[item.tone] } as CSSProperties}>
                <GlassIcon icon={Icon} className="advice-icon" />
                <div className="advice-body">
                  <strong className="advice-title">{text.title(item, lang)}</strong>
                  <span className="advice-detail">{text.detail(item, lang)}</span>
                </div>
                {action?.href && (
                  <a className="glow-btn glow-btn-sm toolbar-btn advice-action" href={action.href}>
                    {action.label}
                    <IconArrowRight size={13} stroke={2} />
                  </a>
                )}
                {action?.section && (
                  <GlowButton size="sm" className="toolbar-btn advice-action"
                    onClick={() => document.getElementById(action.section!)?.scrollIntoView({ block: 'start' })}>
                    {action.label}
                    <IconArrowRight size={13} stroke={2} />
                  </GlowButton>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

// The detection rules of the sensor that raised alerts: what each one raised, what the triage did with its alerts,
// what the analysts concluded. A row opens its alerts.
function DetectionRules({ signatures, newBelow }: { signatures: SignatureFigures[]; newBelow: number }) {
  const { lang, t } = useI18n()
  const [sort, setSort] = useState<RuleSort>('alerts')
  const [page, setPage] = useState(0)
  const [openFilter, setOpenFilter] = useState<string | null>(null)
  const number = (value: number) => formatNumber(value, lang)
  const r = t.detection.rulesTable
  const sorted = [...signatures].sort((a, b) =>
    sort === 'last' ? (b.last_detected ?? '').localeCompare(a.last_detected ?? '') : b[sort] - a[sort])
  const pageCount = Math.max(1, Math.ceil(sorted.length / RULES_PAGE))
  const rows = sorted.slice(page * RULES_PAGE, (page + 1) * RULES_PAGE)

  return (
    <Section
      id="rules"
      title={t.detection.rules}
      aside={
        <FilterChip
          filterKey="rules-sort"
          label={r.sort}
          allLabel={r.sorts.alerts}
          total={undefined}
          value={sort === 'alerts' ? undefined : sort}
          showCounts={false}
          options={RULE_SORTS.map((value) => ({ value, label: r.sorts[value], count: undefined }))}
          open={openFilter === 'rules-sort'}
          onOpenChange={setOpenFilter}
          onSelect={(value) => {
            setSort((value as RuleSort | undefined) ?? 'alerts')
            setPage(0)
          }}
        />
      }
    >
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>{r.columns.rule}</th>
              <th>{r.columns.severity}</th>
              <th className="text-right">{r.columns.alerts}</th>
              <th>{r.columns.handling}</th>
              <th>{r.columns.verdicts}</th>
              <th>{r.columns.last}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((signature) => {
              const href = alertsHref({ signature: signature.signature })
              const verdicts = VERDICTS.filter((verdict) => signature.verdicts[verdict])
              // The classifier only sees what the rules let through: its training matters only for those alerts
              const reachesClassifier = signature.alerts > signature.rules
              const fresh = signature.in_training < newBelow
              return (
                <tr
                  key={`${signature.signature_id}-${signature.signature}`}
                  className="alert-row"
                  onClick={(event) => {
                    const target = event.target as Element
                    if (!target.closest('a') && !window.getSelection()?.toString()) window.location.hash = href
                  }}
                >
                  <td className="rule-cell">
                    <a className="row-link font-medium" href={href} title={signature.signature}>
                      {lang === 'fr' ? signature.title_fr : signature.title_en}
                    </a>
                    <span className="incident-sub">{signature.signature}</span>
                    <span className="rule-training">
                      {!reachesClassifier ? r.rulesOnly : fresh ? (
                        <span className="state">
                          <Bead tone="var(--chart-look)" />
                          {r.newToModel(signature.in_training)}
                        </span>
                      ) : (
                        r.inTraining(signature.in_training)
                      )}
                    </span>
                  </td>
                  <td>
                    <span className="severity">
                      <span className="severity-dot" style={{ '--tone': `var(--severity-${signature.severity})` } as CSSProperties} />
                      {t.severity[signature.severity]}
                    </span>
                  </td>
                  <td className="text-right font-mono text-[0.74rem] tabular-nums">{number(signature.alerts)}</td>
                  <td className="handling-cell">
                    <SplitBar
                      parts={[
                        { key: 'rules', tone: TONES.rules, value: signature.rules, title: `${r.handling.rules}${t.filterSeparator}${number(signature.rules)}` },
                        { key: 'model', tone: TONES.model, value: signature.model, title: `${r.handling.model}${t.filterSeparator}${number(signature.model)}` },
                        { key: 'escalated', tone: TONES.escalated, value: signature.escalated, title: `${r.handling.escalated}${t.filterSeparator}${number(signature.escalated)}` },
                      ]}
                    />
                    <span className="handling-text">
                      {signature.escalated
                        ? r.escalatedShare(formatShare(signature.escalated / signature.alerts, lang))
                        : signature.rules === signature.alerts ? r.allRules : r.allClosed}
                    </span>
                  </td>
                  <td>
                    {verdicts.length ? (
                      <span className="verdict-counts">
                        {verdicts.map((verdict) => (
                          <span key={verdict} className="state" title={t.verdicts[verdict]}>
                            <Bead tone={VERDICT_TONES[verdict]} />
                            {number(signature.verdicts[verdict])}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="text-text-tertiary">–</span>
                    )}
                  </td>
                  <td className="font-mono text-[0.72rem] whitespace-nowrap text-text-secondary tabular-nums">
                    {formatDateTime(signature.last_detected)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="panel-footer">
        <span className="px-1 font-mono text-[0.7rem] text-text-tertiary">{r.summary(signatures.length, page + 1, pageCount)}</span>
        <div className="flex gap-2">
          <GlowButton size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <IconChevronLeft size={14} stroke={2} />
            {t.previous}
          </GlowButton>
          <GlowButton size="sm" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>
            {t.next}
            <IconChevronRight size={14} stroke={2} />
          </GlowButton>
        </div>
      </div>
    </Section>
  )
}

// A share in a track, and the figure after it, for a table of the evaluation
function Rate({ value, tone }: { value: number | null; tone: string }) {
  const { lang } = useI18n()
  if (value === null) return <span className="text-text-tertiary">–</span>
  return (
    <span className="rate">
      <ShareBar fraction={value} tone={tone} />
      <span className="rate-value">{formatShare(value, lang)}</span>
    </span>
  )
}

function DayEvaluation({ evaluation }: { evaluation: NonNullable<TriageReport['classifier']['evaluation']> }) {
  const { lang, t } = useI18n()
  const c = t.detection
  const days = [...evaluation.unseen_days].sort(
    (a, b) => WEEKDAYS.indexOf(weekdayOf(a.day) ?? 'sunday') - WEEKDAYS.indexOf(weekdayOf(b.day) ?? 'sunday'),
  )
  return (
    <div className="overflow-x-auto">
      <table className="mini-table">
        <thead>
          <tr>
            <th>{c.day}</th>
            <th>{c.realEscalated}</th>
            <th>{c.falseClosed}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="mini-table-group">
            <td>{c.randomTest}</td>
            <td><Rate value={evaluation.random_test.real_escalated} tone={TONES.escalated} /></td>
            <td><Rate value={evaluation.random_test.false_alarms_closed} tone={TONES.model} /></td>
          </tr>
          <tr>
            <td colSpan={3} className="mini-table-caption">{c.unseenDays}</td>
          </tr>
          {days.map((day) => {
            const weekday = weekdayOf(day.day)
            return (
              <tr key={day.day}>
                <td>
                  <span className="block font-medium">{weekday ? c.days[weekday] : day.day}</span>
                  <span className="block text-[0.72rem] text-text-tertiary">
                    {day.attacks.length ? day.attacks.map((attack) => attackName(attack, lang)).join(', ') : c.noAttack}
                  </span>
                </td>
                <td><Rate value={day.real_escalated} tone={TONES.escalated} /></td>
                <td><Rate value={day.false_alarms_closed} tone={TONES.model} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// What the classifier is, how it was trained, and how good it is on days of traffic it never saw
function Classifier({ report }: { report: TriageReport }) {
  const { lang, t } = useI18n()
  const c = t.detection
  const { classifier } = report
  const card = classifier.card
  const number = (value: number) => formatNumber(value, lang)
  return (
    <Section id="classifier" title={c.classifier}>
      {classifier.loaded && card ? (
        <>
          <Facts
            facts={[
              { label: c.algorithm, value: c.algorithmValue(card.algorithm, card.library), mono: true },
              { label: c.classes, value: c.classesValue(card.classes.length - 1) },
              { label: c.features, value: c.featuresValue(card.features) },
              {
                label: c.trainedOn,
                value: classifier.trained_on === null ? null : c.trainedOnValue(number(classifier.trained_on), classifier.signatures_in_training),
              },
              { label: c.trainedAt, value: formatDateTime(card.trained_at), mono: true },
              { label: c.iterations, value: card.iterations === null ? null : number(card.iterations), mono: true },
            ]}
          />
          {classifier.evaluation && (
            <div className="panel-body">
              <DayEvaluation evaluation={classifier.evaluation} />
            </div>
          )}
        </>
      ) : (
        <div className="panel-body">
          <Empty>{c.noModel}</Empty>
        </div>
      )}
    </Section>
  )
}

// How well the incidents follow the attacks of CIC-IDS-2017 (ml/evaluation/evaluate_incidents.py)
function IncidentGrouping({ report }: { report: TriageReport }) {
  const { lang, t } = useI18n()
  const c = t.detection
  const number = (value: number) => formatNumber(value, lang)
  const { evaluation } = report.incidents
  // Whether the second opinions of tier 3 are shown, and if not, why
  const opinion = report.second_opinion
  const opinionValue = !opinion.model
    ? c.secondOpinionNoModel
    : !opinion.measure
      ? c.secondOpinionNotMeasured(opinion.model)
      : opinion.on
        ? c.secondOpinionOn(formatShare(opinion.measure.score, lang), opinion.written)
        : c.secondOpinionBelow(formatShare(opinion.measure.score, lang), formatShare(opinion.minimum_accuracy, lang))
  return (
    <Section title={c.grouping}>
      <Facts
        facts={[
          { label: c.incidentsTotal, value: number(report.incidents.total), mono: true },
          { label: c.incidentsNamed, value: number(report.incidents.named_by_model), mono: true },
          { label: c.secondOpinion, value: opinionValue },
          ...(evaluation
            ? [
                { label: c.perPass, value: number(evaluation.incidents_per_pass), mono: true },
                { label: c.purity, value: evaluation.purity === null ? null : formatShare(evaluation.purity, lang), mono: true },
                { label: c.mixing, value: number(evaluation.mixing_attacks_per_pass), mono: true },
              ]
            : []),
        ]}
      />
      <div className="panel-body">
        {evaluation ? (
          <>
            <div className="overflow-x-auto">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>{c.attack}</th>
                    <th className="text-right">{c.incidentsPerPass}</th>
                    <th>{c.inLargest}</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(evaluation.attacks).map(([attack, split]) => (
                    <tr key={attack}>
                      <td>{attackName(attack, lang)}</td>
                      <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(split.incidents_per_pass)}</td>
                      <td><Rate value={split.share_in_largest} tone={TONES.escalated} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <Empty>{c.groupingNotMeasured}</Empty>
        )}
      </div>
    </Section>
  )
}

// The models that serve tiers 2 and 3, and what their calls gave over the last hours
function LanguageModels({ report }: { report: TriageReport }) {
  const { lang, t } = useI18n()
  const c = t.detection
  const number = (value: number) => formatNumber(value, lang)
  const { models } = report
  const tiers = (['2', '3'] as const).map((tier) => [tier, report.llm.tiers[tier]] as const)
  const outcomes: Record<string, number> = {}
  for (const [, health] of tiers) {
    for (const [outcome, count] of Object.entries(health.outcomes)) outcomes[outcome] = (outcomes[outcome] ?? 0) + count
  }
  const calls = tiers.reduce((sum, [, health]) => sum + health.calls, 0)
  return (
    <Section id="health" title={c.models} aside={<span className="panel-note">{c.healthHint(report.llm.hours)}</span>}>
      <Facts
        facts={[
          { label: c.provider, value: models.provider, mono: true },
          {
            label: c.state,
            value: (
              <span className="state">
                <Bead tone={models.available ? 'var(--severity-low)' : 'var(--status-closed)'} />
                {models.available ? c.available : c.unavailable(models.error ?? '')}
              </span>
            ),
          },
          { label: c.titlesByHand, value: number(report.titles.by_hand), mono: true },
          { label: c.titlesByModel, value: number(report.titles.by_model), mono: true },
          { label: c.titlesGivenUp, value: number(report.titles.given_up), mono: true },
        ]}
      />
      <div className="panel-body">
        <div className="overflow-x-auto">
          <table className="mini-table">
            <thead>
              <tr>
                <th>{c.tierColumn}</th>
                <th className="text-right">{c.calls}</th>
                <th>{c.succeeded}</th>
                <th className="text-right">{c.latency}</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map(([tier, health]) => (
                <tr key={tier}>
                  <td>
                    <span className="block font-medium">{c.tier(Number(tier))} · {c.tierRoles[tier]}</span>
                    <span className="block font-mono text-[0.68rem] text-text-tertiary">{health.model ?? '–'}</span>
                    {health.paused_until && (
                      <span className="block text-[0.72rem] text-accent-error">
                        {t.dashboard.paused(new Date(health.paused_until * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}
                      </span>
                    )}
                  </td>
                  <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(health.calls)}</td>
                  <td><Rate value={health.calls ? health.ok / health.calls : null} tone={TONES.model} /></td>
                  <td className="text-right font-mono text-[0.72rem] whitespace-nowrap tabular-nums">
                    {health.mean_latency_ms === null ? '–' : c.seconds((health.mean_latency_ms / 1000).toFixed(1))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {calls > 0 && (
          <>
            <div className="sub-label">{c.outcomesTitle}</div>
            <BarList
              format={number}
              bars={Object.entries(outcomes)
                .sort((a, b) => b[1] - a[1])
                .map(([outcome, count]) => ({
                  key: outcome,
                  label: c.outcomes[outcome] ?? outcome,
                  value: count,
                  tone: outcome === 'ok' ? TONES.model : outcome === 'stopped' ? TONES.rules : TONES.confirmed,
                }))}
            />
          </>
        )}
        {tiers.map(([tier, health]) => health.last_failure && (
          <p key={tier} className="health-failure">
            {c.lastFailure(
              c.tier(Number(tier)),
              formatDateTime(health.last_failure.at) ?? '',
              c.outcomes[health.last_failure.outcome] ?? health.last_failure.outcome,
            )}
            {health.last_failure.detail && <span className="block font-mono text-[0.68rem]">{health.last_failure.detail}</span>}
          </p>
        ))}
      </div>
    </Section>
  )
}

// The latest evaluation of each suite (ml/evaluation/evaluate_llm.py), and the key that runs them again
function ModelEvaluations({ evaluations, available }: { evaluations: LlmEvaluation[]; available: boolean }) {
  const { lang, t } = useI18n()
  const c = t.detection
  const evaluating = useJob('evaluate', AFTER_A_JOB)
  const latest = SUITES.map((suite) => evaluations.find((evaluation) => evaluation.suite === suite)).filter(
    (evaluation): evaluation is LlmEvaluation => evaluation !== undefined,
  )
  return (
    <Section
      id="evaluations"
      title={c.evaluations}
      aside={
        <GlowButton
          size="sm"
          className="toolbar-btn"
          title={available ? c.evaluateHint : c.evaluateUnavailable}
          disabled={!available || evaluating.running || evaluating.starting}
          onClick={evaluating.start}
        >
          <IconPlayerPlay size={14} stroke={2} />
          {c.evaluate}
        </GlowButton>
      }
    >
      <div className="panel-body">
        {latest.length ? (
          <div className="overflow-x-auto">
            <table className="mini-table">
              <thead>
                <tr>
                  <th>{c.suite}</th>
                  <th>{c.score}</th>
                  <th className="text-right">{c.cases}</th>
                </tr>
              </thead>
              <tbody>
                {latest.map((evaluation) => (
                  <tr key={evaluation.id}>
                    <td title={c.suiteHints[evaluation.suite]}>
                      <span className="block font-medium">{c.suites[evaluation.suite]}</span>
                      <span className="block font-mono text-[0.68rem] text-text-tertiary">
                        {c.tier(evaluation.tier)} · {evaluation.model ?? '–'} · {formatDateTime(evaluation.at)}
                      </span>
                    </td>
                    <td><Rate value={evaluation.score} tone={TONES.escalated} /></td>
                    <td className="text-right font-mono text-[0.72rem] tabular-nums">{formatNumber(evaluation.cases, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>{c.noEvaluation}</Empty>
        )}
        {evaluating.startError && <p className="action-error mt-3">{t.actions.failed(evaluating.startError.message)}</p>}
        {evaluating.job && (evaluating.running || evaluating.job.status === 'failed') && (
          <div className="mt-3">
            <JobProgress job={evaluating.job} />
          </div>
        )}
      </div>
    </Section>
  )
}

// The classifier retrained with the verdicts of the analysts, kept only if it does no worse (ml/triage/retrain.py)
function Retraining({ report }: { report: TriageReport }) {
  const { lang, t } = useI18n()
  const c = t.detection
  const retraining = useJob('retrain', AFTER_A_JOB)
  // The verdicts of the tier 3 model, written as an analyst's once the model is measured (backend/ai_analyst.py)
  const judging = useJob('verdicts', AFTER_A_JOB)
  const ai = report.ai_analyst
  const aiState = !ai.model
    ? c.aiVerdictsNoModel
    : !ai.measure
      ? c.aiVerdictsNotMeasured(ai.model)
      : ai.on
        ? c.aiVerdictsOn(ai.model, formatShare(ai.measure.score, lang), ai.written)
        : c.aiVerdictsBelow(formatShare(ai.measure.score, lang), formatShare(ai.minimum_accuracy, lang))
  const { usable_verdicts: usable, minimum_verdicts: minimum } = report.feedback
  const enough = usable >= minimum
  const number = (value: number) => formatNumber(value, lang)
  return (
    <Section
      id="retraining"
      title={c.retraining}
      aside={
        <span className="flex flex-wrap gap-2">
          <GlowButton
            size="sm"
            className="toolbar-btn"
            title={ai.on ? c.aiVerdictsHint : aiState}
            disabled={!ai.on || judging.running || judging.starting}
            onClick={() => judging.start()}
          >
            <IconRobot size={14} stroke={2} />
            {c.aiVerdicts}
          </GlowButton>
          <GlowButton
            size="sm"
            className="toolbar-btn"
            title={enough ? c.retrainHint : c.retrainNotEnough(minimum - usable)}
            disabled={!enough || retraining.running || retraining.starting}
            onClick={() => retraining.start()}
          >
            <IconRefresh size={14} stroke={2} />
            {c.retrain}
          </GlowButton>
        </span>
      }
    >
      <div className="panel-body">
        <div className="retrain-progress">
          <span>{c.usableVerdicts(usable, minimum)}</span>
          <ShareBar fraction={Math.min(1, usable / Math.max(minimum, 1))} tone={TONES.handled} />
        </div>
        <p className="panel-note mt-2">{aiState}</p>
        {judging.startError && <p className="action-error mt-3">{t.actions.failed(judging.startError.message)}</p>}
        {judging.job && (judging.running || judging.job.status === 'failed') && (
          <div className="mt-3">
            <JobProgress job={judging.job} />
          </div>
        )}
        {retraining.startError && <p className="action-error mt-3">{t.actions.failed(retraining.startError.message)}</p>}
        {retraining.job && (
          <div className="mt-3">
            <JobProgress job={retraining.job} />
          </div>
        )}
        {report.retrainings.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="mini-table">
              <thead>
                <tr>
                  <th>{c.retrainedAt}</th>
                  <th className="text-right">{c.verdictsColumn}</th>
                  <th>{c.outcome}</th>
                </tr>
              </thead>
              <tbody>
                {report.retrainings.map((entry) => (
                  <tr key={entry.id}>
                    <td className="font-mono text-[0.7rem] whitespace-nowrap">{formatDateTime(entry.created_at)}</td>
                    <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(entry.verdicts)}</td>
                    <td>
                      <span className="state">
                        <Bead tone={entry.promoted ? 'var(--severity-low)' : 'var(--status-closed)'} />
                        {entry.promoted ? c.promoted : c.notPromoted}
                      </span>
                      {!entry.promoted && entry.reason && (
                        <span className="block font-mono text-[0.68rem] text-text-tertiary">{entry.reason}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Section>
  )
}

// The detection page: what to do next, the detection rules and what they are worth, and the engine that sorts their
// alerts: the rules of noise, the classifier, the checkpoint, the incidents, the language models, the feedback of the
// analysts and the retraining it allows
export function DetectionPage() {
  const { lang, t } = useI18n()
  const query = useQuery({ queryKey: ['triage'], queryFn: fetchTriage, refetchInterval: REFRESH_MS })
  const number = (value: number) => formatNumber(value, lang)

  if (query.isError) return <PageMessage icon={IconServerOff}>{t.apiDown(query.error.message)}</PageMessage>
  if (query.isPending) return <PageMessage icon={IconLoader2} className="animate-spin">{t.loading}</PageMessage>

  const report = query.data
  const c = t.detection
  const { settings, feedback, classifier } = report
  const verdictsGiven = feedback.verdicts.length > 0 || feedback.reopened > 0
  const waiting = feedback.review.waiting ?? 0

  return (
    <div className="page-stack">
      <Recommendations items={report.recommendations} />
      <DetectionRules signatures={report.signatures} newBelow={settings.new_signature_below} />

      <Columns minWidth={480} gap={12}>
        <Section title={c.noise}>
          <div className="panel-body">
            <BarList
              format={number}
              bars={report.rules.map((rule) => ({
                key: rule.name,
                label: (
                  <>
                    <span className="block font-medium">{rule.name === 'not_ip' ? c.notIp : rule.name}</span>
                    <span className="block text-[0.72rem] text-text-tertiary">{triageReason(rule.reason, lang)}</span>
                  </>
                ),
                value: rule.count,
                tone: TONES.rules,
              }))}
            />
          </div>
        </Section>

        <Section title={c.checkpoint}>
          <Facts
            facts={[
              { label: c.threshold, value: c.thresholdValue(Math.round(settings.escalation_threshold * 100)) },
              { label: c.newSignature, value: c.newSignatureValue(settings.new_signature_below) },
              { label: c.burst, value: c.burstValue(settings.burst_alerts) },
            ]}
          />
          <div className="panel-body">
            <BarList
              format={number}
              bars={[
                ...(['model', 'new_signature', 'burst'] as const).map((kind) => ({
                  key: kind,
                  label: c.escalationKinds[kind],
                  value: countOf(report.escalations, kind),
                  tone: kind === 'model' ? TONES.escalated : TONES.lookAnyway,
                })),
                { key: 'closed', label: c.closedByModel, value: report.model_closed, tone: TONES.model },
              ]}
            />
          </div>
        </Section>

        <Classifier report={report} />

        {classifier.scores.length > 0 && (
          <Section title={c.scores}>
            <div className="panel-body">
              <div className="overflow-x-auto">
                <table className="mini-table">
                  <thead>
                    <tr>
                      <th>{c.label}</th>
                      <th>{c.precision}</th>
                      <th>{c.recall}</th>
                      <th className="text-right">{c.support}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classifier.scores.map((score) => (
                      <tr key={score.label}>
                        <td>{score.label === 'BENIGN' ? t.verdicts.false_positive : attackName(score.label, lang)}</td>
                        <td><Rate value={score.precision} tone={TONES.escalated} /></td>
                        <td><Rate value={score.recall} tone={TONES.escalated} /></td>
                        <td className="text-right font-mono text-[0.72rem] tabular-nums">{number(score.support)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Section>
        )}

        <IncidentGrouping report={report} />
        <LanguageModels report={report} />
        <ModelEvaluations evaluations={report.llm_evaluations} available={report.models.available} />

        <Section id="feedback" title={c.feedback}>
          {verdictsGiven ? (
            <>
              <div className="panel-body">
                <BarList
                  format={number}
                  bars={VERDICTS.map((verdict) => ({
                    key: verdict,
                    label: t.verdicts[verdict],
                    value: countOf(feedback.verdicts, verdict),
                    tone: VERDICT_TONES[verdict],
                  }))}
                />
              </div>
              <Facts facts={[{ label: c.reopened, value: number(feedback.reopened), mono: true }]} />
            </>
          ) : (
            <div className="panel-body">
              <Empty>{c.feedbackEmpty}</Empty>
            </div>
          )}
          {/* The sample of what the triage closed, for the analysts to check that it missed no attack */}
          <div className="panel-body">
            <div className="sub-label">{c.review}</div>
          </div>
          <Facts
            facts={[
              { label: c.reviewWaiting, value: number(waiting), mono: true },
              { label: c.reviewChecked, value: number(feedback.review.checked ?? 0), mono: true },
            ]}
          />
          {waiting > 0 && (
            <div className="panel-body">
              <a className="text-link text-[0.74rem]" href={alertsHref({ review: 'waiting' })}>
                {c.seeWaiting(waiting)}
                <IconArrowRight size={13} stroke={2} className="ml-1 inline" />
              </a>
            </div>
          )}
        </Section>

        <Retraining report={report} />
      </Columns>
    </div>
  )
}
