# Standalone Robotics — Digital Ecosystem (Release 1 Foundation)

Connected internal platform built alongside the preserved public corporate website (`index.html`, original untouched backup in `backups/index.original.html`).

## Architecture

- **`index.html`** — Public corporate website (now includes **Portal Login** link and real API-backed `#enquiry` submission with `mailto:` fallback if API is offline).
- **`backend/`** — NestJS + TypeScript + Prisma API (`http://localhost:4000/api`)
  - Dual storage engine matching your requirements:
    1. **Transactional relational DB** via Prisma (`backend/prisma/dev.db` locally; PostgreSQL-ready schema — swap `provider = "sqlite"` → `"postgresql"` for production).
    2. **Live-synced multi-sheet Excel database mirror** at `drive/Database/StandaloneRobotics_DB.xlsx` (16 formatted tabs with frozen headers, auto-filters, KPI summary, and **no password hashes**).
    3. **Formatted Word (`.docx`) report generator** saving Executive Snapshots and Project Reports into `drive/`.
    4. **Organized Google Drive-style folder structure** under `drive/`:
       - `drive/Database/StandaloneRobotics_DB.xlsx`
       - `drive/Company Documents/Policies|Templates|Reports`
       - `drive/Employees/<EMP_CODE>/Documents`
       - `drive/Projects/<PROJECT_CODE>/Documents|Submissions/<TASK_CODE>|Reports`
       - `drive/Internships/Applications|Submissions|Certificates`
       - `drive/Clients`, `drive/Enquiries`
  - **Email Automation Hub:** `standalonerobotics@gmail.com` (logged persistently to `email_logs` and the `Email_Logs` Excel sheet; add SMTP credentials in `backend/.env` for live delivery).
- **`frontend/`** — React + TypeScript + Vite + Tailwind CSS workspace (`http://localhost:5173`)
  - `/login` — Secure JWT authentication with role-based redirect
  - `/admin` — CEO / Executive dashboard, audit log, activity feed, Excel DB sync/download, Word report export
  - `/admin/employees` — Team directory + employee onboarding (auto-creates Drive folder)
  - `/admin/enquiries` — CRM enquiry pipeline
  - `/admin/drive` — Organized Drive tree viewer + document uploader + Excel/Word actions
  - `/admin/emails` — Automated email delivery/queue history
  - `/employee` — Employee CRM workspace
  - `/projects` & `/projects/:id` — Shared projects, 8-phase engineering lifecycle, team permissions (`canDelegate`/`canReview`), List/Kanban tasks, Word report generation
  - `/tasks` & `/tasks/:id` — Task details, versioned work submissions (`v1`, `v2`, ...) stored inside `drive/`, reviewer Approve / Revision workflow with automatic weighted progress recalculation, discussion thread

## Quick Start (Local Development)

Open **two terminals** from the workspace root:

**Terminal 1 — Backend API (`http://localhost:4000/api`)**
```powershell
cd backend
npm run start:dev
```

**Terminal 2 — Workspace Frontend (`http://localhost:5173`)**
```powershell
cd frontend
npm run dev
```

## Seeded Local Dev Accounts

> All seeded accounts use the local dev password from `backend/.env`: **`ChangeMe@2026`** — change immediately before any shared deployment.

| Emp ID | Name | Email | Role |
|---|---|---|---|
| SR-EMP-001 | Jayvikram Durairaja | `jayvikram@standalonerobotics.in` | CEO |
| SR-EMP-002 | Kabelesh T.S. | `kabelesh@standalonerobotics.in` | CTO |
| SR-EMP-003 | Naren M.K. | `naren@standalonerobotics.in` | COO |
| SR-EMP-004 | Paul Jesray | `paul@standalonerobotics.in` | HR |
| SR-EMP-005 | Thaneshwar V.S. | `thaneshwar@standalonerobotics.in` | EMPLOYEE |
| SR-EMP-006 | Arvind Krishnamoorthy | `arvind@standalonerobotics.in` | EMPLOYEE |
| SR-EMP-007 | Saran | `saran@standalonerobotics.in` | EMPLOYEE |
| SR-EMP-008 | Sarvesh | `sarvesh@standalonerobotics.in` | EMPLOYEE |
| SR-EMP-009 | Survesh Chandru | `survesh@standalonerobotics.in` | EMPLOYEE |
| SR-EMP-010 | Sujeeth D.S. | `sujeeth@standalonerobotics.in` | EMPLOYEE |

## Switching to Production PostgreSQL

1. Update `backend/prisma/schema.prisma`: change `provider = "sqlite"` to `provider = "postgresql"`.
2. Set `DATABASE_URL` in `backend/.env` to your PostgreSQL connection string.
3. Run `npx prisma generate && npx prisma db push && npx tsx prisma/seed.ts`.
4. Configure real `SMTP_*` values and a strong `JWT_SECRET` in `backend/.env`.
