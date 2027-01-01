import { Link } from 'react-router-dom'

const statusStyles = {
  Completed: 'bg-emerald-50 text-emerald-700',
  Pending: 'bg-amber-50 text-amber-700',
  'In Progress': 'bg-blue-50 text-blue-700',
}

const priorityStyles = {
  High: 'text-rose-600',
  Medium: 'text-amber-600',
  Low: 'text-slate-500',
}

const statuses = ['Pending', 'In Progress', 'Completed']

function TaskCard({ task, onEdit, onDelete, onStatusChange, canEdit = true, canChangeStatus = true }) {
  return (
    <article className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-200 hover:shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="max-w-[65%] truncate text-xs font-medium text-slate-400">{task.project}</p>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[task.status] || statusStyles.Pending}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {task.status}
        </span>
      </div>
      <h3 className="mt-3 break-words text-sm font-semibold text-slate-800"><Link to={`/tasks/${task.id}`} className="hover:text-blue-700 hover:underline">{task.title}</Link></h3>
      {task.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{task.description}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-semibold ${priorityStyles[task.priority] || priorityStyles.Medium}`}>{task.priority || 'Medium'} priority</span>
        <span className="text-xs text-slate-400">{task.dueDate ? `Due ${task.dueDate}` : 'No due date'}</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-slate-600">
          <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">{task.initials || '—'}</span>
          <span className="truncate">{task.assignee || 'Unassigned'}</span>
        </span>
        <div className="flex items-center gap-2">
          {canChangeStatus && <>
            <label className="sr-only" htmlFor={`status-${task.id}`}>Change status for {task.title}</label>
            <select id={`status-${task.id}`} aria-label={`Change status for ${task.title}`} value={task.status} onChange={(event) => onStatusChange(event.target.value)} className="max-w-32 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 outline-none focus:border-blue-400">
              {statuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </>}
          {canEdit && <>
            <button onClick={onEdit} aria-label={`Edit ${task.title}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><EditIcon /></button>
            <button onClick={onDelete} aria-label={`Delete ${task.title}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><DeleteIcon /></button>
          </>}
        </div>
      </div>
    </article>
  )
}

function EditIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5 5 5M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z" /></svg>
}

function DeleteIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3" /></svg>
}

export default TaskCard
