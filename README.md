# WebHub-Apps-Lean

The WebHub Apps Bootcamp app: a plain HTML page (`index.html`) connected to the
Supabase project **WebHub-Apps-Lean**. Vercel publishes it from the `main`
branch at https://webhub-apps-lean.vercel.app.

Built by the WebHub Apps team.

## What's in here

| File | What it does |
| --- | --- |
| `index.html` | The whole app: sign-in, enrollment wizard, classroom, Code lab, Mentor Space, My tuition, Approval page, System check |
| `styles.css` | The look, built from the WebHub Apps glass kit |
| `config.js` | Public Supabase settings (project URL and publishable key). No secrets. |
| `.env.example` | List of env values. Copy to `.env.local` for server code later; git ignores it. |
| `supabase/config.jsonc` | Supabase settings kept in code (sign-in redirect URLs and more) |
| `supabase/migrations/` | Every database change, in order |

## How to run it

- **Live:** open https://webhub-apps-lean.vercel.app after the pull request is merged.
- **On a computer:** in this folder run `npx serve .` and open the address it prints.
  Opening `index.html` straight from disk works too, but email sign-in links only
  come back to the live address.

## Product description

The app follows "WebHub Apps Bootcamp: app description and journeys"
(Dec 31, 2026): Astra, the AI mentor, runs the class, and the founder approves
the decisions about money, jobs and dates on the Approval page.

## Build milestones

Bare Skeleton Linear Development, one milestone at a time. This version is
milestone 1, the bare skeleton. All testing is saved for milestone 10
(testing, polish and launch).

## Emails

When a student accepts the agreement and continues, a welcome email is queued
(`CONFIG.emails.agreementAccepted` in `index.html`). Nothing is sent yet: the
templates come next, and sending moves to the server so no email key is ever in
the page.

## Checking the connection

Open **System check** in the app. "Supabase: reachable" means the app can talk
to your Supabase project.

## Sign-in setup (one time, in the Supabase dashboard)

Sign-in links send people back to the site address. In your Supabase dashboard,
open **Authentication**, then **URL Configuration**, and set:

- Site URL: `https://webhub-apps-lean.vercel.app`
- Redirect URLs: add `https://webhub-apps-lean.vercel.app`

The same values are saved in `supabase/config.jsonc`.

## Secrets

Never put a secret key or the database password in `index.html`, `config.js`
or any committed file. Put them only in your own `.env.local`.
