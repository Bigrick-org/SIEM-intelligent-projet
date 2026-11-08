import { IconArrowBackUp, IconEyeCheck } from '@tabler/icons-react'
import { useIncidentAction } from '../analyst.ts'
import type { IncidentDetail } from '../api.ts'
import { useI18n } from '../i18n.ts'
import { CloseMenu } from './AlertActions.tsx'
import { GlowButton } from './GlowButton.tsx'

// The buttons of the page of an incident: each one applies to every alert of the incident in a state it applies to
// (backend/actions.py): take the new ones, close the open ones with a verdict, reopen the closed ones.
export function IncidentActions({ incident }: { incident: IncidentDetail }) {
  const { t } = useI18n()
  const action = useIncidentAction(incident.id)
  const open = incident.new_alerts + incident.acknowledged_alerts

  return (
    <div className="alert-actions" role="group" aria-label={t.incidentActions.label}>
      {action.isError && <span className="action-error">{t.actions.failed(action.error.message)}</span>}
      {action.isSuccess && !action.isPending && (
        <span className="action-done">{t.incidentActions.applied(action.data.applied)}</span>
      )}
      {incident.new_alerts > 0 && (
        <GlowButton
          size="sm"
          className="toolbar-btn"
          title={t.incidentActions.acknowledgeHint(incident.new_alerts)}
          disabled={action.isPending}
          onClick={() => action.mutate({ action: 'acknowledge' })}
        >
          <IconEyeCheck size={15} stroke={2} />
          {t.actions.acknowledge}
        </GlowButton>
      )}
      {open > 0 && (
        <CloseMenu
          label={t.actions.close}
          hint={t.incidentActions.closeHint}
          confirm={() => t.incidentActions.confirm(open)}
          pending={action.isPending}
          onSubmit={({ verdict, comment }, done) => action.mutate({ action: 'close', verdict, comment }, { onSuccess: done })}
        />
      )}
      {incident.status === 'closed' && (
        <GlowButton
          size="sm"
          className="toolbar-btn"
          title={t.incidentActions.reopenHint}
          disabled={action.isPending}
          onClick={() => action.mutate({ action: 'reopen' })}
        >
          <IconArrowBackUp size={15} stroke={2} />
          {t.actions.reopen}
        </GlowButton>
      )}
    </div>
  )
}
