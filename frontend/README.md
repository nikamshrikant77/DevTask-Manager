# DevTask Manager frontend

The React dashboard uses React Router for task detail routes and Axios for API requests. It includes JWT authentication, task create/read/update/delete, assignment, project and role management, notifications, dashboard statistics, title search, status/priority/project filters, sorting, and client-side pagination.

## Local setup

Start MongoDB and the backend first:

```sh
cd backend
npm install
copy .env.example .env
npm run dev
```

Configure `backend/.env` before starting the API. In another terminal:

```sh
cd frontend
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:3000`. To use a different API origin, set `VITE_API_URL` in a local `.env` file. Run `npm run lint` and `npm run build` before deployment.

Direct task links use the `/tasks/:taskId` route. Static hosting must rewrite client-side routes to `index.html`.
