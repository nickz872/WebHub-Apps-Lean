# WebHub Apps Bootcamp welcome emails

An enrollment confirmation produces one HTML email and a matching plain-text part. Only the saved package is rendered. The editor, pricing comparisons and JavaScript never go to the student. The email summarizes the financial terms. It does not charge anyone, enroll a student, authorize payroll deductions, or establish a job offer.

## Open and review

Open **WebHub-Apps-Welcome-Preview.html** locally to compare the three example messages. The preview contains synthetic data and all three choices. Keep it private. Each individual message is also available in examples/. The templates/ folder contains standalone HTML and text copies with bracketed fields for a separate mail-merge system. Use the server renderer for regular delivery.

| Backend key | Price in USD | Email content |
| --- | ---: | --- |
| annual | $49 | One year of app access, exact saved start and end dates, exact renewal wording, no job or placement |
| introductory | $500 | Two $250 installments on the saved dates one week apart, no payroll deductions |
| standard | $3,500 | Deferred tuition. $0 at enrollment. Payment through payroll only after WebHub Apps hires the student and separate deductions are authorized. No hire means no balance under this proposal. |

The $0 pilot has its own agreement. The paid mailer rejects it and all other unknown codes. Review the financial language and policies before connecting real enrollment events. No jobs, salary amounts or start dates are promised. Have Florida counsel check the program, licensing and pricing structure. Covered schools cannot base a tuition reduction on how or when the student pays. See [Florida Statutes §1005.04](https://www.flsenate.gov/Laws/Statutes/2026/1005.04) and [Rule 6E-1.0032(7), page 11](https://www.fldoe.org/file/7748/Chapter6E-FAC.pdf#page=11).

## Connect an existing backend

Use Node.js 20 or later. The included tests, renderer, previews and Resend adapter require no packages to install. Keep src/ on the server. Never expose keys, internal preview files or a public endpoint that accepts a destination, package, price or arbitrary enrollment ID. Invoke the mailer from the trusted, authorized enrollment workflow once the selection and financial terms are saved. No deployment or table changes are included.

The simplest integration uses your own read and receipt functions. Pass the confirmed enrollment ID to the function returned by createWelcomeService.

```js
import { createWelcomeService } from './src/welcome.mjs';
import { createResendTransport } from './src/resend.mjs';

export function welcomeWorker(store, env = process.env) {
  return createWelcomeService({
    loadEnrollment: id => store.getConfirmedEnrollment(id),
    markAccepted: (id, messageId) => store.saveWelcomeReceipt(id, messageId),
    allowedOrigin: env.WELCOME_APP_ORIGIN,
    send: createResendTransport({
      apiKey: env.RESEND_API_KEY,
      from: env.WELCOME_FROM,
      replyTo: env.WELCOME_REPLY_TO || undefined
    })
  });
}
// In the existing confirmed-enrollment handler, after the transaction commits
// const welcome = welcomeWorker(store);
// await welcome(savedEnrollment.id);
```

The store methods above are integration points. The first returns the normalized record below, including the message ID if already accepted. The second persists the provider ID on that same enrollment and throws if it could not be saved.

### Supabase alternative

An adapter is included for an existing, authenticated server-side Supabase client. In the example, replace the table and column names with your actual schema. The adapter uses an explicit column list and a conditional update. It makes no database schema changes. Use an immutable snapshot per enrollment. Students must not be able to edit the confirmed price, status, recipient, dates, renewal policy or provider receipt.

```js
import { createBootcampMailer } from './src/backend.mjs';

export function makeWelcomeHandler(serverSupabase) {
  return createBootcampMailer({
    db: serverSupabase,
    table: 'enrollments',
    columns: {
      packageKey: 'selected_package',
      accessStartsOn: 'access_starts_on',
      accessEndsOn: 'access_ends_on',
      renewalTerms: 'renewal_terms'
    },
    // Map only actual saved package codes. Canonical keys already work.
    packageCodes: { app_1y: 'annual', intro: 'introductory', deferred: 'standard' }
  });
}
// Initialize once in your server worker. After confirmation, call
// await makeWelcomeHandler(serverSupabase)(savedEnrollment.id);
```

The default mapping in src/backend.mjs is an example, not a description of a live project. Configure every mapped column that exists in your database. Set an unused optional mapping to null. For data split across tables, use the custom store above or a writable view. If a computed value is needed, normalize the record in your own backend without overriding the student's saved dates or renewal policy.

### Record contract

| Field | Source and behavior |
| --- | --- |
| id, status | Opaque unique enrollment ID using letters, digits, underscore or hyphen. Status must be confirmed. |
| studentName, studentEmail | Saved display name and one verified recipient. The email address stays in the envelope. No phone, address or signature is needed. |
| packageKey, currency, amountCents | A single key from the table above. Currency is USD. The agreed total must match 4900, 50000 or 350000 cents respectively. This is the price, separate from the amount already paid. |
| accessStartsOn, accessEndsOn | Annual only. Saved YYYY-MM-DD calendar dates. The renderer checks for a one-year period and displays the saved dates in English without shifting time zones. Never substitute today's date. |
| renewalTerms | Annual only. Exact approved plain-text wording for this enrollment, including renewal price, timing and cancellation instructions where applicable. Missing data stops delivery. No default renewal policy. |
| firstDueOn, secondDueOn | Introductory only. Saved YYYY-MM-DD installment dates seven days apart. |
| welcomeMessageId | Initially null. Store the provider message ID after API acceptance. An existing ID skips the send. |
| agreementUrl | Optional trusted HTTPS link to the student's authenticated, package-specific agreement. Set WELCOME_APP_ORIGIN to its exact origin. If omitted, the email directs the student to reply. |
| paidCents, cancellationTerms | Optional verified payment total and approved plain-text policy for this package only. No defaults are invented. Keep other packages and links out of free-text terms. |

Use an origin without a path, a verified sender and a monitored reply inbox in the server environment. See .env.example. The optional receipt and agreement fields are mapped to null by default in the Supabase adapter. To enable them, map each to an existing column. Do not put personal information or access tokens into URLs. Dates and the policy must come from the saved enrollment, including any auto-renewal details. Missing or conflicting data is an error. Resolve it before retrying.

### Delivery and updates

The service shares simultaneous sends within one worker, reuses a stable per-enrollment idempotency key and skips an already recorded message. [Resend retains idempotency keys for 24 hours](https://resend.com/docs/dashboard/emails/idempotency-keys). Use a durable single-consumer queue or database claim for multiple workers. If a receipt cannot be persisted, reconcile with the provider before retrying, especially after 24 hours. Provider acceptance does not establish inbox delivery. No message content or credentials are logged by this module.

Run the following commands in this folder. All tests use fake senders and synthetic records.

```sh
npm run build
npm test
npm run preview
```

Edit email/welcome.html and email/email.css for design changes. Edit src/welcome.mjs for the wording or business rules. The build embeds the layout into src/layout.mjs. The preview command rebuilds the internal preview, samples and tokenized exports. Never send the multi-package preview itself.

For manual merge templates, replace [STUDENT_name] with HTML-escaped student text. The annual template also uses [ACCESS_start], [ACCESS_end] and [ACCESS_renewal_terms]. The introductory template uses [PAYMENT_first_due] and [PAYMENT_second_due]. Set the envelope recipient from the saved student email. The server renderer already handles these substitutions and checks.

Technical references include [Resend email API](https://resend.com/docs/api-reference/emails/send-email), [Supabase select](https://supabase.com/docs/reference/javascript/select) and [Supabase update](https://supabase.com/docs/reference/javascript/update).
