# Hospital Management System (MERN)

A teaching/demo MERN project with Patient, Doctor and Receptionist roles, phone OTP login through MSG91, JWT authentication, protected React routes, and administrator approval for staff accounts.

## Requirements
- Node.js 18+
- MongoDB local instance or MongoDB Atlas
- npm

## 1. Backend setup
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Edit `.env` and set `MONGO_URI`, `JWT_SECRET`, `ADMIN_API_KEY`, `MSG91_AUTHKEY`, and `MSG91_WIDGET_ID`. Configure a Mobile Number OTP Widget in MSG91. The API runs at `http://localhost:5000`.

## 2. Frontend setup
In another terminal:
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open the Vite URL, usually `http://localhost:5173`.

## 3. Demo sequence
1. Register a Patient with a phone number. Ten-digit Indian mobile numbers use country code 91 automatically; other numbers must include their country code. Patient accounts are active immediately.
2. Register a Doctor or Receptionist. Their status is `pending`, and they cannot log in until approved.
3. Approve a staff account using the admin endpoint (see below).
4. Log in using the registered phone number. The backend asks MSG91 to send the OTP to that account's phone. Pending staff receive an approval message and no OTP is sent.
5. Enter the OTP in the login form; the backend verifies it with MSG91 and checks the provider request ID against the server-signed login challenge before creating a JWT.
6. Successful verification routes the user to their role dashboard. Use Logout to clear the browser token.
7. An approved Doctor updates their profile and consultation fee, then adds future appointment slots.
8. A Patient searches for active doctors, checks available slots, and requests an appointment. The requested slot is reserved until the appointment is rejected or cancelled.
9. A Doctor accepts or rejects requests and marks confirmed visits complete. A Receptionist can register patients, book on their behalf, confirm, reschedule or cancel appointments, and filter the daily schedule.

## 4. Admin approval (trusted administrative process)
The admin key is a server-side secret. Do not expose it in the React app or commit it to Git.
```bash
curl -X PATCH http://localhost:5000/api/admin/users/USER_ID/approve \
  -H "x-admin-key: YOUR_ADMIN_API_KEY"
```
List pending staff:
```bash
curl http://localhost:5000/api/admin/pending \
  -H "x-admin-key: YOUR_ADMIN_API_KEY"
```
For a real deployment, replace this bootstrap endpoint with an audited admin account, MFA, access policies and approval logs. Never give the admin key to ordinary users.

## API
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register patient/doctor/receptionist |
| POST | `/api/auth/login` | Validate phone and role, send OTP through MSG91, and create a signed challenge bound to the provider request ID |
| POST | `/api/auth/verify-otp` | Verify the six-digit OTP with MSG91, bind its token to the challenge, and return a JWT |
| GET | `/api/users/me` | Current authenticated profile |
| PATCH | `/api/users/me` | Update name/email; doctors may also update specialization, fee and bio |
| PATCH | `/api/users/me/availability` | Doctor: replace future appointment slots |
| GET | `/api/users/patients?q=...` | Receptionist: search active patients |
| POST | `/api/users/patients` | Receptionist: register an active patient for OTP sign-in |
| GET | `/api/doctors?q=...` | Patient/receptionist: search active doctors |
| GET | `/api/doctors/:doctorId` | Patient/receptionist: view doctor profile and fee |
| GET | `/api/doctors/:doctorId/availability?from=...&to=...` | Patient/receptionist: check open appointment slots |
| GET | `/api/appointments` | List appointments scoped to the signed-in role; receptionists may filter by date, status and search |
| POST | `/api/appointments` | Patient: request a slot; receptionist: book for a patient and confirm |
| PATCH | `/api/appointments/:appointmentId/status` | Patient: cancel own booking; doctor: accept/reject/complete/cancel assigned bookings; receptionist: confirm/cancel |
| PATCH | `/api/appointments/:appointmentId/reschedule` | Receptionist: move an active booking to an available slot |
| GET | `/api/admin/pending` | List pending doctor/receptionist accounts |
| PATCH | `/api/admin/users/:id/approve` | Approve staff account |
| GET | `/api/health` | Health check |

Availability and appointment times are sent as ISO-8601 timestamps. The database enforces a unique active slot per doctor, so simultaneous booking attempts cannot reserve the same slot twice. Patient and doctor appointment lists are restricted to their own records; receptionist endpoints require a receptionist session.

## Postman
Import `postman/Hospital-Management.postman_collection.json`. Set collection variables:
- `baseUrl` = `http://localhost:5000`
- `name`, `email`, `password`, and `phone`
- `adminKey` = value of `ADMIN_API_KEY`

The Login request asks MSG91 to send an OTP and saves the signed challenge and provider request ID. Enter the received six-digit code in the `otp` collection variable, then call Verify. The backend verifies the code with MSG91; the returned JWT is saved as `token`. Admin endpoints use `x-admin-key: {{adminKey}}`.

## Security notes
This is an educational starter, not a production-ready hospital system. For production:
- Store JWTs in secure, HttpOnly, SameSite cookies rather than localStorage; add CSRF protections as appropriate.
- Use HTTPS, rate limiting, helmet, strict CORS, audit logs and secret management.
- Keep both the MSG91 Authkey and widget ID in the backend `.env`; the server sends and verifies OTPs.
- Add OTP attempt limits, resend throttling, monitoring and account recovery.
- Add validated schemas, tests, backups, least-privilege database credentials and privacy/compliance review.
- Do not store patient clinical data until appropriate security and legal controls are in place.
