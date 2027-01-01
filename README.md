# WebHub-Apps-Lean

The WebHub Apps Bootcamp app: a plain HTML page (`index.html`) connected to the
Supabase project **WebHub-Apps-Lean**. Vercel publishes it from the `main`
branch at https://webhub-apps-lean.vercel.app.

Built by the WebHub Apps team.

## What's in here

| File | What it does |
| --- | --- |
| `intro.html` | The introduction: 7 cards a new visitor swipes through before the app opens |
| `index.html` | The whole app: sign-in, enrollment wizard (3 paid packages), classroom, Code lab, Mentor Space, My tuition, Approval page, Admin, System check |
| `styles.css` | The look: space black and chrome, laid out like the WebHub_Apps_Bootcamp demo UI |
| `config.js` | Public Supabase settings (project URL and publishable key). No secrets. |
| `.env.example` | List of env values. Copy to `.env.local` for server code later; git ignores it. |
| `supabase/config.jsonc` | Supabase settings kept in code (sign-in redirect URLs and more) |
| `supabase/migrations/` | Every database change, in order |
| `supabase/functions/mentor-space-add/` | Astra's server-only creation endpoint and the founder approval action |
| `supabase/functions/enroll/` | Server code: saves an enrollment and sends the welcome email |
| `email/` | The welcome email design (HTML and CSS) |
| `tests/` | Offline Node tests and a local PostgreSQL check for Mentor Space |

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

## How the Mentor space works

The page reads `mentor_space_items` when a signed-in student opens Mentor
Space and refreshes it every 30 seconds while visible. Both views share the
same published rows. The one blank cell is drawn on the page and never saved.
When there are no published rows, the page labels the original examples and
keeps the sample date announcement out of the feed. Opening a creation loads
its source on demand, inside the existing sandboxed preview.

Astra's server sends one JSON object per POST to `mentor-space-add` with the
Supabase-provided service role JWT as a bearer token. Keep it on the server.
For example, the request body for a local approval test is

```json
{"kind":"announcement","title":"Tuition update","summary":"The fee is $500."}
```

Use `app`, `website`, `announcement` or `idea` for `kind`. Include a title
and a summary or source code. For apps and websites, supply the HTML in
`code`. Astra can also provide a `topic` such as `money`, `jobs` or `dates`.
The server checks announcement text and topic itself. It ignores caller
approval fields. This placeholder uses English keywords and date patterns,
so it can miss indirect wording or flag ambiguous text. No OpenAI call runs.

For the example above, the founder sees the pending row under **Approval →
Announcements waiting for you**. Approve sends only the action and row ID
with the founder's session. The function verifies the user through Auth.
A service-only database function checks the current admin role and records
the approval time and reviewer in one operation. Browser accounts have
read-only table access, including admins.

The migration depends on the existing roles and cohorts migration. Keep
JWT verification on for `mentor-space-add`. Browser origins use the existing
`APP_ORIGINS` setting. Production rollout needs separate founder approval.

## Enrollment and the welcome email

When a signed-in student accepts the agreement, the page calls the Supabase
Edge Function **enroll** (`supabase/functions/enroll/`). It:

1. Checks who is signed in and uses the email address of that account.
2. Saves the enrollment in the `enrollments` table, with the price set on
   the server (never by the page):
   - Standard Partner (`standard`): $3,500 deferred tuition, $0 at enrollment
   - Introductory Partner (`introductory`, saved in the page as `intro`):
     $500 in two $250 payments, due at enrollment and one week later
   - Independent Learner (`annual`): $49 for one year, with the start and end
     dates and the renewal wording saved on the enrollment
3. Sends the welcome email for that package only (the design and wording are
   in `email/` and `supabase/functions/_shared/welcome/`, from Athena's
   WebHub-Apps-Welcome-Emails package; see `email/README-from-athena.md`).

Safety built in:

- No real email is sent unless the secret `WELCOME_EMAIL_MODE` is `live`.
  Otherwise the email is built and checked, and nothing is sent.
- One enrollment per student, one welcome email per enrollment (database
  rule, a claim, and Resend's idempotency key).
- A failed email never removes the enrollment. Accepting again, or calling
  the function again, retries safely.
- The money terms of a saved enrollment can't be changed or deleted.
- Nothing here charges money or starts a payroll deduction.
- The Sneak Peek ($0, 3 days) is not part of this flow and has no agreement email.
- The friends-and-testers pilot stays separate from the four public options
  (Sneak Peek, Independent Learner, Introductory Partner, Standard Partner).
- The paid packages are proposals pending legal review.

### Server secrets (Supabase dashboard, Edge Functions, Secrets)

| Name | What to put |
| --- | --- |
| `WELCOME_EMAIL_MODE` | `live` to send real email. Leave unset to test without sending. |
| `RESEND_API_KEY` | Your Resend API key |
| `WELCOME_FROM` | A sender on a domain verified in Resend, like `WebHub Apps <welcome@webhubapps.store>` |
| `WELCOME_REPLY_TO` | The inbox that answers students |
| `ANNUAL_RENEWAL_TERMS` | The exact renewal wording for the Independent Learner package. Until it is set, that package can't be chosen. |
| `APP_ORIGINS` | Optional. Sites allowed to call the function. Default `https://webhub-apps-lean.vercel.app` |

## Tests

On a computer with Node.js 20 or later, in this folder:

```sh
npm test
```

This runs the email, enrollment and Mentor Space handler tests with test
doubles. No email is sent. To check actual row permissions, run
`tests/mentor-space.sql` as postgres on a disposable local Supabase database
after the migrations. It uses temporary test identities and rolls back.

If you change `email/welcome.html` or `email/email.css`, run
`npm run build:email` first.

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
