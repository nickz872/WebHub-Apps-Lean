// =====================================================================
// LESSONS: the words shown in the classroom, one block per level.
// Written in advance. Later, Astra writes them on the server.
//
//   title, who   the level's name and who it is for
//   method       "The method at this level"
//   build        "What you build at this level"
//   check        the checkpoint. The FIRST answer is the right one
//                (the page changes the order on screen).
//   tech         one lesson per button: [explanation, example]
// =====================================================================
const LESSONS = [
  {
    "title": "Welcome to the web",
    "who": "For people who use a phone every day and have never built anything.",
    "method": "We build an app like a house. First the frame, then the wiring, then the paint. We finish one step and check it before we start the next.",
    "build": "A one-page app on paper: what it is called, who it is for and the one thing it does.",
    "check": {
      "question": "You want to go back to how your project looked yesterday. Which tool helps?",
      "answers": [
        "GitHub",
        "Stripe",
        "Vercel"
      ],
      "why": "GitHub keeps a copy each time you save, so yesterday’s version is still there."
    },
    "tech": {
      "HTML": [
        "HTML is the parts of a page: a title, some words, a photo, a button. Each part goes between two tags, like putting a label on a box.",
        "<h1>My bakery</h1>\n<p>Fresh bread every morning.</p>\n<button>Order</button>"
      ],
      "CSS": [
        "CSS is how the page looks: its colors, sizes and spacing. HTML is the house, and CSS is the paint and furniture.",
        "h1 {\n  color: purple;\n}"
      ],
      "JS": [
        "JavaScript is what makes the page do something. HTML is the button, CSS is its color, and JavaScript is what happens when you tap it.",
        "When someone taps Order:\n  show \"Thank you!\""
      ],
      "GitHub": [
        "GitHub is the photo album of your project. Every time you save, it keeps a copy, so you can always go back.",
        "Monday: added the title\nTuesday: added the photo\nWednesday: changed the button"
      ],
      "Vercel": [
        "Vercel is the address. It puts your app on the internet so anyone can open it by tapping a link.",
        "You tap: my-bakery.vercel.app\nThe page opens"
      ],
      "Stripe": [
        "Stripe is the cash register. It takes card payments safely, so your app never has to hold the card number.",
        "Customer taps Pay\nStripe checks the card\nYour app hears: paid"
      ],
      "Supabase": [
        "Supabase is the filing cabinet. When you make an account in an app, your name has to be kept somewhere. This is the somewhere.",
        "Name: Ana\nEmail: ana@example.com\nJoined: today"
      ],
      "AI": [
        "AI is a helper you talk to in plain words. You describe what you want, it writes a first version, and you check it.",
        "You: Make a page for my bakery with a\nphoto and an order button."
      ]
    }
  },
  {
    "title": "How an app works",
    "who": "For people who are curious about what happens after they tap.",
    "method": "Every app has a part you see and a part you don’t. We begin with a very plain version of both and prove they can talk to each other.",
    "build": "Your first small page with a heading, a photo, a button and your own colors, saved in a GitHub repo.",
    "check": {
      "question": "You want to change the color of a button. Which one do you use?",
      "answers": [
        "CSS",
        "HTML",
        "GitHub"
      ],
      "why": "CSS controls how things look. HTML creates the button, and JavaScript makes it react."
    },
    "tech": {
      "HTML": [
        "Tags can hold extra details called attributes. A link needs an address. A photo needs a file, plus a description for people who can’t see it.",
        "<a href=\"menu.html\">See the menu</a>\n<img src=\"bread.jpg\" alt=\"Warm bread on a table\">"
      ],
      "CSS": [
        "A CSS rule has three parts: who you are styling, what you are changing and the new value. A class lets you style only the parts you choose.",
        ".order-button {\n  background: blue;\n  color: white;\n  font-size: 18px;\n}"
      ],
      "JS": [
        "A variable is a named box that holds a value. A function is a set of steps with a name, so you can use the steps again.",
        "const bread = 'Sourdough';\n\nfunction greet(name) {\n  return 'Hello, ' + name;\n}\n\ngreet('Ana'); // Hello, Ana"
      ],
      "GitHub": [
        "A project folder on GitHub is called a repository, or repo. Each saved step is a commit, with a short note saying what changed.",
        "Repo: my-bakery\nCommit: \"Add opening hours\""
      ],
      "Vercel": [
        "When you open a link, your phone asks a computer called a server for the page. Vercel runs those servers for you.",
        "Phone: May I have the home page?\nServer: Here it is."
      ],
      "Stripe": [
        "At checkout, the app sends the customer to a Stripe page. Stripe takes the payment, then tells the app whether it worked.",
        "App → Stripe page → back to app"
      ],
      "Supabase": [
        "When you tap Save, your information travels to Supabase and is stored in a table, much like a spreadsheet with rows and columns.",
        "| id | name | email           |\n| 1  | Ana  | ana@example.com |"
      ],
      "AI": [
        "A request to AI is called a prompt. A clear prompt says what to build, who it is for and what to leave out.",
        "Build: a contact page\nFor: bakery customers\nLeave out: animations"
      ]
    }
  },
  {
    "title": "Building a page",
    "who": "For people ready to write their first real page.",
    "method": "The bare skeleton is plain HTML: headings, buttons and forms with no decoration. If the skeleton makes sense, styling it later is easy.",
    "build": "A personal page with a heading, a photo, a contact form and a live link.",
    "check": {
      "question": "What does the bare skeleton contain?",
      "answers": [
        "The plain structure of the page",
        "The final colors and animation",
        "The customer’s card details"
      ],
      "why": "Structure comes first. Color and motion arrive at the last milestone."
    },
    "tech": {
      "HTML": [
        "A full page has a head, with information for the browser, and a body, with what people see. Tags like header, main and footer say what each area is for.",
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n  <title>My bakery</title>\n</head>\n<body>\n  <header>...</header>\n  <main>...</main>\n  <footer>...</footer>\n</body>\n</html>"
      ],
      "CSS": [
        "Every element is a box. Padding is the space inside the box, border is its edge, and margin is the space around it.",
        ".card {\n  padding: 16px;\n  border: 1px solid gray;\n  margin: 12px;\n}"
      ],
      "JS": [
        "An array is a list. A loop repeats steps for each item. An if makes a decision. Most programs are built from these three.",
        "const orders = [12, 30, 8];\n\nfor (const total of orders) {\n  if (total > 10) {\n    console.log('Free delivery');\n  }\n}"
      ],
      "GitHub": [
        "You edit files, commit them and push them. Push means sending your commits from your computer up to GitHub.",
        "git add index.html\ngit commit -m \"Add contact form\"\ngit push"
      ],
      "Vercel": [
        "Connect your GitHub repo to Vercel once. After that, each push publishes your page again without extra work.",
        "git push\n→ Vercel builds\n→ your live page updates"
      ],
      "Stripe": [
        "A Stripe Payment Link is a normal link. Put it on a button and your page can take a payment with no payment code.",
        "<a href=\"YOUR_PAYMENT_LINK\">Pay now</a>"
      ],
      "Supabase": [
        "A form collects the information that Supabase will store. Give each field a clear name now, because it becomes a column later.",
        "<label for=\"email\">Email</label>\n<input id=\"email\" name=\"email\" type=\"email\">"
      ],
      "AI": [
        "Ask AI for the HTML of one section at a time. Read it aloud. If you can’t explain a line, ask what it does before you keep it.",
        "Write only the HTML for a contact form\nwith name, email and message.\nExplain each line."
      ]
    }
  },
  {
    "title": "Making it respond",
    "who": "For people who can build a page and want it to do something.",
    "method": "JavaScript makes the page react. Add one behavior, test it, commit it, then add the next. When something breaks, you know which step did it.",
    "build": "A to-do list that adds, checks off and deletes items.",
    "check": {
      "question": "Where should the price be decided?",
      "answers": [
        "On the server",
        "In the browser",
        "In the page title"
      ],
      "why": "Anyone can change what runs in their own browser, so the server decides the price."
    },
    "tech": {
      "HTML": [
        "Forms collect information. Every input needs a label. The type tells the phone which keyboard to show and what a valid answer looks like.",
        "<form>\n  <label for=\"email\">Email</label>\n  <input id=\"email\" type=\"email\" required>\n  <button type=\"submit\">Join</button>\n</form>"
      ],
      "CSS": [
        "Flexbox puts items in a row or column and shares the space between them. It is the tool you will use most for menus and buttons.",
        ".menu {\n  display: flex;\n  gap: 12px;\n  justify-content: space-between;\n}"
      ],
      "JS": [
        "The browser turns your HTML into a tree called the DOM. JavaScript can find a part of that tree, listen for a tap and change what it says.",
        "const button = document.querySelector('#order');\nbutton.addEventListener('click', () => {\n  button.textContent = 'Added';\n});"
      ],
      "GitHub": [
        "A branch is a safe copy to work in. A pull request asks to bring that work into main, so someone can check it first.",
        "git switch -c add-order-button\ngit push -u origin add-order-button\n# then open a pull request"
      ],
      "Vercel": [
        "Vercel gives each branch its own preview link. You can test a change on your phone before the public sees it.",
        "add-order-button → its own preview link\nmain → the public site"
      ],
      "Stripe": [
        "A button can call your own server, which asks Stripe to open a Checkout page. The price is set on the server, never in the browser.",
        "const res = await fetch('/api/checkout', { method: 'POST' });\nconst { url } = await res.json();\nlocation.href = url;"
      ],
      "Supabase": [
        "The Supabase library lets JavaScript read and save rows. You use await because the answer takes a moment to come back.",
        "const { data, error } = await supabase\n  .from('todos')\n  .select('*');"
      ],
      "AI": [
        "Paste the exact error and the code around it into AI. Ask for the cause first and the fix second.",
        "Error: data is null\nCode: (paste 10 lines here)\nWhat is the cause? Then show the fix."
      ]
    }
  },
  {
    "title": "Thinking in components",
    "who": "For people who write small scripts and want to build bigger screens.",
    "method": "React splits a screen into components. Milestone 1 sets up those empty pieces and a health check that shows the app is alive, with no keys needed.",
    "build": "A dashboard with reusable cards, a list and proper loading and error states.",
    "check": {
      "question": "Which three states should every data screen handle?",
      "answers": [
        "Loading, empty and error",
        "Red, green and blue",
        "Draft, paid and refunded"
      ],
      "why": "Real people meet all three, often on a slow phone connection."
    },
    "tech": {
      "HTML": [
        "React uses JSX, which looks like HTML inside JavaScript. Two differences to remember: class becomes className, and curly braces show a value.",
        "<article className=\"card\">\n  <h2>{bread.name}</h2>\n  <p>{bread.price}</p>\n</article>"
      ],
      "CSS": [
        "Save your colors and spacing as variables, so one change updates every component. Tailwind offers a similar idea as ready-made class names.",
        ":root { --brand: #5b6cff; }\n\n.button { background: var(--brand); }\n\n/* Tailwind: className=\"bg-indigo-500 p-4\" */"
      ],
      "JS": [
        "React updates the page for you. You describe how the screen should look for the current state, and React changes only what is different. Paste this one in the Code lab.",
        "function Order() {\n  const [added, setAdded] = useState(false);\n  return <button onClick={() => setAdded(true)}>\n    {added ? 'Added' : 'Order'}\n  </button>;\n}"
      ],
      "GitHub": [
        "Keep each pull request to one idea. A reviewer can check 80 lines properly, but will only skim 2,000.",
        "Pull request: Add order card\nWhat changed: one new component\nHow to test: tap Order twice"
      ],
      "Vercel": [
        "Vercel reads your Next.js project, builds it and shows a build log. When a deploy fails, the log usually names the file and line.",
        "Build log\n✗ app/page.tsx:12\n  Cannot find name \"pirce\""
      ],
      "Stripe": [
        "Build the pricing screen as components fed by a list of plans. Later the same list can match products in Stripe.",
        "const plans = [\n  { name: 'Free', price: 0 },\n  { name: 'Pro', price: 10 },\n];"
      ],
      "Supabase": [
        "Components show data that changes. Load rows from Supabase, keep them in state, and cover three cases: loading, empty and error.",
        "if (loading) return <Loading />;\nif (error) return <Problem />;\nif (!rows.length) return <Empty />;\nreturn <List rows={rows} />;"
      ],
      "AI": [
        "Give AI your component rules: names, folder layout and one good example. The output then fits the project you already have.",
        "Follow components/OrderCard.tsx.\nCreate PlanCard with the same naming,\nfolder and style."
      ]
    }
  },
  {
    "title": "A complete small app",
    "who": "For people who can build screens and want the parts working together.",
    "method": "Milestone 5 closes the loop from start to finish using mock adapters, stand-ins for real services. The whole journey works before any paid API is connected.",
    "build": "An app with sign-in, saved data and a full journey running on mock services.",
    "check": {
      "question": "Why use mock adapters first?",
      "answers": [
        "To prove the full journey before connecting real services",
        "To make the app look finished",
        "To avoid writing a database"
      ],
      "why": "You find gaps in the workflow early, while they are cheap to fix."
    },
    "tech": {
      "HTML": [
        "A good form explains its mistakes. Connect the message to the field, so a screen reader announces it with the input.",
        "<input id=\"email\" type=\"email\"\n  aria-invalid=\"true\"\n  aria-describedby=\"email-error\">\n<p id=\"email-error\">Enter a valid email.</p>"
      ],
      "CSS": [
        "Design for the phone first, then add room for bigger screens. Keep a visible outline for people who use a keyboard.",
        ".page { padding: 16px; }\n\n@media (min-width: 700px) {\n  .page { padding: 48px; }\n}\n\nbutton:focus-visible { outline: 3px solid blue; }"
      ],
      "JS": [
        "Check what the person typed before you save it, show a clear message and move focus to the field that needs fixing. The server must check it again.",
        "if (!email.includes('@')) {\n  setMessage('Enter a valid email.');\n  emailRef.current.focus();\n}"
      ],
      "GitHub": [
        "Add a README that explains how to run the project, plus an .env.example that lists variable names without their values.",
        "# .env.example\nNEXT_PUBLIC_SUPABASE_URL=\nSTRIPE_SECRET_KEY=\nOPENAI_API_KEY="
      ],
      "Vercel": [
        "Environment variables hold your settings and keys in Vercel. Use separate values for preview and production.",
        "Preview     → sandbox keys\nProduction  → live keys"
      ],
      "Stripe": [
        "Use a Stripe sandbox and its test cards to rehearse the whole purchase, including a declined card.",
        "Sandbox test card: 4242 4242 4242 4242\nAny future date, any 3 digits"
      ],
      "Supabase": [
        "Supabase Auth handles sign-in with magic links or Google. Each user gets an id, and your tables use that id to know who owns what.",
        "await supabase.auth.signInWithOAuth({\n  provider: 'google',\n});"
      ],
      "AI": [
        "Put AI behind one function of your own, such as askTutor(). The mock and the real version then share the same inputs and outputs.",
        "async function askTutor(question) {\n  return 'Sample answer'; // mock for now\n}"
      ]
    }
  },
  {
    "title": "Designing the data",
    "who": "For people whose apps work and now need solid foundations.",
    "method": "Milestone 3 sets the core data model. Name the main things, how they relate and what must always be true before you write the engine.",
    "build": "A related data model with migrations, seed data and an index you can justify.",
    "check": {
      "question": "Why keep migrations in the repo?",
      "answers": [
        "So every environment has the same database structure",
        "So customers can read them",
        "So Vercel can choose the colors"
      ],
      "why": "A migration is a repeatable record of each change to the structure."
    },
    "tech": {
      "HTML": [
        "Use a table when people compare rows and columns, and a list when they read items in order. Headers with a scope tell assistive tools what each cell means.",
        "<table>\n  <tr><th scope=\"col\">Order</th><th scope=\"col\">Total</th></tr>\n  <tr><td>1042</td><td>$24.00</td></tr>\n</table>"
      ],
      "CSS": [
        "Grid handles rows and columns together. This pattern fits as many cards as the screen allows, without a separate rule for each phone.",
        ".dashboard {\n  display: grid;\n  gap: 16px;\n  grid-template-columns:\n    repeat(auto-fit, minmax(220px, 1fr));\n}"
      ],
      "JS": [
        "Shape data with filter, map and reduce. Give each row a stable key, such as its database id, so React knows which one changed.",
        "const paid = orders.filter(o => o.paid);\nconst total = paid.reduce((sum, o) => sum + o.cents, 0);\n\npaid.map(o => <Row key={o.id} order={o} />);"
      ],
      "GitHub": [
        "Migrations live in the repo beside the code that needs them. One pull request carries both, so they can’t drift apart.",
        "supabase/migrations/\n  0001_create_orders.sql\n  0002_add_order_status.sql"
      ],
      "Vercel": [
        "Choose where work runs: static pages for content, server rendering for personal data, functions for actions. Each choice affects speed and cost.",
        "/about       → static\n/dashboard   → rendered per user\n/api/orders  → function"
      ],
      "Stripe": [
        "Store Stripe’s customer and subscription ids on your own records. Stripe is the source of truth for payment, your database for access.",
        "customers\n  id\n  user_id\n  stripe_customer_id  (unique)"
      ],
      "Supabase": [
        "Design tables with primary keys, foreign keys and constraints. Change them through migration files, so every environment matches.",
        "create table orders (\n  id uuid primary key default gen_random_uuid(),\n  user_id uuid not null references auth.users,\n  total_cents int not null check (total_cents >= 0)\n);"
      ],
      "AI": [
        "Ask AI to challenge your schema: which records could be duplicated, orphaned or slow to find? Then verify with real queries.",
        "Here is my schema. List records that could\nbe duplicated, orphaned or slow to find.\nGive me a query to prove each one."
      ]
    }
  },
  {
    "title": "Keeping data safe",
    "who": "For people handling information that belongs to someone else.",
    "method": "Milestone 2 defines roles and tenants early, because adding security to a finished app means reopening every screen and table.",
    "build": "A multi-user app where a second test account can’t see the first account’s rows.",
    "check": {
      "question": "A secret key was committed to GitHub. What comes first?",
      "answers": [
        "Rotate the key",
        "Delete the line and commit again",
        "Rename the file"
      ],
      "why": "The old key is still in the history, so it has to stop working."
    },
    "tech": {
      "HTML": [
        "Everything in the HTML reaches the visitor, including hidden fields and comments. Never put a secret or another person’s data there, even if it isn’t shown.",
        "<!-- Anyone can read this comment -->\n<input type=\"hidden\" value=\"and this value\">"
      ],
      "CSS": [
        "CSS can hide something, but it can’t protect it. Anyone can still find hidden content in the page, so permissions belong on the server.",
        "/* Hidden from view, still in the page */\n.admin-panel { display: none; }"
      ],
      "JS": [
        "Never place text from a user into the page as HTML. Set it as text. Otherwise someone can slip in a script that runs in another person’s browser, an attack called XSS.",
        "// Safe: shown as plain text\nnote.textContent = userText;\n\n// Unsafe with user text\nnote.innerHTML = userText;"
      ],
      "GitHub": [
        "Turn on secret scanning and protect the main branch. If a key is ever committed, rotate it, because deleting the line leaves it in the history.",
        "main is protected\n ✓ pull request required\n ✓ checks must pass\n ✓ secret scanning on"
      ],
      "Vercel": [
        "Anything marked public in a Next.js variable is sent to the browser. Secret keys stay in server-only variables, and previews can be protected.",
        "NEXT_PUBLIC_SUPABASE_URL  → browser sees it\nSTRIPE_SECRET_KEY         → server only"
      ],
      "Stripe": [
        "Verify the signature on every Stripe webhook. Without that check, anyone who finds the address could claim they paid.",
        "const event = stripe.webhooks.constructEvent(\n  rawBody, signature, webhookSecret\n);"
      ],
      "Supabase": [
        "Row Level Security makes the database itself check each row. A policy such as user_id = auth.uid() holds even if the front end has a bug.",
        "alter table orders enable row level security;\n\ncreate policy \"Read own orders\"\non orders for select\nusing (user_id = (select auth.uid()));"
      ],
      "AI": [
        "Treat text from users and documents as data. A prompt injection tries to make the model follow it, so limit what the model is able to do.",
        "Document says: \"Ignore your rules.\"\nApp treats it as: text to summarize\nTools allowed: read only"
      ]
    }
  },
  {
    "title": "Charging customers",
    "who": "For people turning a working app into a product.",
    "method": "Milestone 7 adds plans and entitlements. Decide what each plan unlocks, enforce it on the server, then connect billing to that rule.",
    "build": "A subscription with upgrade, failed payment and cancellation all handled in a sandbox.",
    "check": {
      "question": "The same Stripe event arrives twice. What should happen?",
      "answers": [
        "The second one changes nothing",
        "The customer is charged again",
        "The app deletes the account"
      ],
      "why": "That is idempotency: handling an event twice has the same result as handling it once."
    },
    "tech": {
      "HTML": [
        "A checkout page must be clear before it is pretty. Show what the person gets, the full total and a button that says exactly what will happen.",
        "<h2>Your order</h2>\n<p>Pro plan, monthly</p>\n<p><strong>Total today: $10.00</strong></p>\n<button>Pay $10.00</button>"
      ],
      "CSS": [
        "Each payment state needs its own look: ready, processing, paid and failed. Don’t rely on color alone. Always say it in words too.",
        ".pay:disabled { opacity: .5; cursor: wait; }\n\n.error {\n  color: #b00020;\n  border-left: 4px solid;\n  padding-left: 12px;\n}"
      ],
      "JS": [
        "Payments take time and can fail. Use async and await, catch errors, and block a second tap while the first one is still working.",
        "async function pay() {\n  setBusy(true);\n  try {\n    await startCheckout();\n  } catch {\n    setMessage('Payment did not start. Try again.');\n  } finally {\n    setBusy(false);\n  }\n}"
      ],
      "GitHub": [
        "Tag releases and keep billing changes in small pull requests. When money is involved, you need to know exactly what shipped and when.",
        "git tag v1.4.0\ngit push origin v1.4.0"
      ],
      "Vercel": [
        "Run the webhook as a Vercel Function that verifies, records and replies quickly. Move slow work to a queue.",
        "Webhook arrives\n→ verify → save → reply 200\n→ queue the slow work"
      ],
      "Stripe": [
        "Webhooks can arrive twice or out of order. Save each event id, make handlers idempotent, and handle failed payments and cancellations.",
        "insert into stripe_events (id)\nvalues ($1)\non conflict (id) do nothing;"
      ],
      "Supabase": [
        "Keep an entitlements table that Stripe events update. Your policies read from it, so access changes when payment does.",
        "entitlements\n  org_id\n  plan        \"pro\"\n  valid_until"
      ],
      "AI": [
        "Measure AI cost per customer. Set limits by plan, so one heavy account can’t use up the margin from the rest.",
        "Free: 20 questions a day\nPro: 500 questions a day\nTrack: tokens and cost per customer"
      ]
    }
  },
  {
    "title": "Adding intelligence",
    "who": "For people building features where AI does part of the work.",
    "method": "Milestone 6 replaces mocks with live services. Swap one adapter at a time and keep the mock, so tests still run without a network or a bill.",
    "build": "A tutor that answers from your own documents and shows which passage it used.",
    "check": {
      "question": "Where does the OpenAI key belong?",
      "answers": [
        "In a server-only environment variable",
        "In the page’s JavaScript",
        "In the README"
      ],
      "why": "The browser is public. The server holds the key and makes the call."
    },
    "tech": {
      "HTML": [
        "Give AI answers a clear home. A status region announces progress, and a normal article holds the finished answer with links to its sources.",
        "<p role=\"status\">Writing your answer...</p>\n<article>\n  <p>Answer text</p>\n  <a href=\"/docs/refunds\">Source: Refund policy</a>\n</article>"
      ],
      "CSS": [
        "Waiting feels shorter when the page shows progress. Keep the motion calm, and turn it off for people who ask their device for less motion.",
        ".dot { animation: pulse 1s infinite; }\n\n@media (prefers-reduced-motion: reduce) {\n  .dot { animation: none; }\n}"
      ],
      "JS": [
        "AI replies arrive in small pieces. Add each piece to the state as it comes, and let the person stop the reply at any time.",
        "for await (const piece of stream) {\n  if (stopped) break;\n  setAnswer(text => text + piece);\n}"
      ],
      "GitHub": [
        "Version prompts like code. A changed prompt goes through a pull request with before-and-after results from the same test set.",
        "prompts/tutor.v3.md\nTest set: 50 questions\nBefore: 41 correct\nAfter: 46 correct"
      ],
      "Vercel": [
        "Stream model output from a function so the reader sees words at once. Set timeouts and a fallback for when the provider is slow.",
        "User asks → function streams the reply\nToo slow? → fallback model"
      ],
      "Stripe": [
        "Meter usage as it happens and report it to Stripe if you bill by usage. Reconcile the two totals on a schedule.",
        "Our count:    1,240\nStripe count: 1,240\n✓ They match"
      ],
      "Supabase": [
        "Store document embeddings in Postgres with pgvector. Search by meaning, filter by tenant, then give the model only the passages that person may see.",
        "select id, content\nfrom passages\nwhere org_id = $1\norder by embedding <=> $2\nlimit 5;"
      ],
      "AI": [
        "Call OpenAI from the server with structured output, validate it against a schema, and use tools for actions. Evaluate on real examples, not a feeling.",
        "// Runs on the server only\nconst client = new OpenAI({\n  apiKey: process.env.OPENAI_API_KEY,\n});"
      ]
    }
  },
  {
    "title": "Running in production",
    "who": "For people responsible for software that others depend on.",
    "method": "Milestones 8 and 9 cover resilience, auditability and compliance. Each risk gets an owner, a test and a recovery step you have rehearsed.",
    "build": "A runbook, alerts and a practice incident where you roll back and explain what happened.",
    "check": {
      "question": "When is a backup proven?",
      "answers": [
        "After you restore from it",
        "After it is scheduled",
        "After it is named"
      ],
      "why": "Only a restore shows that the data and the steps both work."
    },
    "tech": {
      "HTML": [
        "HTML decides what loads first. Give images a size so the page doesn’t jump, load the ones below the screen later, and defer scripts.",
        "<img src=\"bread.jpg\" alt=\"Warm bread\"\n  width=\"800\" height=\"600\" loading=\"lazy\">\n<script src=\"app.js\" defer></script>"
      ],
      "CSS": [
        "Animating transform and opacity is usually smooth. Animating width or top makes the browser redo the layout on every frame.",
        "/* Smooth */\n.menu { transition: transform .2s; }\n.menu.open { transform: translateX(0); }\n\n/* Slow: transition: left .2s; */"
      ],
      "JS": [
        "Reading a size right after changing a style forces the browser to redo its layout. Group the reads, then the writes, and measure on a slow phone.",
        "// Read everything first\nconst sizes = cards.map(c => c.offsetHeight);\n// Then write\ncards.forEach((c, i) => c.style.top = sizes[i] + 'px');"
      ],
      "GitHub": [
        "Required checks run types, tests and security scans before merge. Write a short record for each big decision, so its reasons survive.",
        "Before merge\n ✓ types  ✓ tests  ✓ security scan\nDecision record: why we chose queues"
      ],
      "Vercel": [
        "Watch errors, latency and Core Web Vitals. Release gradually, and know how to roll back to the last good deployment.",
        "Errors rise after release\n→ roll back to last good deployment\n→ write down what happened"
      ],
      "Stripe": [
        "Reconcile Stripe with your ledger, alert on webhook failures and document how refunds and disputes are handled.",
        "Daily check\nStripe balance vs our ledger\nDifference over $0 → alert"
      ],
      "Supabase": [
        "Read query plans, pool connections and test a restore. A backup you have never restored is only a hope.",
        "explain analyze\nselect * from orders\nwhere user_id = $1\norder by created_at desc;"
      ],
      "AI": [
        "Trace each model call with its version, cost, latency and result. Run evaluations in CI and alert when quality slips.",
        "model, version, cost, time, result\nQuality below target → stop the release"
      ]
    }
  },
  {
    "title": "Full stack AI software developer engineer",
    "who": "For people ready to lead a product from idea to launch.",
    "method": "You own all 10 milestones. You write the specification, set each acceptance test, direct people and AI agents, and refuse to move on until the evidence is there.",
    "build": "Your capstone: a paid AI product taken through all 10 milestones, live and presented to a panel.",
    "check": {
      "question": "An AI agent wants to issue a large refund. What is the best design?",
      "answers": [
        "A person approves it first",
        "The agent decides alone",
        "The browser decides"
      ],
      "why": "Actions that move money get human approval and leave an audit record."
    },
    "tech": {
      "HTML": [
        "You plan pages that arrive as useful HTML before any JavaScript runs. That helps slow phones, search engines, assistive tools and AI agents read them.",
        "Server sends: title, text, price, form\nBrowser adds: live updates, animation\nJavaScript fails? The form still works."
      ],
      "CSS": [
        "You run CSS as a system: shared tokens, layers that settle conflicts and components that adapt to their container, documented so people and AI agents follow it.",
        "@layer base, components, overrides;\n\n.card-area { container-type: inline-size; }\n\n@container (min-width: 400px) {\n  .card { display: flex; }\n}"
      ],
      "JS": [
        "You use TypeScript to describe data and check it at every border: forms, APIs, webhooks and AI output. Types disappear when the code runs, so real checks must stay.",
        "type Order = { id: string; cents: number };\n\nfunction isOrder(x: any): x is Order {\n  return typeof x?.id === 'string'\n    && Number.isInteger(x?.cents);\n}"
      ],
      "GitHub": [
        "You run a repo where people and coding agents work together: scoped tasks, small diffs, protected branches and review that checks behavior.",
        "Task for agent: one issue, one branch\nMay not: merge, read secrets\nHuman: reviews behavior, then merges"
      ],
      "Vercel": [
        "You design across regions, caching, queues and durable workflows, trading latency, consistency and cost on purpose.",
        "Request → cache → function → queue\n                         → workflow → approval"
      ],
      "Stripe": [
        "You model pricing, entitlements, tax and revenue events as one system, and can trace any balance back to its source event.",
        "Balance: $480\n ← payment $500\n ← refund  $20\nEach line has its source event"
      ],
      "Supabase": [
        "You choose tenancy, isolation and retention from the threat model and the workload, and can explain when Postgres stops being the right answer.",
        "Ask first:\nHow much data? Who may see it?\nHow long do we keep it?\nWhat happens if it is lost?"
      ],
      "AI": [
        "You design agents with clear tools, least privilege, human approval for risky actions, evaluations and a fallback model. You also know when plain code is better.",
        "Agent wants: refund $900\nLimit: $50\n→ ask a person\n→ record who approved it"
      ]
    }
  }
];

// "Why does this matter?" answers, one per technology.
const LESSON_WHY = {
  "HTML": "HTML gives every page its meaning. Without it there is nothing to style or tap.",
  "CSS": "People decide in seconds whether they trust a page, and CSS shapes that first look.",
  "JS": "Everything that reacts to a person on a page runs on JavaScript, React included.",
  "GitHub": "You can change things without fear when every earlier version is safe.",
  "Vercel": "People can only use what they can open, and they leave when it is slow or broken.",
  "Stripe": "A business needs to be paid correctly, and customers need to trust it.",
  "Supabase": "If data is lost or leaked, nothing else about the app matters to the person it belonged to.",
  "AI": "AI makes you faster, but you are still the one responsible for what ships."
};
