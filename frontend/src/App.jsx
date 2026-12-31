import { useState } from 'react'
import tasks from './data/tasks.json'

const icons = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  list: <><path d="M9 6h12M9 12h12M9 18h12" /><path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  progress: <><circle cx="12" cy="12" r="9" /><path d="M12 3v9h9" /></>,
  arrow: <path d="m9 18 6-6-6-6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  spark: <><path d="m12 3 1.8 5.7L19.5 10l-5.7 1.8L12 17.5l-1.8-5.7L4.5 10l5.7-1.3L12 3Z" /><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z" /></>,
}

function Icon({ name, className = 'h-5 w-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[name]}
    </svg>
  )
}

const statusStyles = {
  Completed: 'bg-emerald-50 text-emerald-700',
  Pending: 'bg-amber-50 text-amber-700',
  'In Progress': 'bg-blue-50 text-blue-700',
}

const summaryCards = [
  { label: 'Total Tasks', icon: 'list', color: 'bg-blue-50 text-blue-600', description: 'All tasks in your workspace' },
  { label: 'Completed Tasks', status: 'Completed', icon: 'check', color: 'bg-emerald-50 text-emerald-600', description: 'Tasks finished so far' },
  { label: 'Pending Tasks', status: 'Pending', icon: 'clock', color: 'bg-amber-50 text-amber-600', description: 'Waiting to be started' },
  { label: 'In Progress', status: 'In Progress', icon: 'progress', color: 'bg-violet-50 text-violet-600', description: 'Tasks being worked on' },
]

const filters = ['All Tasks', 'In Progress', 'Pending', 'Completed']

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [filter, setFilter] = useState('All Tasks')
  const countFor = (status) => tasks.filter((task) => task.status === status).length
  const completed = countFor('Completed')
  const completionRate = tasks.length ? Math.round((completed / tasks.length) * 100) : 0
  const visibleTasks = filter === 'All Tasks' ? tasks : tasks.filter((task) => task.status === filter)

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-slate-900">
      {menuOpen && <button className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto border-r border-slate-200/80 bg-white transition-transform duration-200 lg:translate-x-0 ${menuOpen ? 'translate-x-0' : 'invisible -translate-x-full lg:visible'}`}>
        <div className="flex h-20 items-center justify-between px-6">
          <a href="#overview" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 font-bold tracking-tight text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white"><Icon name="check" className="h-5 w-5" /></span>
            <span className="text-lg">DevTask<span className="text-blue-600">.</span></span>
          </a>
          <button onClick={() => setMenuOpen(false)} aria-label="Close navigation" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"><Icon name="close" /></button>
        </div>

        <div className="px-4 pt-7">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
          <nav aria-label="Main navigation" className="mt-4 space-y-1">
            <a href="#overview" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-xl bg-blue-50 px-3 py-3 text-sm font-semibold text-blue-600"><Icon name="grid" /> Overview</a>
            <a href="#recent-tasks" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"><Icon name="list" /> Recent Tasks</a>
          </nav>
        </div>

        <div className="mx-4 mt-auto mb-6 rounded-2xl bg-[#edf4ff] p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-blue-600"><Icon name="spark" /></span>
          <h2 className="mt-4 text-sm font-semibold text-slate-900">A little more focus.</h2>
          <p className="mt-2 text-xs leading-5 text-slate-500">A clear view of your tasks makes great work happen.</p>
          <p className="mt-4 text-xs font-semibold text-blue-600">Your workspace, simplified <span aria-hidden="true">→</span></p>
        </div>
        <div className="flex items-center gap-3 border-t border-slate-100 px-6 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#dceaff] text-xs font-bold text-blue-700">DT</div>
          <div><p className="text-sm font-semibold">Dev Team</p><p className="text-xs text-slate-400">Your workspace</p></div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="flex h-16 items-center justify-between border-b border-slate-200/80 bg-white px-5 sm:px-8 lg:px-10">
          <div className="flex items-center gap-3">
            <button onClick={() => setMenuOpen(true)} aria-label="Open navigation" aria-expanded={menuOpen} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"><Icon name="menu" /></button>
            <span className="text-sm font-medium text-slate-400">Workspace</span>
            <Icon name="arrow" className="h-4 w-4 text-slate-300" />
            <span className="text-sm font-semibold text-slate-800">Overview</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-right text-xs font-medium text-slate-500 sm:block">Dev Team<br /><span className="font-normal text-slate-400">Workspace</span></span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">DT</span>
          </div>
        </header>

        <main id="overview" className="mx-auto max-w-[1600px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">Your workspace</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Dashboard overview<span className="text-blue-600">.</span></h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">Here’s a look at what your team is working on.</p>
            </div>
            <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">Demo workspace</span>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <section key={card.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_15px_rgba(15,23,42,0.025)]">
                <div className="flex items-start justify-between">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.color}`}><Icon name={card.icon} /></span>
                  <span className="text-xs font-medium text-slate-400">Tasks</span>
                </div>
                <p className="mt-5 text-3xl font-bold tracking-tight">{card.status ? countFor(card.status) : tasks.length}</p>
                <h2 className="mt-1 text-sm font-semibold text-slate-700">{card.label}</h2>
                <p className="mt-2 text-xs text-slate-400">{card.description}</p>
              </section>
            ))}
          </div>

          <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_290px]">
            <section id="recent-tasks" className="min-w-0 scroll-mt-6 rounded-2xl border border-slate-200/80 bg-white shadow-[0_3px_15px_rgba(15,23,42,0.025)]">
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-6 sm:px-6">
                <div><h2 className="text-lg font-bold tracking-tight">Recent Tasks</h2><p className="mt-1 text-sm text-slate-500">Keep track of work across your team.</p></div>
                <span className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">{visibleTasks.length} {visibleTasks.length === 1 ? 'task' : 'tasks'}</span>
              </div>
              <div className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-100 px-5 sm:px-6" role="group" aria-label="Filter tasks by status">
                {filters.map((item) => (
                  <button key={item} onClick={() => setFilter(item)} aria-pressed={filter === item} className={`whitespace-nowrap border-b-2 px-3 pb-3 text-xs font-semibold transition ${filter === item ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-400 hover:text-slate-700'}`}>{item}</button>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead><tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400"><th scope="col" className="px-6 py-4">Task name</th><th scope="col" className="px-4 py-4">Status</th><th scope="col" className="px-4 py-4">Assignee</th><th scope="col" className="px-6 py-4">Due date</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleTasks.map((task) => (
                      <tr key={task.id} className="transition hover:bg-slate-50/70">
                        <td className="px-6 py-4"><p className="text-sm font-semibold text-slate-800">{task.title}</p><p className="mt-1 text-xs text-slate-400">{task.project}</p></td>
                        <td className="px-4 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[task.status]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{task.status}</span></td>
                        <td className="px-4 py-4"><span className="flex items-center gap-2 text-xs font-medium text-slate-600"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${task.avatarColor}`}>{task.initials}</span>{task.assignee}</span></td>
                        <td className="whitespace-nowrap px-6 py-4 text-xs font-medium text-slate-500">{task.dueDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {visibleTasks.length === 0 && <p className="px-6 py-8 text-sm text-slate-500">No tasks in this view.</p>}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_3px_15px_rgba(15,23,42,0.025)]">
              <h2 className="text-lg font-bold tracking-tight">Task progress</h2>
              <p className="mt-1 text-sm text-slate-500">Your workspace at a glance.</p>
              <div className="mt-7 rounded-2xl bg-[#f5f8ff] p-5">
                <p className="text-xs font-semibold text-slate-500">Overall completion</p>
                <div className="mt-3 flex items-end justify-between"><p className="text-3xl font-bold tracking-tight text-slate-900">{completionRate}%</p><span className="text-xs text-slate-400">{completed} of {tasks.length} tasks</span></div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-blue-100" role="progressbar" aria-label="Task completion" aria-valuenow={completionRate} aria-valuemin="0" aria-valuemax="100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${completionRate}%` }} /></div>
              </div>
              <div className="mt-7 space-y-5">
                {['Completed', 'In Progress', 'Pending'].map((status) => (
                  <div key={status} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2.5 text-slate-500"><span className={`h-2.5 w-2.5 rounded-full ${status === 'Completed' ? 'bg-emerald-400' : status === 'In Progress' ? 'bg-blue-500' : 'bg-amber-400'}`} />{status}</span><span className="font-bold text-slate-800">{countFor(status)}</span></div>
                ))}
              </div>
              <div className="mt-8 border-t border-slate-100 pt-5"><p className="text-xs leading-5 text-slate-400">A little progress every day adds up to big results.</p></div>
            </section>
          </div>
          <p className="mt-8 text-xs text-slate-400">DevTask Manager <span className="mx-1.5 text-slate-300">•</span> Built for better workdays</p>
        </main>
      </div>
    </div>
  )
}

export default App
