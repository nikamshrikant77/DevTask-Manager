const assert = require('node:assert/strict')
const { after, before, test } = require('node:test')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../app')
const Task = require('../models/Task')
const Project = require('../models/Project')
const { createAccessToken } = require('../middleware/auth')

let mongo
let server
let baseUrl

before(async () => {
  process.env.NODE_ENV = 'test'
  process.env.JWT_SECRET = 'test-secret-value-with-at-least-32-characters'
  mongo = await MongoMemoryServer.create({ binary: { version: '7.0.14' } })
  await mongoose.connect(mongo.getUri())
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

async function api(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: response.status, body: await response.json() }
}

test('authentication, validation, task workflow, roles, stats, and notifications', async () => {
  const unauthenticated = await api('/tasks')
  assert.equal(unauthenticated.status, 401)

  const invalidRegistration = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Test User', email: 'not-an-email', password: 'short' },
  })
  assert.equal(invalidRegistration.status, 400)
  assert.match(invalidRegistration.body.error, /valid email address/)

  const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`
  const registeredAdmin = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Admin User', email: `admin-${suffix}@example.com`, password: 'admin-password' },
  })
  assert.equal(registeredAdmin.status, 201)
  assert.equal(registeredAdmin.body.user.role, 'admin')
  const adminToken = registeredAdmin.body.token

  const duplicate = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Duplicate', email: `admin-${suffix}@example.com`, password: 'admin-password' },
  })
  assert.equal(duplicate.status, 409)

  const login = await api('/auth/login', {
    method: 'POST',
    body: { email: `admin-${suffix}@example.com`, password: 'admin-password' },
  })
  assert.equal(login.status, 200)
  assert.equal(login.body.user.role, 'admin')

  const registeredMember = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Team Member', email: `member-${suffix}@example.com`, password: 'member-password' },
  })
  assert.equal(registeredMember.status, 201)
  assert.equal(registeredMember.body.user.role, 'member')
  const memberToken = registeredMember.body.token

  const memberProjectDenied = await api('/projects', {
    token: memberToken,
    method: 'POST',
    body: { name: 'Forbidden project' },
  })
  assert.equal(memberProjectDenied.status, 403)

  const createdProject = await api('/projects', {
    token: adminToken,
    method: 'POST',
    body: { name: 'API test project', description: 'Integration fixture' },
  })
  assert.equal(createdProject.status, 201)
  const projectId = createdProject.body.project.id

  const invalidTask = await api('/tasks', {
    token: adminToken,
    method: 'POST',
    body: { title: 'Bad task', projectId, priority: 'Urgent' },
  })
  assert.equal(invalidTask.status, 400)

  const createdTask = await api('/tasks', {
    token: adminToken,
    method: 'POST',
    body: {
      title: 'Integration task',
      description: 'Task description',
      projectId,
      status: 'Pending',
      priority: 'High',
      assignedUserId: registeredMember.body.user.id,
      dueDate: '2027-01-20',
    },
  })
  assert.equal(createdTask.status, 201)
  const taskId = createdTask.body.task.id
  assert.equal(createdTask.body.task.project, 'API test project')
  assert.equal(createdTask.body.task.assignee, 'Team Member')

  const memberNotifications = await api('/notifications', { token: memberToken })
  assert.equal(memberNotifications.body.notifications.length, 1)
  assert.match(memberNotifications.body.notifications[0].message, /assigned/)

  const memberEditDenied = await api(`/tasks/${taskId}`, {
    token: memberToken,
    method: 'PATCH',
    body: { title: 'Unauthorized edit' },
  })
  assert.equal(memberEditDenied.status, 403)

  const memberStatusUpdate = await api(`/tasks/${taskId}`, {
    token: memberToken,
    method: 'PATCH',
    body: { status: 'In Progress' },
  })
  assert.equal(memberStatusUpdate.status, 200)
  assert.equal(memberStatusUpdate.body.task.status, 'In Progress')

  const updatedTask = await api(`/tasks/${taskId}`, {
    token: adminToken,
    method: 'PATCH',
    body: { title: 'Updated integration task', status: 'Completed' },
  })
  assert.equal(updatedTask.status, 200)
  assert.equal(updatedTask.body.task.status, 'Completed')

  const filteredTasks = await api(`/tasks?search=Updated&priority=High&projectId=${projectId}&sort=title&page=1&limit=5`, { token: adminToken })
  assert.equal(filteredTasks.status, 200)
  assert.equal(filteredTasks.body.tasks.length, 1)
  assert.equal(filteredTasks.body.pagination.total, 1)

  const detail = await api(`/tasks/${taskId}`, { token: adminToken })
  assert.equal(detail.body.task.title, 'Updated integration task')

  const stats = await api('/dashboard/stats', { token: adminToken })
  assert.deepEqual(stats.body, { total: 1, completed: 1, pending: 0, inProgress: 0 })

  const adminNotifications = await api('/notifications', { token: adminToken })
  assert.ok(adminNotifications.body.notifications.some((item) => item.message.includes('in progress')))

  const projectDeleteDenied = await api(`/projects/${projectId}`, { token: adminToken, method: 'DELETE' })
  assert.equal(projectDeleteDenied.status, 409)

  const deletedTask = await api(`/tasks/${taskId}`, { token: adminToken, method: 'DELETE' })
  assert.equal(deletedTask.status, 200)
  const deletedProject = await api(`/projects/${projectId}`, { token: adminToken, method: 'DELETE' })
  assert.equal(deletedProject.status, 200)

  const logout = await api('/auth/logout', { token: memberToken, method: 'POST' })
  assert.equal(logout.status, 200)
  const revokedToken = await api('/profile', { token: memberToken })
  assert.equal(revokedToken.status, 401)
})

test('JWT access tokens contain the account subject, version, and expiration', () => {
  const token = createAccessToken({ id: new mongoose.Types.ObjectId().toString(), tokenVersion: 3 })
  const payload = jwt.verify(token, process.env.JWT_SECRET)
  assert.ok(payload.sub)
  assert.equal(payload.tokenVersion, 3)
  assert.equal(payload.exp - payload.iat, 8 * 60 * 60)
})

test('Mongoose task and project schemas reject invalid data', async () => {
  const invalidTask = new Task({
    title: '',
    projectId: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    status: 'Blocked',
  })
  await assert.rejects(invalidTask.validate(), (error) => error.name === 'ValidationError')

  const invalidProject = new Project({
    name: 'Project',
    description: 'x'.repeat(501),
    createdBy: new mongoose.Types.ObjectId(),
  })
  await assert.rejects(invalidProject.validate(), (error) => error.name === 'ValidationError')
})
