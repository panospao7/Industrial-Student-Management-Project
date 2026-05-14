# Student Track Selection System - Complete Documentation

> **Version**: 1.9  
> **Last Updated**: 2026-02-23  
> **Project**: York University MSc Computer Science Track Selection System

---

> **Quick Navigation**: For a complete index of all documentation, see [README.md](README.md)
> 
> | Task | Documentation |
> |------|---------------|
> | **Detailed installation** | [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md) |
> | **Troubleshooting** | [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) |
> | **Testing procedures** | [TESTING_GUIDE.md](TESTING_GUIDE.md) |
> | **cPanel deployment** | [backend/CPANEL_DEPLOYMENT.md](../backend/CPANEL_DEPLOYMENT.md) |
> | **Google OAuth setup** | [GOOGLE_OAUTH_SETUP.md](GOOGLE_OAUTH_SETUP.md) |

---

## Table of Contents

1. [Getting Started Guide](#1-getting-started-guide)
2. [Technology Stack](#2-technology-stack)
3. [System Architecture](#3-system-architecture)
4. [Features & Functionality](#4-features--functionality)
5. [API Documentation](#5-api-documentation)
6. [Database Schema](#6-database-schema)
7. [Design Decisions](#7-design-decisions)
8. [Deployment](#8-deployment)
9. [Development Workflow](#9-development-workflow)
10. [Security](#10-security)
11. [Operations & Monitoring](#11-operations--monitoring)
12. [Appendices](#12-appendices)

> **Note**: For detailed technical documentation, see:
> - [architecture.md](architecture.md) - Comprehensive technical architecture
> - [architecture_appendix.md](architecture_appendix.md) - Detailed API routes, tests, and configuration

---

# 1. Getting Started Guide

> **For detailed installation instructions, see [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md)**

## 1.1 Prerequisites

Before running the project locally, ensure you have the following installed:

| Requirement | Version | Notes |
|-------------|---------|-------|
| **PHP** | 8.1+ | Required for Laravel backend |
| **Composer** | Latest | PHP dependency manager |
| **Node.js** | 18+ | Required for React frontend |
| **npm** | 9+ | Node package manager |
| **MySQL** | 5.7+ | Database (or MariaDB 10.3+) |
| **Git** | Latest | Version control |

### Optional Tools

| Tool | Purpose |
|------|---------|
| PHPStan | Static analysis (already included) |
| Xdebug | PHP debugging (optional) |
| React DevTools | Frontend debugging |
| MySQL Workbench | Database GUI |

---

## 1.2 Local Development Setup

### Quick Start Script

The project includes automated startup scripts for Windows:

```bash
# Using PowerShell (recommended)
.\dev-start.ps1

# Using Batch
.\dev-start.bat
```

### Manual Setup

See [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md) for detailed step-by-step installation instructions, including:
- Hardware and software requirements
- Backend setup (Composer, Laravel)
- Frontend setup (npm, React)
- Database configuration
- Environment variables

---

## 1.3 Environment Configuration

### Backend Environment Variables (.env)

| Variable | Description | Example |
|----------|-------------|---------|
| `APP_NAME` | Application name | "Track Selection System" |
| `APP_ENV` | Environment | `local` or `production` |
| `APP_DEBUG` | Debug mode | `true` (local), `false` (production) |
| `APP_URL` | Application URL | `http://localhost:8000` |
| `DB_CONNECTION` | Database driver | `mysql` |
| `DB_HOST` | Database host | `127.0.0.1` |
| `DB_PORT` | Database port | `3306` |
| `DB_DATABASE` | Database name | `tracks_db` |
| `DB_USERNAME` | Database user | `root` |
| `DB_PASSWORD` | Database password | (your password) |
| `FRONTEND_URL` | Frontend URL for OAuth | `http://localhost:3000` |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID | (from Google Cloud Console) |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret | (from Google Cloud Console) |
| `GOOGLE_REDIRECT_URI` | OAuth callback URL | `http://localhost:8000/api/auth/google/callback` |
| `GOOGLE_ADMIN_EMAILS` | Admin email addresses (comma-separated) | `admin@york.cityofyork.ac` |

---

## 1.4 Admin Access Guide

### How Admin Access Works

The system uses **Google OAuth** for authentication. It supports four roles:
- **SUPER_ADMIN**: Emails in `GOOGLE_ADMIN_EMAILS` env var; full access including admin/staff management
- **ADMIN**: Promoted via Settings by a Super Admin; read-write access (except admin management)
- **STAFF**: Promoted via Settings by a Super Admin; read-only access to admin area
- **STUDENT**: In `intake_students` table; access to student selection flow

### Adding a New Super Admin (Requires .env Edit)

Super Admins must be added via `.env`. For Admin/Staff roles, use **Settings → Administrators & Staff** instead.

**Option 1: Edit .env file (Development)**

Add the new Super Admin's email to the `GOOGLE_ADMIN_EMAILS` variable:

```env
# backend/.env
GOOGLE_ADMIN_EMAILS=admin1@york.cityofyork.ac,admin2@york.cityofyork.ac,newadmin@york.cityofyork.ac
```

Then restart the backend server:

```bash
php artisan config:clear
php artisan cache:clear
```

**Option 2: Edit .env file (Production via cPanel)**

1. Login to cPanel
2. Go to **Files > File Manager**
3. Navigate to your project directory
4. Edit `.env` file
5. Update `GOOGLE_ADMIN_EMAILS` with comma-separated emails
6. Run via SSH:
   ```bash
   php artisan config:clear
   php artisan cache:clear
   ```

### Admin Login Flow

1. Navigate to the application:
   - Development: `http://localhost:3000`
   - Production: `https://csd-tracks.york.citycollege.eu`

2. Click "Login with Google"

3. If your email is in `GOOGLE_ADMIN_EMAILS`:
   - You will be granted **SUPER_ADMIN** role
   - You can access the admin dashboard and manage admins/staff in Settings

4. If your email is NOT in `GOOGLE_ADMIN_EMAILS` but IS in `intake_students` table:
   - You will be granted **STUDENT** role
   - You will see the student dashboard

5. If your email is in NEITHER:
   - You will be granted **STUDENT** role with **PENDING** status
   - Admin must activate your account in the Students tab

### Granting Admin or Staff Access via Settings (Super Admins Only)

Super Admins can add Admins and Staff without editing `.env`:

1. Log in as a Super Admin (email in `GOOGLE_ADMIN_EMAILS`)
2. Go to **Settings** tab
3. In **Administrators & Staff** section, enter email, first name, last name
4. Choose role: **Admin** (read-write) or **Staff** (read-only)
5. Click **Add**

### Granting Super Admin to Someone (Requires .env Edit)

To give someone Super Admin access (so they can manage admins/staff):

1. Add their email to `GOOGLE_ADMIN_EMAILS` in `.env`
2. Have them log in once
3. They will be granted SUPER_ADMIN

### Revoking Admin Access

- **Super Admin**: Remove email from `GOOGLE_ADMIN_EMAILS` in `.env`, then run `php artisan config:clear` and `php artisan cache:clear`.
- **Admin/Staff**: Remove or demote them in **Settings → Administrators & Staff**.

```bash
php artisan config:clear
php artisan cache:clear
```

### Troubleshooting Admin Access

| Issue | Solution |
|-------|----------|
| Admin/Staff can't access dashboard | Check they were added in Settings or (Super Admin) in `GOOGLE_ADMIN_EMAILS` |
| Wrong email used | Ensure correct Google account is selected |
| Role shows as STUDENT | Email not in admin list |
| Changes not taking effect | Run `php artisan config:clear` |

---

## 1.4 Running Both Services

### Option 1: Using Scripts (Windows)

```bash
# PowerShell (recommended)
.\dev-start.ps1

# Batch
.\dev-start.bat
```

### Option 2: Manual Terminals

**Terminal 1 - Backend:**
```bash
cd backend
php artisan serve
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm start
```

### Verification

1. Backend: Visit `http://localhost:8000/api/hello` - should return `{"message":"Hello from the Backend!"}`
2. Frontend: Visit `http://localhost:3000` - should show the login page
3. Database: Ensure migrations ran without errors

---

# 2. Technology Stack

## 2.1 Backend Stack

### Core Framework

| Component | Technology | Version | Description |
|-----------|------------|---------|-------------|
| Framework | Laravel | ^10.10 | PHP web application framework |
| PHP | PHP | ^8.1 | Server-side programming language |
| Database | MySQL | 5.7+ | Relational database |

### Authentication & Security

| Component | Technology | Version | Description |
|-----------|------------|---------|-------------|
| API Auth | Laravel Sanctum | ^3.3 | Token-based SPA authentication |
| OAuth | Laravel Socialite | ^5.24 | Google OAuth 2.0 integration |
| HTTP Client | Guzzle | ^7.2 | HTTP request library |

### Key Composer Dependencies

```json
{
    "require": {
        "php": "^8.1",
        "laravel/framework": "^10.10",
        "laravel/sanctum": "^3.3",
        "laravel/socialite": "^5.24",
        "guzzlehttp/guzzle": "^7.2",
        "laravel/tinker": "^2.8"
    },
    "require-dev": {
        "phpunit/phpunit": "^10.1",
        "nunomaduro/larastan": "^2.11",
        "fakerphp/faker": "^1.9.1",
        "laravel/pint": "^1.0"
    }
}
```

### Backend Directory Structure

```
backend/
├── app/
│   ├── Http/
│   │   ├── Controllers/      # API Controllers
│   │   ├── Middleware/      # Auth middleware
│   │   └── Requests/        # Form requests
│   ├── Models/              # Eloquent models
│   ├── Providers/          # Service providers
│   └── Exceptions/         # Exception handlers
├── config/                  # Configuration files
├── database/
│   ├── migrations/         # Database migrations
│   ├── seeders/           # Database seeders
│   └── factories/         # Model factories
├── routes/
│   └── api.php            # API routes
├── tests/
│   └── Feature/            # Feature tests
├── artisan                # CLI entry point
├── composer.json          # PHP dependencies
└── phpunit.xml           # Test configuration
```

---

## 2.2 Frontend Stack

### Core Framework

| Component | Technology | Version | Description |
|-----------|------------|---------|-------------|
| Framework | React | ^19.2 | JavaScript UI library |
| Build Tool | React Scripts | 5.0.1 | Create React App build setup |
| Router | React Router DOM | ^7.9.5 | Client-side routing |

### State Management & Data Fetching

| Component | Technology | Version | Description |
|-----------|------------|---------|-------------|
| Server State | TanStack React Query | ^5.90.8 | Async state management |
| Persistence | React Query Persist | ^5.90.14 | Query caching |
| Utilities | clsx, tailwind-merge | ^2.1.1 | Class name utilities |

### UI & Visualization

| Component | Technology | Version | Description |
|-----------|------------|---------|-------------|
| Icons | Lucide React | ^0.553.0 | Icon library |
| Charts | Recharts | ^3.3.0 | Data visualization |
| Drag & Drop | dnd-kit | ^6.3.1 | Drag and drop functionality |
| HTML Sanitization | DOMPurify | ^3.3.1 | XSS prevention |
| Theming | CSS Variables | - | Light/Dark mode, font scaling, accessibility |

### Frontend Dependencies (package.json)

```json
{
  "dependencies": {
    "@dnd-kit/core": "^6.3.1",
    "@dnd-kit/sortable": "^10.0.0",
    "@tanstack/react-query": "^5.90.8",
    "@tanstack/react-query-persist-client": "^5.90.14",
    "clsx": "^2.1.1",
    "dompurify": "^3.3.1",
    "lucide-react": "^0.553.0",
    "react": "^19.2.0",
    "react-dom": "^19.2.0",
    "react-router-dom": "^7.9.5",
    "recharts": "^3.3.0",
    "tailwind-merge": "^3.4.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.57.0",
    "@tailwindcss/postcss": "^4.1.17",
    "tailwindcss": "^4.1.17"
  }
}
```

### Frontend Directory Structure

```
frontend/src/
├── App.js                  # Main application component
├── AppRoutes.jsx          # Route definitions
├── index.js               # Entry point
├── components/            # Shared components
├── context/               # React contexts (AcademicYear, Theme)
├── hooks/                 # Custom React hooks
├── pages/                 # Page components
├── services/
│   └── api.js             # API client functions
├── student/               # Student-facing pages
│   ├── StudentApp.jsx
│   ├── StudentLogin.jsx
│   ├── StudentDashboard.jsx
│   └── StudentHeader.jsx
├── ui/
│   └── components/        # Admin UI components
│       ├── Header.jsx
│       ├── TabNavigation.jsx
│       ├── OverviewTab.jsx
│       ├── StudentsTab.jsx
│       ├── TracksTab.jsx
│       ├── ModulesTab.jsx
│       ├── StatisticsTab.jsx
│       ├── AnalyticsTab.jsx
│       ├── SettingsTab.jsx (Theme, accessibility, admin management)
│       ├── FormConfigurationTab.jsx (Draft/publish, selection rules)
│       ├── CurriculumPlannerTab.jsx (Drag-drop semester assignment)
│       ├── ActivityTab.jsx
│       ├── NotesTab.jsx
│       ├── EmailTab.jsx
│       └── ...
├── utils/                 # Utility functions
├── styles.css             # Global styles
├── theme-variables.css    # Theme variables (light/dark, accessibility)
└── setupTests.js          # Test setup
```

---

## 2.3 Development Tools

### Git Hooks & Code Quality

| Tool | Purpose | Configuration |
|------|---------|---------------|
| **Husky** | Git hooks management | `.husky/` directory |
| **Commitlint** | Commit message validation | `commitlint.config.js` |
| **Standard-version** | Changelog generation | `package.json` scripts |

### Commit Message Format

The project uses [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

[optional body]

[optional footer]
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `refactor`: Code refactoring
- `docs`: Documentation changes
- `style`: Code style changes
- `test`: Adding/updating tests
- `chore`: Maintenance tasks

**Examples:**
```
feat(auth): add Google OAuth login
fix(student): resolve submission validation bug
docs(api): update endpoint documentation
```

### Static Analysis

| Tool | Language | Purpose |
|------|----------|---------|
| **PHPStan** | PHP | Static analysis, type checking |
| **ESLint** | JavaScript | JavaScript linting |

**Running PHPStan:**
```bash
cd backend
composer run phpstan
# or
vendor/bin/phpstan analyse
```

### Testing Tools

| Tool | Type | Purpose |
|------|------|---------|
| **PHPUnit** | Backend | PHP unit/feature testing |
| **Jest + RTL** | Frontend | React component testing |
| **Playwright** | E2E | Browser automation testing |

---

# 3. System Architecture

> See `docs/architecture.md` for detailed architecture documentation.

## 3.1 High-Level Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     STUDENT / ADMIN UI                       │
│                     (React 19 SPA)                          │
└───────────────────────┬─────────────────────────────────────┘
                        │ HTTP/JSON + Sanctum Tokens
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                   Laravel 10 REST API                        │
│    Controllers → Models → Services → Database              │
└───────────────────────┬─────────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                      MySQL Database                          │
│  Users │ Tracks │ Modules │ Preferences │ Logs │ Notes      │
└─────────────────────────────────────────────────────────────┘
```

## 3.2 Layer Separation

1. **Presentation Layer** (React): UI components, state management, user interactions
2. **API Layer** (Laravel Controllers): Request handling, validation, response formatting
3. **Business Logic** (Laravel Models/Services): Data relationships, business rules
4. **Data Layer** (MySQL): Persistent storage

---

# 4. Features & Functionality

> See `docs/use_cases_and_flows.md` for detailed feature documentation.

## 4.1 Authentication

- **Google OAuth 2.0** login flow
- **Role-based access**: STUDENT, STAFF, ADMIN, SUPER_ADMIN
- **Token-based API authentication** via Laravel Sanctum

## 4.2 Admin Features

- Dashboard with KPIs and statistics
- Year-over-Year (YoY) comparison across 3 years
- Student management (CRUD, CSV import/export)
- Track and module management
- Form configuration (draft/publish workflow + selection rules)
- Curriculum Planner (drag-drop semester assignment, historical snapshots, credit tracking)
- Academic year management (rollover)
- Notes system (polymorphic)
- Activity logging (global and per-student)
- Email system (templates, bulk send, deadline reminders)
- Analytics and reporting
- Settings (theme, accessibility, admin management)
- Module minimum capacity tracking
- Enrollment deadline management (auto open/close)
- Mobile-responsive design
- Selective form access (per-student overrides)
- Active student access control (blocks inactive/archived students)

## 4.3 Student Features

- Track selection (ranking via drag & drop)
- Module selection
- Draft saving
- Submission workflow

---

# 5. API Documentation

> See `docs/architecture_appendix.md` for complete API reference.

## 5.1 Base URL

```
Development: http://localhost:8000
Production:  https://csd-tracks.york.citycollege.eu
```

## 5.2 Authentication

All API requests (except `/api/hello`) require authentication:

```bash
# Include token in header
Authorization: Bearer {sanctum_token}
```

## 5.3 Response Format

**Success:**
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation successful"
}
```

**Error:**
```json
{
  "success": false,
  "message": "Error description",
  "errors": { "field": ["validation error"] }
}
```

**Warning (Confirmation Required):**
```json
{
  "requires_confirmation": true,
  "message": "Warning message",
  "metadata": { ... }
}
```

---

# 6. Database Schema

> See `docs/architecture.md` section "Database Schema" for detailed information.

## 6.1 Core Tables

| Table | Purpose |
|-------|---------|
| `users` | User accounts (ULID primary key) |
| `tracks` | Academic tracks |
| `modules` | Course modules |
| `track_modules` | Track-module pivot table |
| `student_track_preferences` | Student track selections |
| `student_module_preferences` | Student module selections |
| `academic_years` | Academic year management |
| `intake_students` | Student-year associations |
| `notes` | Polymorphic notes |
| `activity_logs` | Polymorphic audit trail |

---

# 7. Design Decisions

> See `docs/architecture.md` section "Design Decisions" for rationale.

## 7.1 Architecture Choices

| Decision | Rationale |
|----------|-----------|
| Monorepo | Synchronized versioning, atomic commits |
| Laravel | Robust PHP framework, excellent ORM |
| React 19 | Modern UI library with concurrent features |
| React Query | Declarative server state management |
| ULID for users | Globally unique, time-sortable, secure |
| Vanilla CSS | Full control, smaller bundle |

## 7.2 Feature Design

| Feature | Implementation |
|---------|----------------|
| Draft/Publish | JSON column for draft, explicit publish action |
| Polymorphic relations | Single notes/logs table for multiple entities |
| Academic years | Year-scoped data with rollover automation |
| Partial enrollment | Validation bypass for returning students |
| CSS Variables theming | Light/Dark mode, font scaling, accessibility |
| Admin & Staff management | Super Admins add Admins (read-write) or Staff (read-only) via Settings |
| Toast notifications | Global notification system for user feedback |
| Auto enrollment | Scheduled auto open/close based on configured dates |
| Mobile-first | Responsive design with breakpoints at 480/768/1024px |
| Soft deletes | Restore capability for tracks and modules |
| Selective form access | Per-student form open/close overrides |
| Active student control | Middleware blocks inactive/archived students |

---

# 8. Deployment

> See `backend/CPANEL_DEPLOYMENT.md` for detailed deployment guide.

## 8.1 Production Requirements

| Requirement | Details |
|-------------|---------|
| Server | cPanel VPS |
| PHP | 8.1+ |
| MySQL | 5.7+ |
| SSL Certificate | Required for OAuth |
| Domain | `csd-tracks.york.citycollege.eu` |

## 8.2 Environment Variables (Production)

Update `.env` on production server with:
- `APP_ENV=production`
- `APP_DEBUG=false`
- `APP_URL=https://csd-tracks.york.citycollege.eu`
- `FRONTEND_URL=https://csd-tracks.york.citycollege.eu`
- Database credentials
- Google OAuth credentials

## 8.3 Deployment Commands

```bash
# Backend
php artisan migrate
php artisan config:cache
php artisan route:cache
php artisan view:cache

# Frontend
REACT_APP_API_BASE_URL=https://csd-tracks.york.citycollege.eu npm run build
```

---

# 9. Development Workflow

> See `docs/conventions.md` for coding standards.

## 9.1 Branching Strategy

- `main`: Production-ready code
- `develop`: Integration branch
- `feat/*`: New features
- `fix/*`: Bug fixes

## 9.2 Development Process

1. Create feature branch: `git checkout -b feat/my-feature`
2. Make changes following coding conventions
3. Write/update tests
4. Commit with conventional commit messages
5. Push and create Pull Request
6. Code review and merge

## 9.3 Console Commands

Useful Artisan commands for development and operations:

```bash
# Generate student API token for testing
php artisan student:token student@example.com
php artisan student:token --list

# Check email system status
php artisan email:status
php artisan email:status --limit=20

# Enrollment auto-transition (runs automatically on each request)
php artisan enrollment:auto-transition
```

## 9.4 Useful Development Commands

```bash
# Backend
php artisan migrate
php artisan db:seed
php artisan test
php artisan test --filter=StudentControllerTest

# Frontend
npm install
npm run dev
npm test
npm run test:e2e
```

---

# 10. Security

## 10.1 Authentication Security

- OAuth 2.0 with Google
- Sanctum token-based API auth
- CSRF protection for stateful requests

## 10.2 Data Security

- Laravel Eloquent (SQL injection prevention)
- React XSS prevention
- Input validation
- Parameterized queries

## 10.3 Access Control

- Role-based access (RBAC: Student, Staff, Admin, Super Admin)
- Admin-only routes protected
- Student data isolation

---

# 11. Operations & Monitoring

## 11.1 Configuration

- `system_configuration` table for app settings
- `enrollment_status` control (open/closed)

## 11.2 Logging

- Activity logs for all CRUD operations
- Laravel application logs
- Email logs for audit trail

---

# 12. Appendices

## 12.1 Key Files

| File | Purpose |
|------|---------|
| `backend/routes/api.php` | All API routes |
| `backend/database/seeders/ComprehensiveSeeder.php` | Sample data |
| `backend/app/Http/Controllers/AdminManagementController.php` | Admin management |
| `backend/app/Http/Controllers/StatisticsController.php` | Statistics API + YoY comparison |
| `backend/app/Http/Controllers/AnalyticsController.php` | Analytics API |
| `frontend/src/services/api.js` | Frontend API client |
| `frontend/src/styles.css` | Global styles |
| `frontend/src/theme-variables.css` | Theme variables |
| `frontend/src/context/ThemeContext.jsx` | Theme management |
| `frontend/src/ui/components/SettingsTab.jsx` | Settings UI |
| `frontend/src/ui/components/StatisticsTab.jsx` | Statistics + YoY comparison UI |

## 12.2 Database Seeding

```bash
# Fresh database with seed data
php artisan migrate:fresh --seed

# Run specific seeder
php artisan db:seed --class=ComprehensiveSeeder
```

## 12.3 Testing

```bash
# Backend tests
cd backend
php artisan test

# Frontend tests
cd frontend
npm test

# E2E tests (requires both servers running)
cd frontend
npm run test:e2e
```

---

**Document Version**: 1.3  
**Maintained By**: Group 6 Development Team  
**Last Updated**: 2026-02-18
