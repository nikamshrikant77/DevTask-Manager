# DevTask Manager frontend

The frontend uses React, Vite, and Tailwind CSS.
The dashboard uses local sample tasks in `src/data/tasks.json`; it does not
connect to the backend yet. Recent tasks can be filtered by status and are
displayed with the reusable `TaskCard` component.

## Development

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Run `npm run build` to create a production
build, or `npm run lint` to check the source.
