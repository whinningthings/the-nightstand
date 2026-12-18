import type { Status } from '../types'
import { STATUS_LABEL } from '../lib'

export function StatusPill({ status, subtle = false }: { status: Status; subtle?: boolean }) {
  return (
    <span className={`status-pill status-${status} ${subtle ? 'status-subtle' : ''}`}>
      <span className="status-dot" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  )
}
