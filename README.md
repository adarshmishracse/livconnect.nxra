# LivConnect

Smart Library. Smart You. — a reading-centre management app by **NXRA**.

LivConnect has four panels, chosen automatically by who logs in:

| Panel | Who | Highlights |
|---|---|---|
| Founder | NXRA founders | All accounts, businesses and libraries, activate/deactivate, activity logs, support inbox |
| Owner | Library business owner | Dashboard, libraries, floors & seat maps, librarians, students, plans & pricing, revenue, expense approvals, reports (Excel/PDF), announcements |
| Librarian | Staff of one library | Booking approvals, seats, memberships, GPS attendance, offline payments with PDF receipts, expenses, complaints |
| Student | Library members | Explore libraries, book a seat & shift, membership & renewal, GPS check-in, receipts, to-do & notes, complaints |

Owner and Librarian dashboards include **Ask LivConnect**, a help assistant that answers from a built-in guide on the server — nothing is sent to any outside AI service.

## Try the Android app

1. Open the latest release under **Releases** (or the latest run of the **Build Android APK** workflow under **Actions**) and download `LivConnect.apk`.
2. On the phone, allow installing apps from your browser/files app, then open the APK.
3. Log in with a demo account:

| Role | Mobile | Password |
|---|---|---|
| Founder | 9000000001 | Founder@123 |
| Owner | 9876543210 | Admin@123 |
| Librarian | 9876543213 | Manager@123 |
| Student | 9876500001 | Student@123 |

The APK talks to the backend address set in the repository variable `EXPO_PUBLIC_API_URL` when it was built (see "Building the APK").

## Project layout

```
app/          Expo Router screens: (auth), (founder), (owner), (librarian), (student)
src/          Shared components, services (API calls), hooks, stores, constants
backend/      Node.js + Express + PostgreSQL API (routes, migrations, seed, help knowledge base)
.github/      GitHub Actions workflow that builds the Android APK
```

## Run locally

Requirements: Node 20+, Docker Desktop.

```bash
# 1. Database
docker compose up -d postgres

# 2. Backend (http://localhost:3001)
cd backend
cp .env.example .env
npm install
npm run migrate
npm run seed        # demo accounts and data
npm run dev

# 3. App (in a second terminal, project root)
npm install
npx expo start      # scan the QR with Expo Go (SDK 51) on the same Wi-Fi
```

On Windows, `npm run phone` starts Expo with your Wi-Fi address so a phone can connect.

## Building the APK

The workflow in `.github/workflows/build-apk.yml` builds a release APK on every push to `main` (or manually from the Actions tab) and publishes it as a GitHub release.

Before building, set the repository variable **Settings → Secrets and variables → Actions → Variables → `EXPO_PUBLIC_API_URL`** to the public HTTPS address of your backend, e.g. `https://your-backend.example.com/api`. Without it, the app cannot reach a server.

## Tech

React Native · Expo SDK 51 · Expo Router · TanStack Query · Zustand · Node.js · Express · PostgreSQL

---

Powered by **NXRA** · Support: https://nxra.in/contact
