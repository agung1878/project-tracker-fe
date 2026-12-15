# Project Tracker — React Frontend

React + TypeScript + Vite frontend for the Go CRUD backend in `/Users/macbook/workdir/go/project_tracker`.

## Run locally

Use Node.js 22.12+ (Node 24 recommended for this repository) and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://127.0.0.1:5173**. Start PostgreSQL, apply migrations, and run the Go API separately using the backend's README. The default API address is `http://127.0.0.1:8080`.

The development server proxies `/api`, `/healthz`, and `/readyz`. It changes the upstream Host and translates matching same-origin requests to the upstream Origin, preserving the backend's local access checks. Use the Vite URL rather than opening `index.html` directly or calling the API from another browser origin. `API_PROXY_TARGET` must be a plain HTTP loopback origin; it is server-side configuration, not a browser secret.

## Supported workflows

- Create, read, edit, and delete projects, people, and stakeholder profiles.
- Search/filter projects; browse a table or yearly timeline.
- Add, complete, edit, delete, and reorder weighted project stages, including multiple assignees.
- Replace project teams and stakeholder membership; edit the project's complete RACI matrix.
- Inspect workload and print weekly reports from persisted stage completion dates.
- Handle unavailable APIs, empty workspaces, protected references, and stale writes without silently replacing user data.

Top-level API collections are fully paginated; bundle reads verify that project and child versions agree. Dates stay as calendar strings. Write payloads explicitly exclude server metadata. When a save conflicts, the draft stays in the form; an explicit reload discards it after confirmation. No failed write is automatically retried.

Forms are disabled during submission and remain open on failure. Successful writes close the form before refreshing the workspace, so a refresh failure does not resubmit a completed creation. Editing is disabled while refresh is pending or has failed. RACI drafts prompt before navigating away.

## Development commands

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

`npm test` compiles tests into ignored `.test-build/` and runs the Node test runner with jsdom and React Testing Library. Tests mock the documented API and use no real client data. `npm run preview` serves the build at **http://127.0.0.1:4173** with the same local proxy.

## Current scope

This app uses the implemented CRUD endpoints. OAuth login, shared deployment, browser-data migration, Plane file imports, and complete JSON backups remain backend milestones. There are no placeholder login or import controls. Printing weekly reports uses the browser's print/PDF dialog.

Workspace data is fetched on startup and explicit refresh; updates from other users are not streamed. Larger workspaces load project bundles with bounded concurrency. The server's ETags are numeric versions: all project-child writes share the parent version, while people/stakeholders use their own versions.

Production output is in `dist/`. Before shared deployment, implement the backend's planned OAuth/roles and serve frontend assets plus `/api/v1` through one authenticated HTTPS origin. Vite dev/preview servers and the unauthenticated CRUD backend are configured for local use.

See [AGENTS.md](AGENTS.md) for contributor guidelines and the backend's `docs/api.md` for the API contract.
