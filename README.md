# Dynamic Portfolio & Admin Dashboard

A portfolio website whose content (profile, skills, projects, achievements) is managed from an admin page, through a REST API. No source edits are needed to change content.

## Live links (fill in after deploying)

- Public portfolio: https://portfolio-admin-0pco.onrender.com/
- Admin dashboard: https://portfolio-admin-0pco.onrender.com/admin.html
- GitHub repository: https://github.com/KC-Harshitha/portfolio-admin

## Architecture

```
public/admin.html + admin.js ──┐
                               ├──► Express REST API (server.js) ──► in-memory object `db`
public/index.html + app.js   ──┘
```

- Both pages read and write only through the API, so they always show the same data.
- Reading is public. Creating, updating and deleting need the header `x-admin-key`.
- Text is inserted into the pages with `textContent`, never `innerHTML`, so stored text cannot inject HTML.

## Run locally

```bash
npm install
npm start          # http://localhost:3000   admin: http://localhost:3000/admin.html
```

Set your own key: `ADMIN_KEY=mysecret npm start` (default is `admin123`).

## API

| Method | Route | Purpose | Success |
|---|---|---|---|
| GET | /api/portfolio | everything in one response | 200 |
| GET | /api/admin/check | check the admin key (used by the Unlock button) | 200 / 401 |
| GET / PUT | /api/profile | read / replace profile | 200 |
| GET | /api/{skills,projects,achievements} | list | 200 |
| GET | /api/{...}/:id | one item | 200 |
| POST | /api/{...} | create | 201 |
| PUT | /api/{...}/:id | replace an item | 200 |
| DELETE | /api/{...}/:id | delete | 204 |

Errors are JSON: `{ "error": "...", "details": ["..."] }`

| Code | When |
|---|---|
| 400 | missing/empty field, wrong type, number out of range, too long, link not http(s), bad ID, invalid JSON |
| 401 | wrong or missing admin key |
| 404 | item or route not found |
| 409 | duplicate skill name or title |
| 413 | body too large |

Fields: profile email must look like an email address; skills `{name, level 0-100}`; projects `{title, description, link?}`; achievements `{title, year 1990-2100}`; profile `{name, title, bio, email?}`.

## Deploy (Render)

1. Push this folder to a GitHub repository (do not commit `node_modules`).
2. On render.com: New → Web Service → pick the repo.
3. Build command `npm install`, start command `npm start`.
4. Add an environment variable `ADMIN_KEY` with your own secret.
5. Public site is the service URL, admin is `/admin.html`.

## Known limitations

- Data is in memory: it resets to the starting content in `seed.js` when the server restarts or the free host sleeps. Put your real details in `seed.js` as defaults, and use the admin page for live changes.
- One shared admin key, sent in a header (use HTTPS when deployed). No user accounts.
- No image upload, no pagination.
