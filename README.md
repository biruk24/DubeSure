# DubeSure

A working prototype for the DubeSure shop credit ledger: React + Vite frontend and Spring Boot REST API. It supports a persistent local H2 database for a no-Docker quick start, and MySQL for the intended deployment. The current slice covers shop dashboard totals, customers, credit and payment entries, credit-limit checks, and entry confirmation status. The shop owner manually marks waiting entries as confirmed or disputed in the app; customers are not contacted, and SMS repayment reminders are not connected yet.

## Run locally

Requirements: Java 17+, Maven 3.9+, Node.js 20+, and npm.

1. Start the API in a terminal (uses a persistent local H2 database; Docker is not required):
   ```powershell
   cd backend
   mvn spring-boot:run
   ```
2. Start the frontend in another terminal:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
3. Open http://localhost:5173.

New shop owners can register from the sign-in page with a shop name, owner name, email, phone, and a password of at least 10 characters. Passwords are BCrypt-hashed. Each owner sees only their own customers and ledger entries. Sessions use HTTP-only cookies with CSRF protection.

The demo shop and sample ledger entries are seeded into an empty database on first startup. Demo credentials: `demo@dubesure.app` / `DubeSureDemo2026!`. Set `APP_DEMO_DATA=false` to disable demo seeding and the demo account. The local database is stored under `backend/data`.

### Use MySQL

Start MySQL with `docker compose up -d mysql`, then launch the API with the MySQL profile:

```powershell
cd backend
$env:SPRING_PROFILES_ACTIVE = "mysql"
mvn spring-boot:run
```

MySQL connection settings can be overridden with `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD`.

## Deploy with Docker

### Production prerequisites

- A server running Docker Engine and Docker Compose v2
- Java and Node are not required on the server
- A domain name that resolves to the server public IP
- Ports 80 and 443 open in the server firewall
- Strong, unique database passwords
- A backup destination with sufficient disk capacity

The Compose stack includes:

- `frontend`: the React/Vite application served by Nginx on port 80
- `backend`: the Spring Boot API on port 8080 inside the Docker network
- `mysql`: MySQL 8.4 with data stored in the `dube_book_mysql` Docker volume

MySQL is not published to the host network. It is reachable only by the backend container.

### 1. Prepare the server

Clone or copy this project to the server, for example:

```bash
git clone <your-repository-url> DubeSure
cd DubeSure
```

Create a local `.env` file in the project root. Docker Compose automatically reads it.
Never commit `.env` to source control.

```dotenv
DB_USERNAME=dube
DB_PASSWORD=replace-with-a-long-random-password
MYSQL_ROOT_PASSWORD=replace-with-another-long-random-password
APP_DEMO_DATA=false
APP_PORT=80
COOKIE_SECURE=true
CORS_ALLOWED_ORIGINS=https://ledger.example.com
```

Generate passwords with a password manager or:

```bash
openssl rand -base64 32
```

Supported deployment variables:

| Variable | Required | Default | Purpose |
|---|---:|---|---|
| `DB_USERNAME` | Yes | `dube` | MySQL application user |
| `DB_PASSWORD` | Yes | `dube_dev_password` | MySQL application password |
| `MYSQL_ROOT_PASSWORD` | Yes | unset | MySQL root password |
| `APP_DEMO_DATA` | No | `false` | Set to `false` for production |
| `APP_PORT` | No | `80` | Public HTTP port |
| `COOKIE_SECURE` | Yes over HTTPS | `false` | Marks session and CSRF cookies Secure |
| `CORS_ALLOWED_ORIGINS` | Yes | `http://localhost` | Exact HTTPS frontend origin(s), comma-separated |

The domain must also be included in `CORS_ALLOWED_ORIGINS`, even though Nginx serves
the frontend and API from the same origin.

### 2. Start the stack

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f
```

Wait for MySQL to report healthy and the backend to finish starting. Stop log follow-up
with `Ctrl+C`.

To keep the application running after a server reboot:

```bash
docker compose up -d --build
```

The Compose services use `restart: unless-stopped`.

### 3. Add HTTPS

Do not expose the application over plain HTTP to real users.

The simplest deployment is to place Caddy or another TLS reverse proxy in front of this
stack. Point DNS to the server, set `COOKIE_SECURE=true`, and set
`CORS_ALLOWED_ORIGINS=https://your-domain.example`.

Example Caddy configuration:

```caddy
ledger.example.com {
    reverse_proxy 127.0.0.1:80
}
```

This requires Caddy to be running separately and requires the server to expose ports
80 and 443.

If a cloud load balancer terminates HTTPS, configure it to forward traffic to
`APP_PORT`, preserve the original host, and ensure Spring receives forwarded headers.
This project already enables Spring forwarded-header handling.

### 4. Verify the deployment

Replace the domain below with the real public domain:

```bash
curl -I https://ledger.example.com/
curl -I https://ledger.example.com/api/auth/csrf
docker compose ps
```

The frontend page should return HTTP 200. The CSRF endpoint should return JSON containing
a `token` and set an `XSRF-TOKEN` cookie.

Browser verification checklist:

1. Open the HTTPS domain.
2. Register a real or test shop account.
3. Confirm login and logout work.
4. Add a customer.
5. Add credit and payment entries.
6. Confirm or dispute a waiting entry.
7. Refresh the page and confirm data persisted.
8. Confirm the browser has no mixed-content or CORS errors.
9. Sign in from a second browser session and confirm the new account cannot see other shops' data.

### 5. Back up MySQL

Create an export directory on the host before the first backup:

```bash
mkdir -p backups
docker compose exec -T mysql sh -c \
  'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" dube_book' \
  > backups/dube_book-$(date +%F-%H%M%S).sql
```

Test restoration at least once on a separate MySQL instance or after moving to staging.
Do not rely on Docker volumes alone as the only backup.

To restore an export, stop the backend first:

```bash
docker compose stop backend
docker compose exec -T mysql sh -c \
  'mysql -u root -p"$MYSQL_ROOT_PASSWORD" dube_book' \
  < backups/your-backup.sql
docker compose start backend
```

### 6. Update the deployment

```bash
git pull --ff-only
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 backend frontend mysql
```

Database schema updates use Hibernate `ddl-auto: update`. Before a production update,
back up MySQL and test the release on staging.

To roll back application containers after a release:

```bash
git checkout <previous-known-good-tag-or-commit>
docker compose up -d --build
```

Do not restore an old application build over newer database schema changes unless the
database has also been restored to a compatible backup.

### 7. Operations and troubleshooting

View logs:

```bash
docker compose logs --tail=200 backend
docker compose logs --tail=200 frontend
docker compose logs --tail=200 mysql
```

Restart a failed service:

```bash
docker compose restart backend
```

Rebuild a specific service:

```bash
docker compose up -d --build frontend
docker compose up -d --build backend
```

Common checks:

- **`400` or CSRF failures:** confirm the browser is using HTTPS consistently and
  `CORS_ALLOWED_ORIGINS` exactly matches the public origin.
- **Login returns `401`:** inspect backend logs and verify `DB_PASSWORD` matches the
  MySQL application user.
- **Frontend cannot reach API:** run `docker compose ps` and inspect Nginx/backend logs.
- **MySQL cannot start:** do not delete `dube_book_mysql` until you have a tested backup.
- **Port 80 is occupied:** set `APP_PORT=8081` or stop the process/container using port 80.

## Deploy with Docker (Windows PowerShell)

Set strong database credentials before the first startup, then start the full stack:

```powershell
$env:DB_PASSWORD = "replace-with-a-long-random-password"
$env:MYSQL_ROOT_PASSWORD = "replace-with-another-long-random-password"
$env:APP_DEMO_DATA = "false"
docker compose up -d --build
```

The application is then available at `http://localhost` by default. Set `APP_PORT` to
change the public port. For HTTPS deployment, place a TLS reverse proxy in front of this
stack and set `COOKIE_SECURE=true` plus `CORS_ALLOWED_ORIGINS` to the exact public origin.

## Deploy frontend and backend separately

The recommended separate architecture is:

- **Vercel:** React/Vite frontend
- **Render:** Spring Boot backend
- **External managed MySQL:** database

Render's free web-service tier sleeps after inactivity. It is not suitable for an
always-available application. Use Render's paid Starter instance or another always-on
provider for the backend. Vercel can serve the free frontend tier without changing this
codebase.

### Backend on Render

1. Push this repository to GitHub.
2. In Render, choose **New + > Blueprint**.
3. Select the repository and use [render.yaml](./render.yaml).
4. Provision managed MySQL outside Render or use another managed MySQL provider.
5. Set these Render environment variables:

   - `DB_URL`: full JDBC URL, for example
     `jdbc:mysql://host:3306/dube_book?useSSL=true&allowPublicKeyRetrieval=true&serverTimezone=UTC`
   - `DB_USERNAME`
   - `DB_PASSWORD`
   - `CORS_ALLOWED_ORIGINS`: exact Vercel production origin, for example
     `https://dubesure.vercel.app`

The Blueprint already sets:

- `SPRING_PROFILES_ACTIVE=mysql`
- `APP_DEMO_DATA=false`
- `COOKIE_SECURE=true`
- `COOKIE_SAMESITE=none`

After Render deploys, copy the public backend URL, such as
`https://dubesure-api.onrender.com`.

### Frontend on Vercel

1. Import the GitHub repository into Vercel.
2. Set the project root directory to `frontend`.
3. Set the framework to Vite.
4. Set `VITE_API_BASE_URL` to the Render backend URL.
5. Do not include a trailing slash in `VITE_API_BASE_URL`.
6. Deploy.

The frontend environment variable example is
[frontend/.env.production.example](./frontend/.env.production.example).

After Vercel deploys, update the Render `CORS_ALLOWED_ORIGINS` value to the exact
Vercel origin and redeploy or restart the Render backend.

### Separate-deployment verification

Open the Vercel domain and test login:

1. The browser must load both the frontend and API over HTTPS.
2. `/api/auth/csrf` must set `XSRF-TOKEN` and `JSESSIONID` cookies.
3. Both cookies must be Secure and cross-site cookies must use `SameSite=None`.
4. Registration and login must succeed.
5. Refreshing the Vercel page must preserve the signed-in session.
6. Backend logs must show no CORS or CSRF errors.

If a custom Vercel domain is added later, update `CORS_ALLOWED_ORIGINS` and
`VITE_API_BASE_URL` remains the Render backend URL.

## API outline

- `GET /api/auth/csrf`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET /api/dashboard` — signed-in shop summary
- `GET /api/customers`, `POST /api/customers` — signed-in shop's customer book
- `DELETE /api/customers/{id}` — remove a customer from the active book while preserving their ledger history
- `GET /api/entries`, `GET /api/customers/{id}/entries` — signed-in shop's ledger
- `POST /api/entries` — add a credit or payment
- `PATCH /api/entries/{id}/confirmation` — confirm or dispute a waiting entry

## Prototype boundaries

Customer removal archives the customer from the active book. Existing ledger entries and balances are preserved, and new entries cannot be recorded for archived customers.

This is not production-ready yet. SMS repayment reminders, offline synchronization, PIN lock, encrypted backups, audit-safe reversal entries, password reset, and account verification are not implemented. Payments currently reduce the customer's total balance but are not allocated to individual credit entries; per-credit due-date reminders need an allocation rule for partial payments. Do not use real customer information until a production security and data-protection review is complete. For deployment over HTTPS, set `COOKIE_SECURE=true` and set `CORS_ALLOWED_ORIGINS` to the exact frontend origin.
