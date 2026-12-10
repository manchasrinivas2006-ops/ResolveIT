# ResolveIT

ResolveIT is a MERN service desk for small IT teams. Employees report issues in one place, agents receive work based on their current queue, and requesters can see who owns an issue and when its resolution is due.

![Employee service desk with five sample tickets and SLA metrics](docs/queue.png)

## Run the local demo

Install Node.js 24.11 or newer and Git. From a terminal:

```sh
git clone https://github.com/manchasrinivas2006-ops/ResolveIT.git
cd ResolveIT
npm ci
npm run dev
```

Open **https://resolveit-tzjj.onrender.com/**. For this demo, leave `MONGO_URI` unset. The first run needs internet access to download a MongoDB Community Server binary for your platform. The dev launcher starts that database on loopback, keeps its files under `.local/db`, and seeds example tickets and accounts. Restarting the app preserves tickets. Without a configured JWT secret you sign in again after a restart.

| Demo role     | Email                   | Password       |
| ------------- | ----------------------- | -------------- |
| Employee      | employee@resolveit.test | 987654321      |
| Agent · Sam   | agent@resolveit.test    | 987654321      |
| Agent · Ari   | agent2@resolveit.test   | 987654321      |
| Administrator | admin@resolveit.test    | 987654321      |

### Try the main workflow

1. Sign in as the employee and create a ticket with high impact and high urgency. Open its details to see the assigned agent and two-hour deadline.
2. Sign in as that agent. Start work, comment, and resolve the ticket. The history records each status change.
3. Sign back in as the employee to confirm closure. The resolution timestamp determines SLA compliance.
4. Sign in as the administrator to inspect all tickets and reassign work. The agent selector shows each agent’s active workload.

![Closed ticket showing its resolution deadline, comments and activity](docs/ticket.png)

## How the application works

The React client calls same-origin Express routes under `/api/v1`. Express validates inputs and checks the signed session cookie before querying MongoDB through Mongoose. Registration creates an employee account. Passwords are hashed with bcrypt. Each ticket stores its requester and assignee as user references and embeds comments and status changes.

| Area               | Responsibility                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `client/`          | Sign-in and registration, searchable queue, status filters, ticket creation, conversations, and role-specific actions |
| `server/app.js`    | Authentication, ticket-level authorization, workload selection, REST responses and error handling                     |
| `server/policy.js` | Priority matrix, resolution targets, lifecycle and SLA evaluation                                                     |
| `server/models.js` | User and ticket schemas, indexes and optimistic concurrency for updates                                               |
| `scripts/`         | Local development server and repeatable demo seed                                                                     |
| `tests/`           | Policy, MongoDB integration and Chromium workflow checks                                                              |

### Business rules

| Impact ↓ / Urgency → | Low    | Medium   | High     |
| -------------------- | ------ | -------- | -------- |
| High                 | High   | Critical | Critical |
| Medium               | Normal | High     | High     |
| Low                  | Low    | Normal   | High     |

- **Deadline.** Critical tickets have 2 hours, High 8, Normal 24 and Low 48. The server sets the deadline at creation. A resolution exactly at the deadline meets the SLA. One millisecond later breaches it.
- **Assignment.** Choose the active agent with the fewest open or in-progress tickets, including agents with an empty queue. Ties use account creation time, then user ID. If no agent exists, the ticket remains available for an administrator to assign.
- **Ownership.** Employees see their own tickets, agents see their assigned tickets, and administrators see the whole queue. The server applies the same scope to details, comments and updates.
- **Lifecycle.** Open → In progress → Resolved → Closed. The assigned agent starts and resolves work. The requester closes the ticket. Administrators can perform each transition. Concurrent edits to the same ticket return HTTP 409 when its version has changed.
- **Dashboard.** Metrics use the viewer’s authorized queue. Compliance is the share of resolved or closed tickets resolved by their deadline. An empty denominator displays a dash.

### API

| Method and route                                                               | Purpose                                               |
| ------------------------------------------------------------------------------ | ----------------------------------------------------- |
| POST `/auth/register`, POST `/auth/login`, POST `/auth/logout`, GET `/auth/me` | Session management                                    |
| GET or POST `/tickets`                                                         | List accessible tickets or create an employee ticket  |
| GET `/tickets/:id`                                                             | Read ticket detail and current SLA                    |
| POST `/tickets/:id/comments`                                                   | Append a comment                                      |
| PATCH `/tickets/:id/status`                                                    | Perform the next authorized transition                |
| GET `/agents`, PATCH `/tickets/:id/assign`                                     | Inspect workloads and assign tickets as administrator |

## Use your own MongoDB

Copy `.env.example` to `.env`. Set `MONGO_URI` to a local or Atlas connection string and `JWT_SECRET` to a random secret of at least 32 characters. A configured database starts without demo users. For a dedicated demonstration database, set `DEMO_PASSWORD` to a password of at least 12 characters and run `npm run seed` to create the four demo identities using that password. Existing accounts retain their passwords.

For a hosted demo, set the secret environment variable `DEMO_ACCOUNT_PASSWORDS` to a JSON object with keys `employee`, `agent`, `agent2`, and `admin`. Use passwords of at least 8 characters and at most 72 bytes. On startup, ResolveIT creates missing demo accounts and seeds example tickets. To apply configured passwords to existing demo accounts, set `SYNC_DEMO_PASSWORDS=true` for the deployment.

Run `npm run build` followed by `npm start`. Express serves the built React app and API on port 3000 by default. For an HTTPS deployment set `NODE_ENV=production` to enable secure session cookies. Keep credentials and local database files outside Git.

## Testing

### Backend phase verification

On December 9, 2026, `npm test` passed all 13 tests on Node.js 24.20.0 using an isolated local MongoDB server. The production build and Chromium ticket workflow also passed.

| Area | Implementation | Observed result |
| --- | --- | --- |
| MongoDB setup | [Connection and index initialization](server/start.js), [schemas](server/models.js) | The API wrote user and ticket documents to MongoDB. The integration tests read those documents back and checked their stored fields. |
| Authentication | [Express authentication routes](server/app.js) | Registration returned 201 and stored a bcrypt hash. Duplicate registration returned 409. Incorrect credentials returned 401. A valid login established an employee session. |
| Ticket creation | [Ticket route](server/app.js), [priority and SLA rules](server/policy.js) | Invalid submissions created zero documents. A valid high-impact, high-urgency request returned 201 and persisted an open Critical ticket owned by the requester with a two-hour deadline. |

Run [the API integration tests](tests/api.test.js) alone with `node --test tests/api.test.js`, or use the full verification commands below.

```sh
npm test
npx playwright install chromium
npm run test:browser
```

The Node.js test runner checks all nine priority combinations, four deadline durations and exact SLA boundaries. Supertest exercises the Express API with a fresh MongoDB instance, including unauthorized reads and writes, workload ties, unassigned tickets, reassignment, transitions and persisted history. The Playwright run builds the client, starts an isolated database, switches between employee and agent accounts, and verifies that a closed ticket survives a browser refresh.

## AI development experience

All five planned CodeZero reviews are complete.

### Review 1 — SLA deadline boundary

CodeZero traced the strict `>` comparison in `server/policy.js`. A ticket resolved exactly at its deadline meets the SLA. Resolving it one millisecond later breaches it. The independent run of `node --test tests/policy.test.js` passed all 10 tests, including the deadline boundary assertions.

### Review 2 — Agent assignment

CodeZero traced `agentsByWorkload()` in `server/app.js`. Active agents with no open or in-progress tickets receive a workload of zero. Equal workloads preserve creation order, with user ID breaking a timestamp tie. The API test verified that Sam received the first ticket and Ari received the next when her workload was lower.

### Review 3 — Comment ownership

CodeZero traced the employee ticket lookup in `server/app.js`. It checks both ticket ID and requester ID. When Bea tries to comment on Maya's ticket, the lookup returns no match and the API responds with HTTP 404 before the comment can be saved. The independent run of `node --test tests/api.test.js` passed all three tests, including the assignment and ownership assertions.

### Review 4 — Database and request validation

CodeZero traced three rules through the registration and ticket creation routes. MongoDB's unique email index rejects duplicate stored addresses, and Express maps the duplicate-key error to HTTP 409. The Mongoose ticket schema requires a title and limits it to 140 characters. Express rejects whitespace-only titles before creating a ticket.

The earlier independent API run passed all three tests. The registration test confirmed that registering the same email with different capitalization returned 409. The ticket test confirmed that four invalid requests returned 400 and left the ticket count unchanged. These assertions cover the HTTP behavior. Direct Mongoose validation failures and registration password-length boundaries remain untested by this suite.

### Review 5 — Ticket submission from the form to the detail screen

CodeZero traced the form submission from `NewTicket` in `client/Forms.jsx` through the POST to `/api/v1/tickets`. Express verifies the session, checks the employee role and validates the fields. The server computes the priority and deadline, selects an agent by workload, and saves the ticket with Mongoose. React uses the HTTP 201 response to show the saved ticket's detail screen, then refreshes the queue.

The Chromium workflow previously passed. In `tests/browser.js`, the employee submits a ticket and sees its title, the assigned agent comments and resolves it, and the employee closes it. After reloading and reopening the ticket, the test checks the Closed badge. The exact Critical priority and two-hour deadline for high impact and high urgency are independently asserted in `tests/api.test.js`.

## Known limitations

SLA targets run around the clock. Dashboard values refresh when a user opens or refreshes the queue. Background alerts, reopening, and business-hour calendars are outside this version. Assignment uses a workload snapshot, so simultaneous new requests can select the same agent. Queue filtering and metrics operate on the full authorized list in the browser, which limits scalability for large teams.
