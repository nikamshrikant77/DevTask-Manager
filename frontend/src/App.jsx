import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { useNavigate, useParams } from 'react-router-dom'
import TaskCard from './components/TaskCard.jsx'

const statuses = ['Pending', 'In Progress', 'Completed']
const priorities = ['Low', 'Medium', 'High']
const blankTask = { title: '', description: '', projectId: '', status: 'Pending', priority: 'Medium', assignedUserId: '', dueDate: '' }

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 15000 })

async function request(path, token, options = {}) {
  try {
    const response = await api.request({
      url: path,
      method: options.method || 'GET',
      data: options.body ? JSON.parse(options.body) : undefined,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
    })
    return response.data
  } catch (requestError) {
    const error = new Error(requestError.response?.data?.error || requestError.message || 'Something went wrong.')
    error.status = requestError.response?.status
    throw error
  }
}

function initials(name = '') {
  return name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
}

function App() {
  const navigate = useNavigate()
  const { taskId } = useParams()
  const [token, setToken] = useState(() => localStorage.getItem('devtask-token') || '')
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('devtask-user') || 'null'))
  const [tasks, setTasks] = useState([])
  const [projects, setProjects] = useState([])
  const [members, setMembers] = useState([])
  const [notifications, setNotifications] = useState([])
  const [stats, setStats] = useState({ total: 0, completed: 0, pending: 0, inProgress: 0 })
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [sort, setSort] = useState('date')
  const [taskDialog, setTaskDialog] = useState(null)
  const [projectDialog, setProjectDialog] = useState(false)
  const [profileDialog, setProfileDialog] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [teamDialog, setTeamDialog] = useState(false)
  const pageSize = 9
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!token) return
    let active = true
    Promise.all([
      request('/profile', token),
      request('/tasks', token),
      request('/projects', token),
      request('/users', token),
      request('/notifications', token),
      request('/dashboard/stats', token),
    ]).then(([profile, taskResult, projectResult, userResult, notificationResult, statsResult]) => {
      if (!active) return
      setUser(profile.user)
      localStorage.setItem('devtask-user', JSON.stringify(profile.user))
      setTasks(taskResult.tasks)
      setProjects(projectResult.projects)
      setMembers(userResult.users)
      setNotifications(notificationResult.notifications)
      setStats(statsResult)
      setError('')
    }).catch((requestError) => {
      if (!active) return
      setError(requestError.message)
      if (requestError.status === 401) {
        localStorage.removeItem('devtask-token')
        localStorage.removeItem('devtask-user')
        setToken('')
        setUser(null)
      }
    })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!token) return
    const interval = window.setInterval(() => {
      request('/notifications', token)
        .then((result) => setNotifications(result.notifications))
        .catch((requestError) => setError(requestError.message))
    }, 15000)
    return () => window.clearInterval(interval)
  }, [token])

  const filteredTasks = useMemo(() => {
    let result = [...tasks]
    if (search.trim()) result = result.filter((task) => task.title.toLowerCase().includes(search.trim().toLowerCase()))
    if (statusFilter) result = result.filter((task) => task.status === statusFilter)
    if (priorityFilter) result = result.filter((task) => task.priority === priorityFilter)
    if (projectFilter) result = result.filter((task) => task.projectId === projectFilter)
    if (sort === 'title') result.sort((a, b) => a.title.localeCompare(b.title))
    if (sort === 'priority') {
      const order = { High: 0, Medium: 1, Low: 2 }
      result.sort((a, b) => order[a.priority] - order[b.priority])
    }
    if (sort === 'date') result.sort((a, b) => (Date.parse(a.dueDate) || Infinity) - (Date.parse(b.dueDate) || Infinity))
    return result
  }, [tasks, search, statusFilter, priorityFilter, projectFilter, sort])
  const pageCount = Math.max(1, Math.ceil(filteredTasks.length / pageSize))
  const visiblePage = Math.min(page, pageCount)
  const pageTasks = filteredTasks.slice((visiblePage - 1) * pageSize, visiblePage * pageSize)

  async function refreshStats() {
    try {
      setStats(await request('/dashboard/stats', token))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function authenticate(endpoint, formData) {
    try {
      const result = await request(endpoint, '', { method: 'POST', body: JSON.stringify(formData) })
      localStorage.setItem('devtask-token', result.token)
      localStorage.setItem('devtask-user', JSON.stringify(result.user))
      setToken(result.token)
      setUser(result.user)
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function saveTask(task) {
    try {
      const editing = taskDialog?.id
      const result = await request(editing ? `/tasks/${editing}` : '/tasks', token, {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(task),
      })
      setTasks((current) => editing ? current.map((item) => item.id === result.task.id ? result.task : item) : [result.task, ...current])
      setTaskDialog(null)
      setNotifications((await request('/notifications', token)).notifications)
      await refreshStats()
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function updateTask(task, patch) {
    try {
      const result = await request(`/tasks/${task.id}`, token, { method: 'PATCH', body: JSON.stringify(patch) })
      setTasks((current) => current.map((item) => item.id === result.task.id ? result.task : item))
      setNotifications((await request('/notifications', token)).notifications)
      await refreshStats()
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function deleteTask(task) {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return
    try {
      await request(`/tasks/${task.id}`, token, { method: 'DELETE' })
      setTasks((current) => current.filter((item) => item.id !== task.id))
      await refreshStats()
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function saveProject(event, onSaved) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const id = form.get('id')
    const payload = { name: form.get('name'), description: form.get('description') }
    try {
      const result = await request(id ? `/projects/${id}` : '/projects', token, {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      })
      setProjects((current) => id
        ? current.map((project) => project.id === id ? result.project : project)
        : [...current, result.project])
      if (id) setTasks((current) => current.map((task) => task.projectId === id ? { ...task, project: result.project.name } : task))
      formElement.reset()
      onSaved?.()
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function deleteProject(project) {
    try {
      await request(`/projects/${project.id}`, token, { method: 'DELETE' })
      setProjects((current) => current.filter((item) => item.id !== project.id))
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function updateMemberRole(memberId, role) {
    try {
      const result = await request(`/users/${memberId}/role`, token, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      })
      setMembers((current) => current.map((member) => member.id === memberId ? { ...member, role: result.user.role } : member))
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function saveProfile(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const result = await request('/profile', token, {
        method: 'PATCH',
        body: JSON.stringify({ name: form.get('name'), email: form.get('email') }),
      })
      setUser(result.user)
      setMembers((current) => current.map((member) => member.id === result.user.id ? { ...member, name: result.user.name } : member))
      setTasks((current) => current.map((task) => task.assignedUserId === result.user.id
        ? { ...task, assignee: result.user.name, initials: initials(result.user.name) }
        : task))
      localStorage.setItem('devtask-user', JSON.stringify(result.user))
      setProfileDialog(false)
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function logout() {
    try {
      await request('/auth/logout', token, { method: 'POST' })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      localStorage.removeItem('devtask-token')
      localStorage.removeItem('devtask-user')
      setToken('')
      setUser(null)
      setTasks([])
      setProjects([])
      setNotifications([])
      navigate('/')
    }
  }

  async function markNotificationsRead() {
    try {
      await request('/notifications/read', token, { method: 'PATCH' })
      setNotifications((current) => current.map((item) => ({ ...item, read: true })))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  if (!token) return <AuthScreen onAuthenticate={authenticate} error={error} />

  if (taskId) return <TaskDetailsPage taskId={taskId} token={token} onBack={() => navigate('/')} />

  const counts = { Completed: stats.completed, Pending: stats.pending, 'In Progress': stats.inProgress }
  const unreadCount = notifications.filter((notification) => !notification.read).length
  const completedRate = stats.total ? Math.round((stats.completed / stats.total) * 100) : 0

  return (
    <div className="min-h-screen bg-[#f6f8fc] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <a href="#dashboard" className="flex items-center gap-3 font-bold tracking-tight">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg text-white">✓</span>
            <span className="text-lg">DevTask<span className="text-blue-600">.</span></span>
          </a>
          <div className="flex items-center gap-2 sm:gap-4">
            <div className="relative">
              <button onClick={() => setNotificationsOpen((open) => !open)} className="relative rounded-xl p-2.5 text-slate-500 hover:bg-slate-100" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={notificationsOpen}>
                <BellIcon />
                {unreadCount > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-500" />}
              </button>
              {notificationsOpen && <div className="absolute right-0 top-12 z-30 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                <div className="flex items-center justify-between"><h2 className="font-semibold">Notifications</h2><button onClick={markNotificationsRead} className="text-xs font-semibold text-blue-600 hover:text-blue-800">Mark all read</button></div>
                <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                  {notifications.length ? notifications.map((notification) => <div key={notification.id} className={`rounded-xl p-3 text-sm ${notification.read ? 'bg-slate-50 text-slate-500' : 'bg-blue-50 text-slate-800'}`}><p>{notification.message}</p><p className="mt-1 text-xs text-slate-400">{new Date(notification.createdAt).toLocaleString()}</p></div>) : <p className="py-5 text-center text-sm text-slate-400">You’re all caught up.</p>}
                </div>
              </div>}
            </div>
            <button onClick={() => setProfileDialog(true)} className="flex items-center gap-2 rounded-full p-1.5 pr-2.5 text-left hover:bg-slate-50" aria-label="View profile">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">{initials(user?.name)}</span>
              <span className="hidden text-sm font-semibold sm:block">{user?.name}</span>
            </button>
            <button onClick={logout} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:text-sm">Log out</button>
          </div>
        </div>
      </header>

      <main id="dashboard" className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600">Your workspace</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Good work starts here<span className="text-blue-600">.</span></h1>
            <p className="mt-2 text-sm text-slate-500">Here’s what your team is working on, {user?.name?.split(' ')[0]}.</p>
          </div>
          <div className="flex gap-2">
            {user?.role === 'admin' && <button onClick={() => setProjectDialog(true)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">Manage projects</button>}
            {user?.role === 'admin' && <button onClick={() => setTeamDialog(true)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">Manage team</button>}
            <button onClick={() => setTaskDialog({ ...blankTask })} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">+ New task</button>
          </div>
        </div>

        {error && <div role="alert" className="mt-6 flex items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard label="Total tasks" count={stats.total} subtitle="Across all projects" tone="blue" />
          <SummaryCard label="Completed" count={counts.Completed} subtitle="Tasks finished" tone="green" />
          <SummaryCard label="Pending" count={counts.Pending} subtitle="Ready to get started" tone="amber" />
          <SummaryCard label="In progress" count={counts['In Progress']} subtitle="Currently being worked on" tone="violet" />
        </div>

        <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_290px]">
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-6 sm:px-6">
              <div><h2 className="text-lg font-bold">Tasks</h2><p className="mt-1 text-sm text-slate-500">Manage and track your team’s work.</p></div>
              <span aria-live="polite" className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">{filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}</span>
            </div>
            <div className="mt-5 grid gap-2 border-b border-slate-100 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3 sm:px-6">
              <label className="relative sm:col-span-2 lg:col-span-1"><span className="sr-only">Search tasks by title</span><SearchIcon /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search tasks…" className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></label>
              <SelectFilter label="Status" value={statusFilter} onChange={(value) => { setStatusFilter(value); setPage(1) }} options={statuses} />
              <SelectFilter label="Priority" value={priorityFilter} onChange={(value) => { setPriorityFilter(value); setPage(1) }} options={priorities} />
              <SelectFilter label="Project" value={projectFilter} onChange={(value) => { setProjectFilter(value); setPage(1) }} options={projects.map((project) => ({ label: project.name, value: project.id }))} />
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-500"><span>Sort</span><select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1) }} className="min-w-0 flex-1 bg-transparent py-2.5 text-sm font-semibold text-slate-700 outline-none"><option value="date">Due date</option><option value="priority">Priority</option><option value="title">Title</option></select></label>
            </div>
            <div className="p-5 sm:p-6">
              {filteredTasks.length ? <>
                <ul className="grid gap-3 @container @xl:grid-cols-2">{pageTasks.map((task) => {
                  const canEdit = user?.role === 'admin' || task.createdBy === user?.id
                  const canChangeStatus = canEdit || task.assignedUserId === user?.id
                  return <li key={task.id}><TaskCard task={task} canEdit={canEdit} canChangeStatus={canChangeStatus} onEdit={() => setTaskDialog(task)} onDelete={() => deleteTask(task)} onStatusChange={(status) => updateTask(task, { status })} /></li>
                })}</ul>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500">Showing {Math.min((visiblePage - 1) * pageSize + 1, filteredTasks.length)}–{Math.min(visiblePage * pageSize, filteredTasks.length)} of {filteredTasks.length}</p>
                  <div className="flex items-center gap-2">
                    <button disabled={visiblePage === 1} onClick={() => setPage(Math.max(1, visiblePage - 1))} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-40">Previous</button>
                    <span className="text-xs font-medium text-slate-500">Page {visiblePage} of {pageCount}</span>
                    <button disabled={visiblePage >= pageCount} onClick={() => setPage(Math.min(pageCount, visiblePage + 1))} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-40">Next</button>
                  </div>
                </div>
              </> : <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center"><p className="font-semibold text-slate-700">No tasks found</p><p className="mt-1 text-sm text-slate-400">Try changing your filters or add a new task.</p></div>}
            </div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="font-bold">Task progress</h2>
              <p className="mt-1 text-sm text-slate-500">Workspace completion</p>
              <div className="mt-6 flex items-end justify-between"><p className="text-3xl font-bold">{completedRate}%</p><span className="text-xs text-slate-400">{counts.Completed || 0} of {stats.total}</span></div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-blue-100" role="progressbar" aria-label="Task completion" aria-valuenow={completedRate} aria-valuemin="0" aria-valuemax="100"><div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${completedRate}%` }} /></div>
              <div className="mt-6 space-y-4">{statuses.map((status) => <div key={status} className="flex items-center justify-between text-sm"><span className="flex items-center gap-2 text-slate-500"><span className={`h-2 w-2 rounded-full ${status === 'Completed' ? 'bg-emerald-400' : status === 'Pending' ? 'bg-amber-400' : 'bg-blue-500'}`} />{status}</span><span className="font-semibold text-slate-800">{counts[status] || 0}</span></div>)}</div>
            </section>
            <section className="rounded-2xl bg-blue-600 p-6 text-white">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-100">Stay on track</p>
              <h2 className="mt-3 text-lg font-bold">Small steps, great work.</h2>
              <p className="mt-2 text-sm leading-6 text-blue-100">Keep your projects moving by giving every task a clear owner and next step.</p>
              <button onClick={() => setTaskDialog({ ...blankTask })} className="mt-5 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">Create a task</button>
            </section>
          </aside>
        </div>
        <p className="mt-8 text-xs text-slate-400">DevTask Manager · Built for better workdays</p>
      </main>

      {taskDialog && <TaskDialog task={taskDialog} projects={projects} members={members} onClose={() => setTaskDialog(null)} onSave={saveTask} />}
      {projectDialog && <ProjectDialog projects={projects} onClose={() => setProjectDialog(false)} onSave={saveProject} onDelete={deleteProject} />}
      {profileDialog && <ProfileDialog user={user} onClose={() => setProfileDialog(false)} onSave={saveProfile} />}
      {teamDialog && <TeamDialog members={members} currentUser={user} onClose={() => setTeamDialog(false)} onRoleChange={updateMemberRole} />}
    </div>
  )
}

function AuthScreen({ onAuthenticate, error }) {
  const [mode, setMode] = useState('login')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    const form = new FormData(event.currentTarget)
    await onAuthenticate(mode === 'login' ? '/auth/login' : '/auth/register', Object.fromEntries(form.entries()))
    setBusy(false)
  }
  return <main className="flex min-h-screen items-center justify-center bg-[#f6f8fc] px-5 py-10">
    <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-lg sm:p-9">
      <a href="#" className="flex items-center gap-3 font-bold"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-lg text-white">✓</span>DevTask<span className="-ml-3 text-blue-600">.</span></a>
      <p className="mt-9 text-xs font-bold uppercase tracking-[0.18em] text-blue-600">Your team workspace</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
      <p className="mt-2 text-sm text-slate-500">{mode === 'login' ? 'Sign in to keep your work moving.' : 'Start organizing your team’s work today.'}</p>
      {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      <form onSubmit={submit} className="mt-7 space-y-4">
        {mode === 'register' && <FormField label="Name" name="name" placeholder="Your name" autoComplete="name" />}
        <FormField label="Email" name="email" type="email" placeholder="you@example.com" autoComplete="email" />
        <FormField label="Password" name="password" type="password" placeholder="At least 8 characters" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} />
        <button disabled={busy} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">{mode === 'login' ? 'New to DevTask?' : 'Already have an account?'} <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="font-semibold text-blue-600 hover:text-blue-800">{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
    </div>
  </main>
}

function SummaryCard({ label, count, subtitle, tone }) {
  const styles = { blue: 'bg-blue-50 text-blue-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', violet: 'bg-violet-50 text-violet-700' }
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-sm font-semibold text-slate-500">{label}</span><span className={`flex h-10 w-10 items-center justify-center rounded-xl ${styles[tone]}`}><TaskIcon /></span></div><p className="mt-5 text-3xl font-bold tracking-tight">{count}</p><p className="mt-1 text-xs text-slate-400">{subtitle}</p></section>
}

function SelectFilter({ label, value, onChange, options }) {
  return <label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-500"><span>{label}</span><select aria-label={`Filter by ${label.toLowerCase()}`} value={value} onChange={(event) => onChange(event.target.value)} className="min-w-0 flex-1 bg-transparent py-2.5 text-sm font-semibold text-slate-700 outline-none"><option value="">All</option>{options.map((option) => typeof option === 'string' ? <option key={option} value={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
}

function FormField({ label, name, type = 'text', placeholder, defaultValue, autoComplete, minLength, required = true }) {
  return <label className="block text-sm font-medium text-slate-700">{label}<input required={required} name={name} type={type} placeholder={placeholder} defaultValue={defaultValue} autoComplete={autoComplete} minLength={minLength} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></label>
}

function Dialog({ title, children, onClose }) {
  return <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section role="dialog" aria-modal="true" aria-label={title} className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
      <div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-bold">{title}</h2><button onClick={onClose} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">×</button></div>
      {children}
    </section>
  </div>
}

function TaskDialog({ task, projects, members, onClose, onSave }) {
  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onSave(Object.fromEntries(form.entries()))
  }
  return <Dialog title={task.id ? 'Edit task' : 'Create a task'} onClose={onClose}>
    <form onSubmit={submit} className="space-y-4">
      <FormField label="Task title" name="title" placeholder="What needs to get done?" defaultValue={task.title} />
      <label className="block text-sm font-medium text-slate-700">Description<textarea name="description" rows="3" defaultValue={task.description || ''} placeholder="Add a few details…" className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">Project<select required name="projectId" defaultValue={task.projectId || projects[0]?.id || ''} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="" disabled>Select a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
        <label className="block text-sm font-medium text-slate-700">Assignee<select name="assignedUserId" defaultValue={task.assignedUserId || ''} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">Unassigned</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
        <label className="block text-sm font-medium text-slate-700">Status<select name="status" defaultValue={task.status || 'Pending'} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm">{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label className="block text-sm font-medium text-slate-700">Priority<select name="priority" defaultValue={task.priority || 'Medium'} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm">{priorities.map((priority) => <option key={priority}>{priority}</option>)}</select></label>
        <FormField label="Due date" name="dueDate" type="date" defaultValue={task.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate) ? task.dueDate : ''} required={false} />
      </div>
      <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Save task</button></div>
    </form>
  </Dialog>
}

function ProjectDialog({ projects, onClose, onSave, onDelete }) {
  const [editing, setEditing] = useState(null)
  return <Dialog title="Manage projects" onClose={onClose}>
    <form onSubmit={(event) => onSave(event, () => setEditing(null))} className="space-y-3">
      {editing && <input type="hidden" name="id" value={editing.id} readOnly />}
      <FormField key={`name-${editing?.id || 'new'}`} label="Project name" name="name" placeholder="e.g. Website redesign" defaultValue={editing?.name || ''} />
      <label key={`description-${editing?.id || 'new'}`} className="block text-sm font-medium text-slate-700">Description<textarea name="description" rows="2" defaultValue={editing?.description || ''} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-400" /></label>
      <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">{editing ? 'Cancel edit' : 'Clear'}</button><button className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">{editing ? 'Save changes' : 'Add project'}</button></div>
    </form>
    <div className="mt-6 border-t border-slate-100 pt-4"><h3 className="text-sm font-bold">Your projects</h3><ul className="mt-2 max-h-60 divide-y divide-slate-100 overflow-auto">{projects.map((project) => <li key={project.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{project.name}</p>{project.description && <p className="truncate text-xs text-slate-400">{project.description}</p>}</div><div className="flex shrink-0 gap-2"><button onClick={() => setEditing(project)} className="text-xs font-semibold text-blue-600">Edit</button><button onClick={() => onDelete(project)} className="text-xs font-semibold text-rose-600">Delete</button></div></li>)}</ul>{!projects.length && <p className="py-3 text-sm text-slate-400">No projects yet.</p>}</div>
  </Dialog>
}

function ProfileDialog({ user, onClose, onSave }) {
  return <Dialog title="Your profile" onClose={onClose}><form onSubmit={onSave} className="space-y-4">
    <div className="mb-5 flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">{initials(user?.name)}</span><div><p className="font-semibold">{user?.name}</p><p className="text-xs text-slate-400">Workspace member</p></div></div>
    <FormField label="Name" name="name" defaultValue={user?.name} autoComplete="name" />
    <FormField label="Email" name="email" type="email" defaultValue={user?.email} autoComplete="email" />
    <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Save profile</button></div>
  </form></Dialog>
}

function TeamDialog({ members, currentUser, onClose, onRoleChange }) {
  return <Dialog title="Manage team roles" onClose={onClose}>
    <p className="mb-4 text-sm text-slate-500">Admins can manage projects and all tasks. Members can create tasks and update tasks assigned to them.</p>
    <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
      {members.map((member) => <li key={member.id} className="flex items-center justify-between gap-3 py-3">
        <div className="min-w-0"><p className="truncate text-sm font-semibold">{member.name}{member.id === currentUser.id ? ' (you)' : ''}</p><p className="text-xs capitalize text-slate-400">{member.role}</p></div>
        <select aria-label={`Role for ${member.name}`} value={member.role} disabled={member.id === currentUser.id} onChange={(event) => onRoleChange(member.id, event.target.value)} className="rounded-lg border border-slate-200 px-2 py-2 text-xs font-semibold disabled:opacity-50">
          <option value="member">Member</option><option value="admin">Admin</option>
        </select>
      </li>)}
    </ul>
    <div className="mt-5 flex justify-end"><button onClick={onClose} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Done</button></div>
  </Dialog>
}

function TaskDetailsPage({ taskId, token, onBack }) {
  const [task, setTask] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    request(`/tasks/${taskId}`, token).then((result) => {
      if (active) setTask(result.task)
    }).catch((requestError) => {
      if (active) setError(requestError.message)
    })
    return () => { active = false }
  }, [taskId, token])

  return <main className="min-h-screen bg-[#f6f8fc] px-5 py-8 sm:px-8 sm:py-12">
    <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
      <button onClick={onBack} className="mb-7 text-sm font-semibold text-blue-600 hover:text-blue-800">← Back to tasks</button>
      {error ? <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</div> : !task ? <p className="py-12 text-center text-sm text-slate-500">Loading task…</p> : <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">{task.project}</p><h1 className="mt-2 text-3xl font-bold tracking-tight">{task.title}</h1></div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${task.status === 'Completed' ? 'bg-emerald-50 text-emerald-700' : task.status === 'Pending' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>{task.status}</span>
        </div>
        <p className="mt-6 whitespace-pre-wrap text-sm leading-7 text-slate-600">{task.description || 'No description provided.'}</p>
        <dl className="mt-8 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2">
          <Detail label="Priority" value={task.priority} />
          <Detail label="Assignee" value={task.assignee || 'Unassigned'} />
          <Detail label="Due date" value={task.dueDate || 'No due date'} />
          <Detail label="Created" value={task.createdAt ? new Date(task.createdAt).toLocaleDateString() : '—'} />
        </dl>
      </>}
    </article>
  </main>
}

function Detail({ label, value }) {
  return <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{value}</dd></div>
}

function BellIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></svg>
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
}

function TaskIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13" /><path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2" /></svg>
}

export default App
