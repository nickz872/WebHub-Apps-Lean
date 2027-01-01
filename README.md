# WebHub-Apps-Lean

The WebHub Apps Bootcamp app: a plain HTML page (`index.html`) connected to the
Supabase project **WebHub-Apps-Lean**. Vercel publishes it from the `main`
branch at https://webhub-apps-lean.vercel.app.

Built by the WebHub Apps team.

## What's in here

| File | What it does |
| --- | --- |
| `intro.html` | The introduction: 7 cards a new visitor swipes through before the app opens |
| `index.html` | The whole app: sign-in, enrollment wizard, classroom, Code lab, Mentor Space, My tuition, Approval page, Admin, System check |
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

Built with Bare Skeleton Linear Development, one milestone at a time:

1. Pure skeleton, zero-key build and health pipe (done, aligned with the app description)
2. Sign-in, roles (student, admin) and cohorts (code merged; its Supabase tables are still to be added)
3. Core data model and primary input
4. Core engine and business workflow
5. Complete end-to-end loop with mock adapters
6. Live external integrations and automation (the OpenAI mentor)
7. Pricing, entitlements and Stripe billing
8. Advanced capabilities, operations and resilience
9. Security hardening, compliance, auditability and SEO
10. Testing, UI/UX polish, responsive layout and production launch

All testing is saved for milestone 10.

## The introduction

The first time someone opens the site, `index.html` sends them to `intro.html`:
seven cards that turn in 3D as they swipe. **Skip** (top right) or **Start**
(last card) opens the app, and this browser remembers it, so the next visit
goes straight to the app. The **Introduction** button in the app's menu shows
the cards again. Sign-in links coming back from email always open the app.

## Roles and cohorts (milestone 2)

- Everyone who signs in gets a profile with the role **student**.
- An **admin** sees the Admin screen: add cohorts, and set each person's role and cohort.
- A cohort is a group of students who start together. Students see only their own cohort.
- The database enforces this with Row Level Security, so a student can't make
  themselves an admin even by changing the page.
- The first admin is set once in Supabase (in the Table Editor, open
  `profiles` and change your row's role to `admin`).

## Emails

When a student accepts the agreement and continues, a welcome email is queued
(`CONFIG.emails.agreementAccepted` in `index.html`). Nothing is sent yet: the
templates come next, and sending moves to the server so no email key is ever in
the page.

## Checking the connection

Open **System check** in the app. "Supabase: reachable" (signed out) or
"Supabase: connected, your profile loaded" (signed in) means the app can talk to
your Supabase project.

## Sign-in setup (one time, in the Supabase dashboard)

Sign-in links send people back to the site address. In your Supabase dashboard,
open **Authentication**, then **URL Configuration**, and set:

- Site URL: `https://webhub-apps-lean.vercel.app`
- Redirect URLs: add `https://webhub-apps-lean.vercel.app`

The same values are saved in `supabase/config.jsonc`.

## Secrets

Never put a secret key or the database password in `index.html`, `config.js`
or any committed file. Put them only in your own `.env.local`.
