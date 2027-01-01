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
| `supabase/functions/enroll/` | Server code: saves an enrollment and sends the welcome email |
| `supabase/functions/pay/` | Server code: opens a Stripe Checkout page (card, Link) for what the student owes |
| `supabase/functions/stripe-webhook/` | Server code: Stripe tells it a payment went through, and it marks the installment paid |
| `email/` | The welcome email design (HTML and CSS) |
| `tests/` | Tests for the email, the enrollment flow and payments (`npm test`) |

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
- Enrolling charges nothing and never starts a payroll deduction. Paying is a separate step (see Payments with Stripe).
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

## Payments with Stripe (card and Link)

Students pay on Stripe's own secure Checkout page. Stripe shows card, Link
(Stripe's saved-details wallet) and any other payment method turned on in
the Stripe dashboard. WebHub Apps never sees a card number.

What each package pays:

| Package | What the student pays in the app |
| --- | --- |
| Introductory Partner | $250, then $250 one week later. The student taps Pay for each one in My tuition. No card is saved and nothing is charged automatically. |
| Independent Learner | $49 once, for one year of access. It does not renew by itself. |
| Standard Partner | Nothing at enrollment, so there is no Pay button. |

How it works:

1. The student taps **Pay** in My tuition. The page calls the Edge Function
   **pay** (`supabase/functions/pay/`). It checks who is signed in, finds the
   next installment their saved enrollment owes, and opens a Stripe Checkout
   page for that amount. The page never sends a price.
2. The student pays on Stripe and comes back to the app.
3. Stripe tells the Edge Function **stripe-webhook**
   (`supabase/functions/stripe-webhook/`). It checks Stripe's signature, then
   marks the installment paid in the `payments` table. Only this step marks
   anything paid, so coming back to the page never does.

Safety built in:

- Prices live on the server (`supabase/functions/_shared/payments.mjs`) and
  the database refuses any other amount.
- Each installment can be paid once. Tapping Pay twice opens the same Stripe
  page. If a student still manages to pay twice, the payment is flagged on the
  Approval page so you can refund one.
- A paid payment can't go back to unpaid, can't be changed and can't be
  deleted. Refunds and disputes made in Stripe show up on the Approval page.
- Bank methods that take days show "Processing" until the money arrives.
- Stripe metadata holds only IDs, never names or email addresses.
- With no Stripe key set, Pay answers "Payments are not switched on yet" and
  nothing is charged.
- Test mode or real money is decided by which Stripe keys you set. Payments
  made with test keys show "(Stripe test mode)" in the app.
- The paid packages are still proposals pending legal review.

### Switching payments on (test mode first)

1. Stripe: create a restricted key with **Checkout Sessions: Write** at
   https://dashboard.stripe.com/test/apikeys
2. Stripe: check that Link is on at
   https://dashboard.stripe.com/test/settings/payment_methods
3. Stripe: add a webhook endpoint at
   https://dashboard.stripe.com/test/webhooks with the address
   `https://cxkecramrkwdgkmqieer.supabase.co/functions/v1/stripe-webhook`
   and these events: `checkout.session.completed`,
   `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `charge.refunded`,
   `charge.dispute.created`. Copy its signing secret (starts with `whsec_`).
4. Supabase: add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` at
   https://supabase.com/dashboard/project/cxkecramrkwdgkmqieer/functions/secrets
5. Pay with a Stripe test card (4242 4242 4242 4242, any future date, any
   CVC) and check that My tuition shows "Paid (Stripe test mode)".

Test payments stay on record, marked test mode, so try it with a test
student account, not a real student's.

For real money, repeat steps 1 to 4 in live mode (the same dashboard pages
without `/test`) once the Stripe account is activated, and replace both
secrets.

Both functions check the caller themselves, so they are deployed with
"Verify JWT" off: **pay** checks the student's sign-in token, and
**stripe-webhook** checks Stripe's signature.

## Tests

On a computer with Node.js 20 or later, in this folder:

```sh
npm test
```

This runs Athena's 19 email tests, the enrollment tests and the payment tests. They use a
pretend database, a pretend email service and a pretend Stripe, so
nothing is sent or charged.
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
