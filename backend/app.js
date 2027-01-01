const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const { rateLimit } = require('express-rate-limit')
const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const User = require('./models/User')
const Project = require('./models/Project')
const Task = require('./models/Task')
const Notification = require('./models/Notification')
const { authenticate, createAccessToken, requireRole } = require('./middleware/auth')

const app = express()
const statuses = ['Pending', 'In Progress', 'Completed']
const priorities = ['Low', 'Medium', 'High']
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
    return callback(new Error('This origin is not allowed by the API.'))
  },
}))
app.use(express.json({ limit: '32kb' }))

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again later.' },
})
app.use('/api/auth', authLimiter)

function textError(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    return `${label} is required and must be at most ${maxLength} characters.`
  }
  return null
}

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  }
}

function initials(name = '') {
  return name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
}

function serializeTask(task) {
  const project = task.projectId && task.projectId.name
    ? task.projectId
    : null
  const assignee = task.assignedUserId && task.assignedUserId.name
    ? task.assignedUserId
    : null
  return {
    id: String(task._id),
    title: task.title,
    description: task.description,
    projectId: String(project?._id || task.projectId || ''),
    project: project?.name || '',
    status: task.status,
    priority: task.priority,
    assignedUserId: assignee ? String(assignee._id) : task.assignedUserId ? String(task.assignedUserId) : '',
    assignee: assignee?.name || 'Unassigned',
    initials: assignee ? initials(assignee.name) : '—',
    dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : '',
    createdBy: String(task.createdBy),
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  }
}

function serializeProject(project) {
  return {
    id: String(project._id),
    name: project.name,
    description: project.description,
    createdAt: project.createdAt,
  }
}

async function populateTask(task) {
  await task.populate([
    { path: 'projectId', select: 'name' },
    { path: 'assignedUserId', select: 'name' },
  ])
  return serializeTask(task)
}

function validateTaskPayload(body, current = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'A task object is required.' }
  const title = body.title ?? current.title
  const titleError = textError(title, 'Task title', 120)
  if (titleError) return { error: titleError }
  const description = body.description ?? current.description ?? ''
  if (typeof description !== 'string' || description.length > 1000) {
    return { error: 'Description must be at most 1000 characters.' }
  }
  const projectId = body.projectId ?? current.projectId
  if (!mongoose.isValidObjectId(projectId)) return { error: 'Choose a valid project.' }
  const status = body.status ?? current.status ?? 'Pending'
  const priority = body.priority ?? current.priority ?? 'Medium'
  if (!statuses.includes(status)) return { error: 'Choose a valid task status.' }
  if (!priorities.includes(priority)) return { error: 'Choose a valid task priority.' }
  const assignedUserId = body.assignedUserId ?? current.assignedUserId ?? ''
  if (assignedUserId && !mongoose.isValidObjectId(assignedUserId)) return { error: 'Choose a valid team member.' }
  const dueDate = body.dueDate ?? current.dueDate ?? ''
  if (dueDate) {
    const parsedDate = typeof dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)
      ? new Date(`${dueDate}T00:00:00.000Z`)
      : null
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dueDate) {
      return { error: 'Due date must be a valid date in YYYY-MM-DD format.' }
    }
  }
  return {
    task: {
      title: title.trim(),
      description: description.trim(),
      projectId,
      status,
      priority,
      assignedUserId: assignedUserId || null,
      dueDate: dueDate ? new Date(`${dueDate}T00:00:00.000Z`) : null,
    },
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function addNotification(userId, taskId, message) {
  if (!userId) return
  await Notification.create({ userId, taskId, message })
}

app.get('/api/health', (req, res) => {
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
    status: mongoose.connection.readyState === 1 ? 'ok' : 'unavailable',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  })
})

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body || {}
  const nameError = textError(name, 'Name', 80)
  if (nameError) return res.status(400).json({ error: nameError })
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Enter a valid email address.' })
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
    return res.status(400).json({ error: 'Password must be between 8 and 200 characters.' })
  }

  const normalizedEmail = email.trim().toLowerCase()
  const existing = await User.exists({ email: normalizedEmail })
  if (existing) return res.status(409).json({ error: 'An account with this email already exists.' })
  const isConfiguredAdmin = normalizedEmail === (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const isFirstDevelopmentUser = process.env.NODE_ENV !== 'production' && await User.countDocuments() === 0
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, 12),
    role: isConfiguredAdmin || isFirstDevelopmentUser ? 'admin' : 'member',
  })
  const token = createAccessToken(user)
  res.status(201).json({ token, user: publicUser(user) })
})

app.post('/api/auth/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }
  res.json({ token: createAccessToken(user), user: publicUser(user) })
})

app.post('/api/auth/logout', authenticate, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } })
  res.json({ status: 'ok' })
})

app.get('/api/profile', authenticate, (req, res) => res.json({ user: publicUser(req.user) }))
app.patch('/api/profile', authenticate, async (req, res) => {
  const { name, email } = req.body || {}
  const nameError = textError(name, 'Name', 80)
  if (nameError) return res.status(400).json({ error: nameError })
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Enter a valid email address.' })
  }
  const normalizedEmail = email.trim().toLowerCase()
  const conflict = await User.exists({ email: normalizedEmail, _id: { $ne: req.user._id } })
  if (conflict) return res.status(409).json({ error: 'That email address is already in use.' })
  req.user.name = name.trim()
  req.user.email = normalizedEmail
  await req.user.save()
  res.json({ user: publicUser(req.user) })
})

app.get('/api/users', authenticate, async (req, res) => {
  const users = await User.find().select('_id name role').sort({ name: 1 }).lean()
  res.json({ users: users.map((user) => ({ id: String(user._id), name: user.name, role: user.role })) })
})

app.patch('/api/users/:id/role', authenticate, requireRole('admin'), async (req, res) => {
  if (!['admin', 'member'].includes(req.body?.role)) return res.status(400).json({ error: 'Role must be admin or member.' })
  if (req.params.id === String(req.user._id)) return res.status(400).json({ error: 'You cannot change your own role.' })
  const user = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true, runValidators: true })
  if (!user) return res.status(404).json({ error: 'Team member not found.' })
  res.json({ user: publicUser(user) })
})

app.get('/api/projects', authenticate, async (req, res) => {
  const projects = await Project.find().sort({ name: 1 }).lean()
  res.json({ projects: projects.map(serializeProject) })
})

app.post('/api/projects', authenticate, requireRole('admin'), async (req, res) => {
  const nameError = textError(req.body?.name, 'Project name', 100)
  if (nameError) return res.status(400).json({ error: nameError })
  if (req.body.description !== undefined && (typeof req.body.description !== 'string' || req.body.description.length > 500)) {
    return res.status(400).json({ error: 'Description must be at most 500 characters.' })
  }
  const project = await Project.create({
    name: req.body.name.trim(),
    description: String(req.body.description || '').trim(),
    createdBy: req.user._id,
  })
  res.status(201).json({ project: serializeProject(project) })
})

app.patch('/api/projects/:id', authenticate, requireRole('admin'), async (req, res) => {
  const nameError = textError(req.body?.name, 'Project name', 100)
  if (nameError) return res.status(400).json({ error: nameError })
  if (req.body.description !== undefined && (typeof req.body.description !== 'string' || req.body.description.length > 500)) {
    return res.status(400).json({ error: 'Description must be at most 500 characters.' })
  }
  const project = await Project.findByIdAndUpdate(req.params.id, {
    name: req.body.name.trim(),
    ...(req.body.description !== undefined ? { description: req.body.description.trim() } : {}),
  }, { new: true, runValidators: true })
  if (!project) return res.status(404).json({ error: 'Project not found.' })
  res.json({ project: serializeProject(project) })
})

app.delete('/api/projects/:id', authenticate, requireRole('admin'), async (req, res) => {
  const project = await Project.findById(req.params.id)
  if (!project) return res.status(404).json({ error: 'Project not found.' })
  if (await Task.exists({ projectId: project._id })) {
    return res.status(409).json({ error: 'Move or delete this project’s tasks before deleting the project.' })
  }
  await project.deleteOne()
  res.json({ status: 'ok' })
})

app.get('/api/tasks', authenticate, async (req, res) => {
  const filter = {}
  if (req.query.status) {
    if (!statuses.includes(req.query.status)) return res.status(400).json({ error: 'Choose a valid task status filter.' })
    filter.status = req.query.status
  }
  if (req.query.priority) {
    if (!priorities.includes(req.query.priority)) return res.status(400).json({ error: 'Choose a valid task priority filter.' })
    filter.priority = req.query.priority
  }
  if (req.query.projectId) {
    if (!mongoose.isValidObjectId(req.query.projectId)) return res.status(400).json({ error: 'Choose a valid project filter.' })
    filter.projectId = req.query.projectId
  }
  if (req.query.search) {
    if (typeof req.query.search !== 'string' || req.query.search.length > 120) return res.status(400).json({ error: 'Search must be at most 120 characters.' })
    filter.title = { $regex: escapeRegex(req.query.search), $options: 'i' }
  }
  const sortFields = {
    date: { dueDate: 1, createdAt: -1 },
    title: { title: 1 },
    priority: { priority: -1, title: 1 },
  }
  const sort = req.query.sort || 'date'
  if (!sortFields[sort]) return res.status(400).json({ error: 'Sort by date, priority, or title.' })
  const query = Task.find(filter)
    .sort(sortFields[sort])
    .populate('projectId', 'name')
    .populate('assignedUserId', 'name')
  const wantsPagination = req.query.page !== undefined || req.query.limit !== undefined
  if (!wantsPagination) {
    const tasks = await query.lean()
    return res.json({ tasks: tasks.map(serializeTask) })
  }
  const page = Number(req.query.page || 1)
  const limit = Number(req.query.limit || 12)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return res.status(400).json({ error: 'Page must be positive and limit must be between 1 and 100.' })
  }
  query.skip((page - 1) * limit).limit(limit)
  const [tasks, total] = await Promise.all([query.lean(), Task.countDocuments(filter)])
  res.json({
    tasks: tasks.map(serializeTask),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  })
})

app.post('/api/tasks', authenticate, async (req, res) => {
  const result = validateTaskPayload(req.body)
  if (result.error) return res.status(400).json({ error: result.error })
  const [project, assignee] = await Promise.all([
    Project.findById(result.task.projectId),
    result.task.assignedUserId ? User.findById(result.task.assignedUserId).select('_id') : null,
  ])
  if (!project) return res.status(400).json({ error: 'Choose an existing project.' })
  if (result.task.assignedUserId && !assignee) return res.status(400).json({ error: 'Choose an existing team member.' })
  const task = await Task.create({ ...result.task, createdBy: req.user._id })
  if (assignee && !assignee._id.equals(req.user._id)) {
    await addNotification(assignee._id, task._id, `You were assigned “${task.title}”.`)
  }
  res.status(201).json({ task: await populateTask(task) })
})

app.get('/api/tasks/:id', authenticate, async (req, res) => {
  const task = await Task.findById(req.params.id)
    .populate('projectId', 'name')
    .populate('assignedUserId', 'name')
  if (!task) return res.status(404).json({ error: 'Task not found.' })
  res.json({ task: serializeTask(task) })
})

app.patch('/api/tasks/:id', authenticate, async (req, res) => {
  const task = await Task.findById(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found.' })
  const body = req.body || {}
  const isOwner = task.createdBy.equals(req.user._id)
  const isAssignee = task.assignedUserId?.equals(req.user._id)
  const isAdmin = req.user.role === 'admin'
  const keys = Object.keys(body)
  if (!keys.length || keys.some((key) => !['title', 'description', 'projectId', 'status', 'priority', 'assignedUserId', 'dueDate'].includes(key))) {
    return res.status(400).json({ error: 'Provide valid task fields to update.' })
  }
  if (!isAdmin && !isOwner && !(isAssignee && keys.length === 1 && keys[0] === 'status')) {
    return res.status(403).json({ error: 'Only the task creator or an admin can edit this task; assignees can update its status.' })
  }
  const current = {
    title: task.title,
    description: task.description,
    projectId: String(task.projectId),
    status: task.status,
    priority: task.priority,
    assignedUserId: task.assignedUserId ? String(task.assignedUserId) : '',
    dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : '',
  }
  const result = validateTaskPayload(body, current)
  if (result.error) return res.status(400).json({ error: result.error })
  const [project, assignee] = await Promise.all([
    Project.findById(result.task.projectId),
    result.task.assignedUserId ? User.findById(result.task.assignedUserId).select('_id') : null,
  ])
  if (!project) return res.status(400).json({ error: 'Choose an existing project.' })
  if (result.task.assignedUserId && !assignee) return res.status(400).json({ error: 'Choose an existing team member.' })
  const previousAssignee = task.assignedUserId ? String(task.assignedUserId) : ''
  const previousStatus = task.status
  Object.assign(task, result.task)
  await task.save()

  const recipients = new Set()
  if (assignee && String(assignee._id) !== previousAssignee) recipients.add(String(assignee._id))
  if (task.status !== previousStatus) {
    if (task.createdBy && !task.createdBy.equals(req.user._id)) recipients.add(String(task.createdBy))
    if (assignee && !assignee._id.equals(req.user._id)) recipients.add(String(assignee._id))
  }
  await Promise.all([...recipients].map((userId) => addNotification(
    userId,
    task._id,
    task.status !== previousStatus
      ? `“${task.title}” is now ${task.status.toLowerCase()}.`
      : `You were assigned “${task.title}”.`,
  )))
  res.json({ task: await populateTask(task) })
})

app.delete('/api/tasks/:id', authenticate, async (req, res) => {
  const task = await Task.findById(req.params.id)
  if (!task) return res.status(404).json({ error: 'Task not found.' })
  if (req.user.role !== 'admin' && !task.createdBy.equals(req.user._id)) {
    return res.status(403).json({ error: 'Only the task creator or an admin can delete this task.' })
  }
  await Promise.all([
    task.deleteOne(),
    Notification.deleteMany({ taskId: task._id }),
  ])
  res.json({ status: 'ok' })
})

app.get('/api/dashboard/stats', authenticate, async (req, res) => {
  const [total, grouped] = await Promise.all([
    Task.countDocuments(),
    Task.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ])
  const counts = Object.fromEntries(grouped.map((item) => [item._id, item.count]))
  res.json({
    total,
    completed: counts.Completed || 0,
    pending: counts.Pending || 0,
    inProgress: counts['In Progress'] || 0,
  })
})

app.get('/api/notifications', authenticate, async (req, res) => {
  const notifications = await Notification.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean()
  res.json({
    notifications: notifications.map((item) => ({
      id: String(item._id),
      taskId: String(item.taskId),
      message: item.message,
      read: item.read,
      createdAt: item.createdAt,
    })),
  })
})

app.patch('/api/notifications/read', authenticate, async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, read: false }, { read: true })
  res.json({ status: 'ok' })
})

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body must be 32 KB or smaller.' })
  if (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, 'body')) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' })
  }
  if (error.code === 11000) return res.status(409).json({ error: 'A record with that value already exists.' })
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ error: error.message })
  }
  if (error.message === 'This origin is not allowed by the API.') {
    return res.status(403).json({ error: error.message })
  }
  console.error(error)
  res.status(500).json({ error: 'The server could not complete your request.' })
})

module.exports = app
