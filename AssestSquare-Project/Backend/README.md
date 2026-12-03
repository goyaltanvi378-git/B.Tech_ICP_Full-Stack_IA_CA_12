# Fractional Real Estate Investment Portal: Backend (PS12) | Team <Team Name>

> This is an academic project. No real money or securities are involved. All seed data is sample data.

## Team
| Name | Roll No. | GitHub | Primary responsibility |
|------|----------|--------|------------------------|
|      |          |        |                        |

## Live links
- Frontend: _add_  - Backend: _add_  - Demo video: _add_

## Tech stack
Node.js 18.17+, Express 4, MongoDB + Mongoose 8, JWT, bcryptjs, Zod, dotenv, cors, helmet,
express-rate-limit, multer (+ Cloudinary REST), nodemailer. Payments: mock gateway or Razorpay test mode.

## Local setup
```bash
cd server
npm install
cp .env.example .env          # Windows: copy .env.example .env   -> set JWT_SECRET and MONGO_URI
docker compose up -d          # skip if you use MongoDB Atlas (paste its URI in .env)
npm run seed                  # npm run seed:reset ERASES the database and reseeds
npm run dev                   # http://localhost:5000/api/v1/health
```
MongoDB **must be a replica set** (Atlas already is) because money operations use transactions.
After `docker compose up -d`, wait about 15 seconds for the replica set to start.

## Test credentials (after seeding)
| Role | Email | Password |
|------|-------|----------|
| Admin | admin@demo.com | Admin@123 |
| Broker (approved) | broker@demo.com | Broker@123 |
| Broker (pending) | broker2@demo.com | Broker@123 |
| Investor | investor@demo.com (also priya, karan, sneha, vikram, anita @demo.com) | Investor@123 |
| Investor (KYC pending) | kyc@demo.com | Investor@123 |

## Tests
| Command | Needs | Checks |
|---------|-------|--------|
| `npm test` | nothing | payout math, rounding, state machine |
| `npm run test:smoke` | seeded + running server, `PAYMENT_MODE=mock` | full lifecycle, RBAC, idempotency, payout |
| `npm run test:concurrency` | same | two buyers, last 10 units: one 201, one 409 |

## Architecture
`routes → middlewares (auth, role, ownership, validate) → controllers → services → models`

- `services/ledger.service.js` is the only place wallet money changes; each change writes an append-only ledger row.
- `services/investment.service.js`: one transaction with a conditional `$inc` on `unitsSold` (no over-funding).
- `services/payout.service.js`: pure `computePayout()` for preview; execution saves the same result once.
- `Holding` = current position per investor per property; `Investment` = purchase history.

## Frontend integration (React)
- Base URL: `http://localhost:5000/api/v1` (put it in the frontend as `VITE_API_URL`). Set backend `CLIENT_URL` to the frontend origin.
- Send `Authorization: Bearer <accessToken>`. The refresh token is an httpOnly cookie, so use `withCredentials: true`.
- Success: `{ success: true, data, message? }`. Error: `{ success: false, error: { code, message, details? } }`.
- Lists: `data = { items, page, limit, total, totalPages }`; query `?page&limit&sort=-createdAt&search`.
- **All money is integer paise** (₹1 = 100), both in requests and responses. Show `value / 100`.
- Send an `Idempotency-Key` header (`crypto.randomUUID()`, one per confirm dialog) with `POST /investments`.

```js
import axios from 'axios';
export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL, withCredentials: true });
api.interceptors.request.use((c) => {
  const token = localStorage.getItem('accessToken');
  if (token) c.headers.Authorization = `Bearer ${token}`;
  return c;
});
// register/login:  const { data } = await api.post('/auth/login', body); data.data -> { accessToken, user }
// on 401: call POST /auth/refresh ONCE (share one promise), store the new token, retry.
```
Refresh tokens are single use: two parallel refresh calls will log the user out.

### Wallet top-up
1. `POST /wallet/topup/order {amount}` → `{ orderId, mode, keyId }`
2. mock mode: `POST /wallet/topup/mock-pay {orderId}` → `{ orderId, paymentId, signature }`.
   razorpay mode: open Razorpay Checkout with `keyId` and `order_id`, and map `razorpay_order_id`,
   `razorpay_payment_id`, `razorpay_signature` to `orderId`, `paymentId`, `signature`.
3. `POST /wallet/topup/verify {orderId, paymentId, signature}`

### Files
`POST /uploads` (multipart field `files`; jpg/png/webp/pdf, 5 MB each) → `{ files: [{url, publicId, name}] }`.
Put these in `images` / `documents` of a property. KYC: `POST /kyc` as multipart field `documents`, or JSON `{docs}`.

### Which endpoint feeds which screen
| Screen | Endpoint(s) |
|--------|-------------|
| Landing | `/public/stats`, `/properties?status=LIVE&limit=3` |
| Marketplace / detail | `/properties`, `/properties/:id`, `/properties/:id/calculator` |
| Investor dashboard + charts | `/portfolio/summary` → `totals`, `allocation[{name,value,pct}]`, `history[{month,invested,payouts,cumulativeInvested}]`; `/transactions`; `/properties?status=LIVE` |
| Invest checkout | `/investments/preview`, `/investments` |
| Broker dashboard / analytics | `/broker/dashboard` → `fundingByProperty`; `/broker/properties/:id/analytics` → `fundingTimeline` |
| Admin dashboard | `/admin/stats` → `kpis`, `charts.fundsRaisedOverTime`, `charts.propertiesByStatus`, `queues` |

## API (prefix `/api/v1`)
Postman: `docs/postman_collection.json` (run a Login request first; it saves the token).
A=Admin, B=Broker, I=Investor, "own" = the broker's own property.

| Method & path | Access | Body / query |
|---|---|---|
| POST `/auth/register` | Public | name, email, phone, password, role (INVESTOR/BROKER) |
| POST `/auth/login` | Public | email, password |
| POST `/auth/refresh`, `/auth/logout` | Cookie | |
| GET, PATCH `/auth/me` | Auth | name, phone |
| POST `/auth/change-password` | Auth | currentPassword, newPassword |
| POST `/auth/forgot-password`, `/auth/reset-password/:token` | Public | email / password |
| GET `/properties` | Public | city, type, status, minPrice, maxPrice, minFunding, maxFunding, search, sort |
| GET `/properties/:id`, `/properties/:id/calculator` | Public | units or amount, years |
| POST `/properties` | A, approved B | title (+ any listing fields; admin may set brokerId) |
| PATCH, DELETE `/properties/:id` | A, own B | rules depend on status |
| POST `/properties/:id/submit` | A, own B | |
| POST `/properties/:id/approve`, `/reject` | A | reason (reject) |
| POST `/properties/:id/status` | A | status HOLDING or CANCELLED, reason |
| GET `/properties/:id/payout-preview` | A | salePrice |
| POST `/properties/:id/sell` · GET `/properties/:id/payout` | A | salePrice |
| POST `/properties/:id/rent` · GET same | A (GET: own B too) | amount, month `YYYY-MM` |
| GET `/properties/:id/investors` | A, own B (names masked) | |
| GET `/broker/dashboard`, `/broker/properties`, `/broker/properties/:id/analytics` | B | |
| POST `/investments`, `/investments/preview` | I | propertyId, units |
| GET `/investments/me` | I | |
| GET `/investments/property/:propertyId` | A, own B | |
| GET `/portfolio/summary`, `/portfolio/holdings`, `/portfolio/holdings/:propertyId` | I | |
| GET `/payouts/me` · GET `/payouts` | I · A | |
| GET `/wallet` | I, B (read) | |
| POST `/wallet/topup/order`, `/mock-pay`, `/verify` | I | see above |
| POST `/wallet/withdraw` · GET `/wallet/withdrawals` | I | amount, bankDetails (dummy) |
| GET `/transactions` | Auth (A sees all) | type, from, to, userId (A) |
| POST `/kyc` · GET `/kyc/me` | I | documents / docs |
| POST `/uploads` | Auth | files |
| POST, GET `/enquiries` | I create; A, B, I list | propertyId, message |
| GET `/enquiries/:id` · POST `/:id/reply` · PATCH `/:id/close` | Participants, A | message |
| GET `/notifications` · PATCH `/:id/read`, `/read-all` | Auth | |
| GET `/market/listings`, `/market/listings/mine` · POST `/market/listings` | I | propertyId, units, pricePerUnit |
| DELETE `/market/listings/:id` · POST `/market/listings/:id/buy` | I | |
| GET `/admin/stats`, `/admin/properties`, `/admin/users`, `/admin/users/:id` | A | role, search, isActive, status |
| PATCH `/admin/users/:id` | A | isActive, role, brokerApproved |
| GET `/admin/kyc` · PATCH `/admin/kyc/:userId` | A | action approve/reject, reason |
| GET `/admin/withdrawals` · PATCH `/admin/withdrawals/:id` | A | action, reason |
| GET, PATCH `/admin/settings` | A | platformFeePct, brokerCommissionPct, maxOwnershipPct |
| GET `/admin/audit-logs` | A | |
| GET `/public/stats`, `/health` | Public | |

## Features (backend)
- [x] AUTH-1..4, PROP-1..5 (data/APIs), INV-1..4, WAL-1..2, PORT-1
- [x] PAY-1, PAY-2 (rent), KYC-1, ADM-1..2, BRK-1, ENQ-1
- [x] NOTIF-1, SEC-1 (secondary market), AUD-1

## Design decisions (useful for the viva)
- Payout share is `floor(distributable × units / totalUnits)`; the remainder goes to the largest holder (oldest wins a tie).
- Platform fee is rounded down to a whole paisa and recorded as a ledger row with `userId: null`.
- `minUnits` is waived only when buying all remaining units, so a property cannot get stuck.
- Ownership cap = lower of the admin % and the property's `maxUnitsPerInvestor`. With a 49% cap, at least 3 investors are needed to fund a property.
- A requested withdrawal is held at once (`available` drops); the ledger row is written on approval.
- There is no "deduct money" endpoint: money leaves a wallet only through investing, trading or an approved withdrawal.
- `currentValue` in the portfolio is an **estimate** from expected appreciation since funding, not a real return.

## Known limitations
- Locally stored uploads (including dummy KYC files) are reachable by anyone who has the random URL. Use dummy files only.
- Dashboard and portfolio totals are summed in Node, which suits demo-sized data.
- Broker commission stays in the broker's wallet; PS12 gives brokers no withdrawal action.
- No automated tests against a real database beyond the two scripts above.
- Seeded transactions are all dated today, so history charts show one month until you add activity later.
- `package-lock.json` is not included; run `npm install` once and commit the lock file.
