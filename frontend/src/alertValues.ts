// Order and icons of the values the API returns. Their names, in each language, are in i18n.ts.

import { IconCircleCheck, IconCircleDot, IconEye, type TablerIcon } from '@tabler/icons-react'
import type { Severity, Status } from './api.ts'

// From the most severe to the least severe
export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low']

export const STATUSES: Status[] = ['new', 'acknowledged', 'closed']

export const STATUS_ICONS: Record<Status, TablerIcon> = {
  new: IconCircleDot,
  acknowledged: IconEye,
  closed: IconCircleCheck,
}
