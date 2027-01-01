const jwt = require('jsonwebtoken')
const User = require('../models/User')

function createAccessToken(user) {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters.')
  return jwt.sign({ tokenVersion: user.tokenVersion || 0 }, secret, { subject: user.id, expiresIn: '8h' })
}

async function authenticate(req, res, next) {
  const authorization = req.get('authorization') || ''
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return res.status(401).json({ error: 'Authentication is required.' })

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    const user = await User.findById(payload.sub).select('_id name email role tokenVersion')
    if (!user) return res.status(401).json({ error: 'The account for this token no longer exists.' })
    if (payload.tokenVersion !== user.tokenVersion) return res.status(401).json({ error: 'Your session has been signed out. Please sign in again.' })
    req.user = user
    next()
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' })
    }
    next(error)
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: 'You do not have permission to perform this action.' })
    next()
  }
}

module.exports = { authenticate, createAccessToken, requireRole }
