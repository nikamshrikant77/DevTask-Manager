require('dotenv').config()

const mongoose = require('mongoose')
const app = require('./app')

const { MONGODB_URI, JWT_SECRET, PORT = 3000 } = process.env

if (!MONGODB_URI) {
  console.error('MONGODB_URI is required. Copy backend/.env.example to backend/.env and configure it.')
  process.exit(1)
}

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must contain at least 32 characters.')
  process.exit(1)
}

if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_EMAIL) {
  console.error('ADMIN_EMAIL is required in production so the initial administrator can be provisioned safely.')
  process.exit(1)
}

mongoose.connect(MONGODB_URI)
  .then(() => {
    app.listen(PORT, () => console.log(`DevTask API listening on port ${PORT}`))
  })
  .catch((error) => {
    console.error('Unable to connect to MongoDB:', error.message)
    process.exit(1)
  })
