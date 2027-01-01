# DevTask Manager API

The Express API uses MongoDB/Mongoose, bcrypt password hashing, expiring JWT access tokens, role-based authorization, request validation, Helmet security headers, and rate limits on registration/login.

## Local setup

1. Install MongoDB locally or create a MongoDB Atlas database.
2. Copy `.env.example` to `.env` and configure `MONGODB_URI`, a unique `JWT_SECRET` of at least 32 characters, and `ADMIN_EMAIL`.
3. Run `npm install`, `npm test`, then `npm run dev`.
4. Start the frontend with the steps in `frontend/README.md`.

The first account registered in development becomes an admin. In production, only the account whose email matches `ADMIN_EMAIL` becomes an admin; all other registrations are members. Admins manage projects and team roles. Members can create tasks, edit/delete tasks they created, and change the status of tasks assigned to them. Every authenticated member can view shared workspace tasks.

`GET /api/health` reports whether MongoDB is connected. `GET /api/tasks` supports search, status/priority/project filters, sort by `date`, `priority`, or `title`, and optional `page`/`limit` pagination. `GET /api/dashboard/stats` provides live task counts. Import `postman/DevTask Manager.postman_collection.json` to try the API.

## Production notes

Set `NODE_ENV=production`, configure a strong JWT secret, MongoDB URI with TLS and least-privilege credentials, `ADMIN_EMAIL`, `CORS_ORIGINS`, and `PORT` as environment variables or managed secrets. Never deploy `.env` or commit production secrets. The API uses stateless 8-hour access tokens; logout removes the token in the client, and tokens otherwise expire naturally.
