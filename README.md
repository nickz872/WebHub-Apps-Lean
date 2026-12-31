# WebHub-Apps-Lean

The WebHub Apps Bootcamp app: a plain HTML page (`index.html`) connected to the
Supabase project **WebHub-Apps-Lean**. Vercel publishes it from the `main`
branch at https://webhub-apps-lean.vercel.app.

Built by the WebHub Apps team.

## What's in here

| File | What it does |
| --- | --- |
| `index.html` | The whole app: sign-in, enrollment wizard, classroom, Code lab, Mentor Space, tuition, System check |
| `config.js` | Public Supabase settings (project URL and publishable key). No secrets. |
| `.env.example` | List of env values. Copy to `.env.local` for server code later; git ignores it. |
| `supabase/config.jsonc` | Supabase settings kept in code (sign-in redirect URLs and more) |
| `supabase/migrations/` | Every database change, in order |

## How to run it

- **Live:** open https://webhub-apps-lean.vercel.app after the pull request is merged.
- **On a computer:** in this folder run `npx serve .` and open the address it prints.
  Opening `index.html` straight from disk works too, but email sign-in links only
  come back to the live address.

## Checking the connection

Open **System check** in the app. The line "Database (Supabase): connected" with
the test row's text means the app is reading from Supabase.

## Sign-in setup (one time, in the Supabase dashboard)

Sign-in links send people back to the site address. In your Supabase dashboard,
open **Authentication**, then **URL Configuration**, and set:

- Site URL: `https://webhub-apps-lean.vercel.app`
- Redirect URLs: add `https://webhub-apps-lean.vercel.app`

The same values are saved in `supabase/config.jsonc`.

## Secrets

Never put a secret key or the database password in `index.html`, `config.js`
or any committed file. Put them only in your own `.env.local`.
