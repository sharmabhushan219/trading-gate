# Trade Gate Frontend

React + TypeScript + Vite frontend for the Trade Gate dashboard.

## Features

- Live gate status view for NIFTY trade conditions
- Chart page with indicator overlays
- Trade journal for paper and real trades
- Same-origin API support for production deployments

## Development

Install dependencies:

```bash
npm install
```

Start the frontend dev server:

```bash
npm run dev
```

The app expects the backend API at `VITE_API_URL`. If that variable is not set, it uses the current origin, which works for production when the backend serves the built frontend.

Example `.env`:

```bash
VITE_API_URL=http://localhost:3001
```

## Build

Create a production build:

```bash
npm run build
```

Preview the built frontend locally:

```bash
npm run preview
```

## Production Notes

- In production, the backend can serve the generated `dist/` files directly.
- If you deploy frontend and backend separately, set `VITE_API_URL` to the public backend URL.
- Keep `.env` files out of version control. Use `.env.example` as the template for local setup.
