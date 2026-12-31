const statusStyles = {
  Completed: 'bg-emerald-50 text-emerald-700',
  Pending: 'bg-amber-50 text-amber-700',
  'In Progress': 'bg-blue-50 text-blue-700',
}

function TaskCard({ task }) {
  return (
    <article className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-400">{task.project}</p>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[task.status]}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {task.status}
        </span>
      </div>
      <h3 className="mt-3 break-words text-sm font-semibold text-slate-800">{task.title}</h3>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
          <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${task.avatarColor}`}>{task.initials}</span>
          {task.assignee}
        </span>
        <span className="text-xs text-slate-500">Due {task.dueDate}</span>
      </div>
    </article>
  )
}

export default TaskCard
