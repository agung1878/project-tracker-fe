# Repository Guidelines

## Project Structure & Module Organization

This React and TypeScript application supports Project Tracker 2027. `src/App.tsx` owns navigation and workspace loading. `src/features/` contains screens and editing forms; `src/components/` contains shared controls. Keep API contracts in `src/types.ts`, requests in `src/api.ts`, and layout styles in `src/styles.css`. Static assets live in `public/`; automated tests live in `tests/`.

The Go backend is maintained separately at `/Users/macbook/workdir/go/project_tracker`. Read its `docs/api.md` before changing payloads or version handling.

## Build, Test, and Development Commands

- `npm ci`: install locked dependencies.
- `npm run dev`: start Vite and its local API proxy.
- `npm run build`: type-check and produce `dist/`.
- `npm run preview`: serve the build with the local API proxy.
- `npm run typecheck`: check TypeScript without emitting files.
- `npm test`: compile and run the Node test suite with jsdom and React Testing Library.

Start PostgreSQL and the Go API separately. Configure `API_PROXY_TARGET` in `.env.local`. Preview is for local checks, not shared deployment.

## Coding Style & Naming Conventions

Use functional components, strict TypeScript, two-space indentation, and descriptive names. Component files use PascalCase; utilities use short descriptive names. Imports use `.js` specifiers so emitted test modules run directly in Node. Preserve Indonesian UI labels and backend fields such as `nama`, `bobot`, and `doneAt`. Render user text through React; avoid raw HTML insertion.

## Testing Guidelines

Name tests `*.test.ts` or `*.test.tsx`. Test pagination, writable payload selection, conflicts, and important user workflows with fictional fixtures and explicit mocks. Check keyboard access, form errors, empty states, and narrow layouts after visible changes. No coverage threshold is configured.

## Commit & Pull Request Guidelines

No Git-history convention is established. Use imperative subjects such as `Add stage editing`. PRs should describe behavior changes, link relevant issues, record validation, and include screenshots for UI changes.

## Data & API Safety

PUT requests contain complete writable payloads. Project-child writes use the project version; shared profiles have independent versions. Preserve drafts after failures and never blindly retry stale writes. Do not substitute demo records when the API fails. Keep credentials outside browser-exposed `VITE_` variables; OAuth remains a backend milestone.
