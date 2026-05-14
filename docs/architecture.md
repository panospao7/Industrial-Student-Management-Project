# Student Track Selection System - Architecture Documentation

**Project**: York CS MSc Student Track Selection System  
**Purpose**: Streamline Year 2 → Year 3 track selection for MSc Computer Science students  
**Repository**: Monorepo (Frontend + Backend)

---

## Table of Contents
1. [Technology Stack](#technology-stack)
2. [System Architecture](#system-architecture)
3. [Database Schema](#database-schema)
4. [Backend Architecture](#backend-architecture)
5. [Frontend Architecture](#frontend-architecture)
6. [API Design](#api-design)
7. [Security & Authentication](#security--authentication)
8. [Data Flow](#data-flow)
9. [Design Decisions](#design-decisions)

---

## Technology Stack

### Backend
- **Framework**: Laravel 10.10 (PHP 8.1+)
- **Authentication**: Laravel Sanctum 3.3 + Laravel Socialite 5.24
- **Database**: MySQL
- **Key Dependencies**:
  - Guzzle HTTP Client
  - FakerPHP (testing)
  - PHPUnit (testing)
  - PHPStan (static analysis)
  - Laravel Pint (code style)

### Frontend
- **Framework**: React 19.2
- **Router**: React Router DOM 7.9
- **State Management**: TanStack React Query 5.90
- **UI Components**: Custom components with Lucide React icons
- **Drag & Drop**: dnd-kit (6.3)
- **Charts**: Recharts 3.3
- **Styling**: Custom CSS with CSS Variables for theming (Light/Dark mode, accessibility)
- **Theming**: ThemeContext with customizable appearance (theme, font size, high contrast, reduced motion)

### Development Tools
- **Versioning**: Conventional Commits + Husky + Commitlint
- **Testing**: PHPUnit, React Testing Library, Playwright
- **Static Analysis**: PHPStan for PHP, ESLint for JavaScript

---

## System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    STUDENT / ADMIN UI                    │
│                    (React 19 SPA)                        │
└──────────────────┬──────────────────────────────────────┘
                   │ HTTP/JSON
                   │ (Laravel Sanctum Tokens)
                   ▼
┌─────────────────────────────────────────────────────────┐
│               Laravel 10 REST API                        │
│  Controllers → Models → Database                         │
└──────────────────┬──────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────────┐
│                    MySQL Database                        │
│  Users │ Tracks │ Modules │ Preferences │ Logs │ Notes  │
└─────────────────────────────────────────────────────────┘
```

### Layer Separation
1. **Presentation Layer** (React): UI components, state management
2. **API Layer** (Laravel Controllers): Request handling, validation
3. **Business Logic** (Laravel Models): Data relationships, business rules
4. **Data Layer** (MySQL): Persistent storage

---

## Database Schema

### Academic Year Management (New)
- **AcademicYear**: Represents an academic cycle (e.g., "2025/2026"). Controls system-wide context (`is_current`) and configuration (`selection_open`).
- **IntakeStudent**: Links `User` to `AcademicYear`. Contains year-specific enrollment data (`is_active`, `enrollment_completed_at`). 
  - *Relationship*: `User` (1) -> (Many) `IntakeStudent` -> (1) `AcademicYear`.
- **StudentTrack/ModulePreference**: Now includes `year_id` to scope selections to a specific year.
  - *Constraint*: Preferences are unique per `user_id` + `year_id`.

### Core Entities

#### Users
- **Primary Key**: `user_id` (ULID)
- **Role**: `STUDENT` | `STAFF` | `ADMIN` | `SUPER_ADMIN`
- **Status**: `ACTIVE` | `PENDING` | `SUSPENDED`
- **Auth**: Google OAuth + Sanctum tokens
- **OAuth Fields**: `google_id`, `avatar`

#### Tracks
- **Primary Key**: `track_id`  
- **Fields**: `track_name`, `track_code`, `description`, `color_hex`, `is_active`, `min_students`
- **Draft System**: `draft_configuration` (JSON) - stores unpublished changes

#### Modules
- **Primary Key**: `module_id`
- **Fields**: `module_code`, `module_name`, `credits`, `semester`, `is_active`, `min_capacity`
- **Types**: CORE, OPTIONAL, COMMON_ALL

#### Track-Module Relationship (`track_modules`)
- **Pivot Table**: Many-to-Many with extra fields
- **Fields**: `module_type_id`, `semester`, `is_selectable`, `selection_group`, `display_order`

#### Student Preferences
- **Track Preferences**: `student_track_preferences`
  - `preference_rank` (1 = first choice, 2 = second, etc.)
  - `status`: `draft` | `submitted`
  - `submitted_at`: timestamp
- **Module Preferences**: `student_module_preferences`
  - Tracks optional module selections per track

#### Notes & Activity Logs
- **Notes**: Polymorphic relationship (`loggable_type`, `loggable_id`)
  - Entity types: Track, Module, Student, General
  - Rich text content with tags and categories
- **Activity Logs**: Polymorphic audit trail
  - Actions: created, updated, deleted, published, form_opened, etc.
  - Metadata: JSON field for contextual data

#### Selection Rules
- `track_selection_rules`: Define min/max for optional modules per track
  - `rule_type`: `min_required`
  - `rule_value`: Integer
  - **Year-scoped**: Each rule tied to a `year_id`

#### Module Minimum Capacity
- **Field**: `min_capacity` in `modules` table
- **Default**: 5 students
- **Purpose**: Track minimum enrollment threshold for modules
- **Usage**: Displayed in Statistics and Analytics tabs
- **Low Enrollment Alerts**: Modules below minimum capacity highlighted

#### Academic Years
- **Table**: `academic_years`
- **Fields**: `year_label`, `start_date`, `end_date`, `is_current`, `selection_open`
- **Year-scoped Data**:
  - `track_modules.year_id` - Curriculum per year
  - `track_selection_rules.year_id` - Rules per year
  - `student_track_preferences.year_id`
  - `student_module_preferences.year_id`
  - `intake_students.year_id`

#### Partial Enrollment (Returning Students)
- **Fields in `intake_students`**:
  - `is_partial_enrollment` (boolean) - Admin-assigned students
  - `admin_notes` (text) - Notes for partial enrollment
  - `archived_at` (timestamp) - When student was archived
- **Behavior**:
  - Partial enrollment students only show admin-assigned modules (no auto-adding CORE)
  - **Validation Bypass**: Skips core module requirement and minimum optional count validation
  - Can select any single module regardless of type (core or optional)
  - Use case: Returning students retaking 1-2 specific modules

#### Selective Form Access (NEW)
- **Fields in `intake_students`**:
  - `form_open_until` (timestamp) - Per-student form open override
  - `form_closed_until` (timestamp) - Per-student form close override
- **Purpose**: Allow/block individual students from accessing the enrollment form regardless of global state
- **Features**:
  - **Per-student Open**: Open form for specific students (even when globally closed)
  - **Per-student Close**: Close form for specific students (even when globally open)
  - **Bulk Operations**: Open/close form for multiple students at once
  - **Override Priority**: `form_closed_until` takes precedence over global `selection_open`
- **Use Cases**:
  - Allow a specific student early access
  - Block a student who should not submit
  - Gradual rollout to different student groups

#### Enrollment Deadlines (New)
- **Fields in `academic_years`**:
  - `enrollment_deadline` (datetime) - Deadline for student submissions
  - `enrollment_deadline_notified` (boolean) - Whether deadline reminder sent
- **Features**:
  - **Auto Open/Close**: Enrollment form can auto-open on start_date and auto-close on enrollment_deadline
  - **Deadline Reminders**: Automated email reminders sent to students who haven't submitted
  - **Bulk Reminders**: Admin can send bulk deadline reminder emails
  - **Configurable**: Admin sets deadline via Analytics tab or form config

#### Enrollment Auto-Transition Service (New)
- **Purpose**: Automated enrollment form management based on configured dates
- **Features**:
  - **Auto Open**: Form automatically opens on `enrollment_start_date`
  - **Auto Close**: Form automatically closes on `enrollment_deadline`
  - **Status Tracking**: Timestamps stored in `system_configuration`
- **Implementation**: `EnrollmentAutoTransitionService.php` - runs on each request to check and auto-transition

#### Soft Delete
- **Track & Module Models**: Both use `SoftDeletes` trait
- **Behavior**: Deleted entities hidden from UI but preserved in database
- **Purpose**: Safe entity removal without breaking historical data (archived students, activity logs)
- **Restore**: Both Tracks and Modules can be restored from archive

#### Registration Number
- **Field in `users` table**: `registration_number` (string, unique)
- **Purpose**: Student identification number for administrative records
- **Format**: e.g., "REG-2026-TEST01"
- **Seeded**: Test student `anoj@york.citycollege.eu` has REG-2026-TEST01

### Lookup Tables
- `module_types`: CORE, OPTIONAL, COMMON_ALL, REPLACEMENT_OPTIONAL
- `system_configuration`: Key-value store for app settings:
  - `enrollment_status` - 'open' or 'closed'
  - `enrollment_deadline` - Deadline datetime for submissions
  - `enrollment_start_date` - Auto-open date for enrollment
  - `enrollment_closed_at` - Timestamp when form was closed
  - `enrollment_status_updated_at` - Last status change timestamp
  - `allow_secondary_track` - Allow secondary track selection
  - `max_tracks_per_student` - Maximum tracks per student
  - `require_track_selection` - Track selection requirement
  - `selection_deadline` - Legacy deadline field

---

## Backend Architecture

### Directory Structure
```
backend/
├── app/
│   ├── Http/
│   │   ├── Controllers/
│   │   │   ├── AcademicYearController.php
│   │   │   ├── ActivityLogController.php
│   │   │   ├── AnalyticsController.php
│   │   │   ├── EmailController.php
│   │   │   ├── FormConfigurationController.php
│   │   │   ├── CurriculumController.php
│   │   │   ├── ModuleController.php
│   │   │   ├── NoteController.php
│   │   │   ├── StatisticsController.php
│   │   │   ├── StudentArchiveController.php
│   │   │   ├── StudentController.php
│   │   │   ├── StudentExportController.php
│   │   │   ├── StudentImportController.php
│   │   │   ├── StudentPreferenceController.php
│   │   │   ├── StudentProfileController.php
│   │   │   ├── TrackController.php
│   │   │   └── Auth/
│   │   │       └── GoogleAuthController.php
│   │   └── Middleware/
│   │       ├── Authenticate.php (Sanctum)
│   │       ├── EnsureUserIsAdmin.php (Legacy admin check)
│   │       ├── EnsureAdminArea.php (Staff read-only, Admin+ read-write)
│   │       ├── EnsureSuperAdmin.php (System admin management only)
│   │       ├── EnsureStaffOrAbove.php / EnsureAdminOrAbove.php
│   │       └── EnsureActiveStudent.php (Blocks inactive/archived students)
│   ├── Models/
│   │   ├── User.php
│   │   ├── Track.php
│   │   ├── Module.php
│   │   ├── ModuleType.php
│   │   ├── AcademicYear.php
│   │   ├── IntakeStudent.php
│   │   ├── StudentTrackPreference.php
│   │   ├── StudentModulePreference.php
│   │   ├── Note.php (Polymorphic)
│   │   ├── ActivityLog.php (Polymorphic)
│   │   ├── TrackSelectionRule.php
│   │   ├── EmailTemplate.php
│   │   └── EmailLog.php
│   ├── Mail/
│   │   └── GenericTemplateMail.php
│   ├── Services/
│   │   ├── EnrollmentAutoTransitionService.php
│   │   └── FormAccessService.php (NEW - Selective form access logic)
│   ├── Console/
│   │   └── Commands/
│   │       ├── EnrollmentAutoTransitionCommand.php (Auto open/close based on dates)
│   │       ├── EmailStatusCommand.php (Diagnostic: show email config & logs)
│   │       └── GenerateStudentToken.php (Generate API token for students)
│   └── Exceptions/
├── database/
│   ├── migrations/ (43 migrations)
│   ├── seeders/
│   │   ├── ComprehensiveSeeder.php (main data seeder)
│   │   ├── DatabaseSeeder.php
│   │   └── EmailTemplateSeeder.php
│   └── factories/
├── routes/
│   └── api.php (All API routes)
├── tests/
│   └── Feature/
│       ├── AcademicYearConnectivityTest.php
│       ├── AcademicYearDataIntegrityTest.php
│       ├── AcademicYearTest.php
│       ├── AdminOverridePreferencesTest.php
│       ├── EmailSystemTest.php
│       ├── ExampleTest.php
│       ├── FormConfigurationTest.php
│       ├── GeneralControllerCoverageTest.php
│       ├── PartialEnrollmentTest.php
│       ├── ReturningStudentsTest.php
│       ├── RolloverTest.php
│       ├── StudentImportTest.php
│       ├── StudentLifecycleTest.php
│       ├── TrackApiTest.php
│       └── YearTiedCurriculumTest.php
└── config/
```

### Controller Responsibilities

#### TrackController
- CRUD operations for tracks
- Module assignment (core/optional)
- Active/inactive status toggle
- Deletion warnings (form open + active track)
- Activity logging

####  ModuleController
- CRUD operations for modules
- Track assignment
- Deletion warnings (form open + assigned to active track)

#### StudentController
- Student CRUD (including intake students)
- CSV bulk import
- Active/inactive toggle
- Archive functionality

#### StudentPreferenceController
- Student track/module selection (draft mode)
- Submission (draft → submitted)
- View own preferences

#### FormConfigurationController (Admin Only)
- **Draft/Publish Workflow**: 
  - `updateTrackDraft`: Save draft config (modules + optional selection rules)
  - `publishTrack`: Publish draft → active
  - `discardDraft`: Revert to published
- **Form Open/Close**: Toggle enrollment status
- **Common Modules**: Update global modules
- **Validation**: Check tracks before opening form
- **Selection Rules**: `updateSelectionRule` - Set mandatory module count per track
- **Activity Logging**: All operations logged

#### CurriculumController (Admin Only) - NEW
- **Curriculum Planner**: Drag-and-drop interface for semester module assignment
- **Draft Overlay**: Shows published state with draft changes overlaid
- **Year Selection**: View historical curriculum snapshots
- **Cross-Track Sync**: Semester changes sync across tracks with drafts
- **Real-time Credit Tracking**: Displays credit totals per track/semester
- **Mandatory/Extra Slots**: Module categorization (mandatory required, extra optional)
- **Visual Grid**: Track-by-semester module display with credit calculations

#### DeadlineController (Admin Only) - NEW
- **Enrollment Deadlines**: Set submission deadlines per academic year
- **Auto Open/Close**: Automatic enrollment form based on dates
- **Bulk Reminders**: Send deadline reminder emails to unsubmitted students
- **Status Tracking**: Track which students have been notified

#### StatisticsController
- Track selection statistics
- Module popularity
- Unsubmitted student counts
- **Year-over-Year (YoY) Comparison**: Historical trends across up to 3 years
  - Total enrollments per year
  - Completion rates per year
  - Track distribution trends
  - Module distribution trends
  - Primary track submissions

#### AnalyticsController
- Detailed track analytics
- Enrollment metrics
- Module min capacity tracking
- Low enrollment alerts

#### AdminManagementController (New)
- List all system administrators
- Add new administrator (Super Admin only)
- Remove administrator (Super Admin only)
- Check if user is Super Admin (env-based)

#### NoteController
- Polymorphic notes (Track, Module, Student, General)
- Tags and categories
- Rich text support

#### ActivityLogController
- Fetch activity logs with filters
- Polymorphic entity tracking

### Model Relationships

#### Track
```php
- hasMany(TrackSelectionRule)
- belongsToMany(Module) via track_modules
- hasMany(StudentTrackPreference)
- morphMany(Note)
- morphMany(ActivityLog)
```

#### Module
```php
- belongsToMany(Track) via track_modules
- belongsTo(ModuleType)
- morphMany(Note)
- morphMany(ActivityLog)
```

#### User
```php
- hasMany(StudentTrackPreference)
- hasMany(StudentModulePreference)
- hasMany(IntakeStudent)
- morphMany(Note)
- morphMany(ActivityLog)
```

#### IntakeStudent
```php
- Links User to AcademicYear
- Fields: year_id, is_active, enrollment_completed_at, is_partial_enrollment, archived_at
```

#### AcademicYear
```php
- hasMany(IntakeStudent)
- hasMany(TrackSelectionRule)
- BelongsToMany(Module) via track_modules
```

#### EmailTemplate
```php
- Stores email templates with placeholders
- Fields: template_key, name, subject, body, is_active
- getByKey($key) - Retrieve template by key
- render($data) - Replace placeholders with actual values
```

#### EmailLog
```php
- Records all sent emails for audit/history
- Fields: recipient_email, subject, body, status, template_key, error_message, metadata
- logEmail() - Static method to log email sends
- Status: 'sent' | 'failed'
```

#### StudentTrackPreference
```php
- Links User to Track
- Fields: user_id, track_id, year_id, preference_rank, status (draft/submitted), submitted_at
```

#### StudentModulePreference
```php
- Links User to Module (for a specific track)
- Fields: user_id, module_id, track_id, year_id, category (mandatory/extra), preference_rank, status
```

---

## Frontend Architecture

### Directory Structure
```
frontend/src/
├── App.js (Main component with routing logic)
├── AppRoutes.jsx (Route definitions)
├── services/
│   └── api.js (All API client functions)
├── context/ (React contexts)
│   ├── AcademicYearContext.jsx
│   ├── ThemeContext.jsx (Light/Dark theme, font size, accessibility)
│   └── ToastContext.jsx (Global toast notifications)
├── utils/
│   ├── constants.js (API URL constants)
│   └── transformers.js (Data transformation utilities)
├── hooks/ (Custom React hooks)
│   ├── useInactivityTimeout.js (Session timeout handling)
│   └── useToast.js (Toast notification hook)
├── components/
│   └── SessionManager.jsx (Session timeout dialog)
├── ui/components/
│   ├── Header.jsx (Global header with logo, user info, logout, mobile menu)
│   ├── TabNavigation.jsx (Dropdown menu with grouped tabs)
│   ├── YearSelector.jsx (Academic year dropdown)
│   ├── OverviewTab.jsx
│   ├── StudentsTab.jsx
│   ├── TracksTab.jsx (With archive/restore)
│   ├── ModulesTab.jsx (With archive/restore)
│   ├── StatisticsTab.jsx (With min capacity tracking)
│   ├── AnalyticsTab.jsx (With min capacity tracking)
│   ├── SettingsTab.jsx (Theme, accessibility, admin management)
│   ├── FormConfigurationTab.jsx
│   ├── CurriculumPlannerTab.jsx (Visual planner, credit tracking, mandatory/extra)
│   ├── ActivityTab.jsx
│   ├── NotesTab.jsx
│   ├── EmailTab.jsx (Email templates, logs, compose, deadline reminders)
│   ├── AcademicYearManagement.jsx
│   ├── StudentDetailsModal.jsx
│   ├── StudentDrillDownModal.jsx
│   ├── ReturningStudentModal.jsx (Admin override + partial enrollment)
│   ├── QuickNoteButton.jsx (Floating note button)
│   ├── QuickNoteModal.jsx (Modal for quick note creation)
│   ├── NotesSection.jsx
│   ├── ActivityLogSection.jsx
│   ├── StudentActivityLogSection.jsx (Per-student activity with subtabs)
│   ├── StudentNotesSection.jsx
│   ├── StudentSelectionPanel.jsx (Student drag-drop track ranking)
│   ├── Skeleton.jsx (Loading skeleton)
│   ├── Loader.jsx (Loading indicator)
│   └── GlobalLoadingIndicator.jsx
├── student/ (Student-facing UI)
│   ├── StudentApp.jsx
│   ├── StudentDashboard.jsx (Main student dashboard with subviews)
│   ├── StudentHeader.jsx
│   ├── views/
│   │   ├── StudentHome.jsx (Landing/welcome view)
│   │   ├── StudentOverview.jsx (Summary of current selections)
│   │   ├── TrackSelection.jsx (Drag-drop track ranking)
│   │   ├── ModuleSelection.jsx (Module selection for chosen track)
│   │   └── StudentSelectionsView.jsx (Read-only view of submitted selections)
│   └── components/
│       ├── StudentHeader.jsx (Header with status, deadline)
│       ├── DragItem.jsx (Draggable track/module item)
│       └── DropZone.jsx (Drop target for ranking)
├── pages/
│   ├── LoginPage.jsx (Admin login)
│   └── AuthCallback.jsx (OAuth callback handler)
├── hooks/ (Custom React hooks)
├── utils/
│   ├── colorUtils.js
│   └── transformers.js
├── styles.css (Global CSS with CSS variables)
├── theme-variables.css (Theme system: light/dark, font size, accessibility)
└── index.js (Entry point)
```

### State Management Pattern

**TanStack React Query** is used throughout for server state:

```javascript
// Data Fetching
const { data: tracks, isLoading } = useQuery({
  queryKey: ['tracks'],
  queryFn: () => tracksAPI.getAll()
});

// Mutations with optimistic updates
const mutation = useMutation({
  mutationFn: (data) => tracksAPI.create(data),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['tracks'] });
  }
});
```

**Local State**: React `useState` for UI state (modals, forms, etc.)

### Component Patterns

#### Tab Components
- Each admin functionality is a separate tab component
- Consistent structure: Header → Data Table → Modals

#### Shared Modals
- **StudentDetailsModal**: Used in `StudentsTab` and `AnalyticsTab` for consistent detail view.
- **ReturningStudentModal**: Used for both editing active enrollments (Analytics) and managing returning students (Students Tab).
  - **Smart Features**: Includes "Smart Track Swap" logic that preserves student module history when switching tracks (e.g., promoting Secondary to Primary).
  - **Validation**: Enforces strict module counts per track context.

- Shared styles via `styles.css`

#### Data Tables
- Standard pattern: `.data-table` class
- Sortable headers
- Inline actions (edit, delete buttons)
- Status badges

#### Modals
- `.modal-overlay` → `.modal-content` → `.modal-header/.modal-section/.modal-actions`
- Consistent close button behavior
- Form validation before submission

#### QuickNoteButton
- Floating FAB (Floating Action Button)
- Available on all admin tabs
- Creates general notes with tab-specific tags

---

## API Design

### Authentication

**Laravel Sanctum** token-based:
- OAuth flow via Google (handled by Socialite)
- Token stored in frontend and sent with each request
- Logout: `POST /api/auth/logout`

### API Structure

**Base URL**: `/api`

#### Admin Routes (Protected by Sanctum + adminArea: Staff read-only, Admin+ read-write)
```
# Track Management
GET    /api/tracks                         - List all tracks
POST   /api/tracks                         - Create track
GET    /api/tracks/{id}                    - Get track details
PUT    /api/tracks/{id}                    - Update track
DELETE /api/tracks/{id}[?confirm=true]    - Delete track (with warning)
GET    /api/tracks/{track}/modules         - Get modules for a track
GET    /api/tracks/{trackId}/activity-logs - Get activity logs for track

# Module Management
GET    /api/modules                        - List modules (?excludeCommon=true)
POST   /api/modules                        - Create module
GET    /api/modules/{module}               - Get module
PUT    /api/modules/{module}               - Update module
DELETE /api/modules/{module}[?confirm=true] - Delete module (with warning)
GET    /api/modules/{moduleId}/activity-logs - Get activity logs for module

# Student Management
GET    /api/students                       - List students (with filters/sorting/pagination)
POST   /api/students/import                - CSV bulk import
POST   /api/students/bulk-action           - Bulk operations (activate/deactivate/reset/archive)
DELETE /api/students/{userId}              - Reset student submission
PATCH  /api/students/{userId}/toggle-active - Toggle active/inactive status
GET    /api/students/export                 - Export students to CSV
GET    /api/students/archive               - List archived students
POST   /api/students/{userId}/restore      - Restore archived student
GET    /api/students/{userId}/compatibility - Check returning student compatibility
POST   /api/students/{userId}/preferences  - Admin override student preferences
POST   /api/students/reset-submissions     - Bulk reset submissions (all or by track)
GET    /api/students/{userId}/activity-logs - Get activity logs for student
PATCH  /api/students/{userId}/profile      - Update student profile (NEW)
POST   /api/students/manual                 - Manual student import (NEW)
POST   /api/students/{userId}/open-form    - Open form for single student (NEW)
POST   /api/students/{userId}/close-form   - Close form for single student (NEW)
POST   /api/students/open-form-bulk         - Open form for multiple students (NEW)
POST   /api/students/close-form-bulk        - Close form for multiple students (NEW)

# Statistics & Analytics
GET    /api/statistics/overview            - Dashboard statistics
GET    /api/statistics/yoy-comparison     - Year-over-Year comparison (3 years)
GET    /api/analytics/enrollment-status    - Get/set enrollment status + deadline
PUT    /api/analytics/enrollment-status    - Update enrollment status + deadline
GET    /api/analytics/missing-submissions  - Students who haven't submitted
GET    /api/analytics/low-enrollment       - Tracks/modules below minimum
GET    /api/analytics/tracks/{id}/students - Students for a specific track
GET    /api/analytics/modules/{id}/students - Students for a specific module
POST   /api/analytics/send-deadline-reminder - Send deadline reminder to students

# Track/Module Archive & Restore (NEW)
GET    /api/tracks/archived              - List archived/trashed tracks
POST   /api/tracks/{id}/restore         - Restore a trashed track
GET    /api/modules/archived             - List archived/trashed modules
POST   /api/modules/{id}/restore        - Restore a trashed module

# Admin & Staff Management (Super Admins Only)
GET    /api/admin/system-admins                   - List admins and staff
POST   /api/admin/system-admins                   - Add admin or staff (body: role=ADMIN|STAFF)
DELETE /api/admin/system-admins/{id}              - Remove admin or staff

# Form Configuration
GET    /api/admin/form-config/status           - Get form status (open/closed)
PUT    /api/admin/form-config/status           - Toggle form open/close
GET    /api/admin/form-config/all-tracks       - Get all track configs (includes selection_rules)
GET    /api/admin/form-config/tracks/{id}      - Get single track config
PUT    /api/admin/form-config/tracks/{id}/draft     - Save draft (modules + min_required)
POST   /api/admin/form-config/tracks/{id}/publish   - Publish draft
DELETE /api/admin/form-config/tracks/{id}/draft    - Discard draft
GET    /api/admin/form-config/validate-for-open    - Validate before opening form
GET    /api/admin/form-config/common-modules       - Get common modules
PUT    /api/admin/form-config/common-modules/{id}  - Update common module
PUT    /api/admin/form-config/tracks/{id}/selection-rule - Update mandatory module count

# Curriculum Planner
GET    /api/admin/curriculum/plan     - Get curriculum plan (year-specific)
PUT    /api/admin/curriculum/plan      - Update curriculum drafts
POST   /api/admin/curriculum/validate - Validate curriculum plan

# Academic Year Management
GET    /api/admin/academic-years           - List all academic years
POST   /api/admin/academic-years           - Create new year
GET    /api/admin/academic-years/{id}      - Get year details
PUT    /api/admin/academic-years/{id}      - Update year
DELETE /api/admin/academic-years/{id}      - Delete year
PATCH /api/admin/academic-years/{id}/make-current - Rollover to new year

# Notes (Polymorphic)
GET    /api/notes                          - List notes (with filters)
GET    /api/notes/categories               - Get categories
GET    /api/notes/tags                     - Get tags
GET    /api/notes/{entityType}/{entityId}  - Notes for specific entity
POST   /api/notes                          - Create note
PUT    /api/notes/{noteId}                 - Update note
DELETE /api/notes/{noteId}                 - Delete note

# Activity Logs
GET    /api/activity-logs                  - List all logs (with filters)
GET    /api/activity-logs/actions           - Get available actions for filtering

# Email System
GET    /api/admin/emails/templates         - List email templates
PUT    /api/admin/emails/templates/{id}     - Update template
GET    /api/admin/emails/logs               - List sent emails (paginated)
POST   /api/admin/emails/send-bulk          - Send bulk emails
POST   /api/admin/emails/send-test          - Send test email
POST   /api/admin/emails/preview            - Preview template
GET    /api/admin/emails/students           - Get students for email targeting
```

#### Student Routes (Sanctum Protected)
```
GET    /api/student/me                     - Current student profile
GET    /api/student/tracks                 - Get available tracks
GET    /api/student/preferences             - Get own preferences
POST   /api/student/preferences             - Save draft preferences
DELETE /api/student/preferences             - Delete own preferences
GET    /api/student/common-modules          - Get common modules
```

#### Authentication Routes
```
GET    /api/auth/google/redirect            - Initiate Google OAuth
GET    /api/auth/google/callback             - Handle OAuth callback
POST   /api/auth/logout                      - Logout
GET    /api/user                             - Get current authenticated user
GET    /api/hello                            - Health check (public)
```

### Response Format

**Success**:
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation successful"
}
```

**Error**:
```json
{
  "success": false,
  "message": "Error description",
  "errors": {
    "field": ["Validation error message"]
  }
}
```

**Warning** (for deletion confirmations):
```json
{
  "requires_confirmation": true,
  "message": "Warning message",
  "affected_tracks": [...],
  "is_form_open": true
}
```

### Filtering & Sorting

**Query Parameters**:
- `search={term}` - Search across relevant fields
- `role={admin|student}` - Filter by role
- `status={active|inactive|submitted|draft}` - Filter by status
- `sort={field}` - Sort by field
- `direction={asc|desc}` - Sort direction

---

## Security & Authentication

### Laravel Sanctum
- SPA authentication with HTTP-only cookies
- Token-based API authentication
- CSRF protection

### Google OAuth Integration
- **Provider**: Laravel Socialite with Google driver
- **Flow**: OAuth 2.0 Authorization Code Grant
- **Routes**:
  - `GET /api/auth/google/redirect` - Initiates OAuth flow
  - `GET /api/auth/google/callback` - Handles Google response
  - `POST /api/auth/logout` - Revokes token

### Authorization Logic (Google OAuth)

| Email Source | Role | Status | Description |
|--------------|------|--------|-------------|
| `GOOGLE_ADMIN_EMAILS` env var | SUPER_ADMIN | ACTIVE | Pre-configured super admin emails |
| DB: ADMIN or SUPER_ADMIN | (unchanged) | ACTIVE | Promoted via Settings by super admin |
| DB: STAFF | STAFF | ACTIVE | Promoted via Settings by super admin |
| `intake_students` table | STUDENT | ACTIVE | Pre-registered student emails |
| Neither | — | — | Blocked (not_registered) |

### Role-Based Access Control (RBAC)
- **Roles**: `STUDENT` | `STAFF` | `ADMIN` | `SUPER_ADMIN`
- **Access**:
  - **SUPER_ADMIN**: All actions including system admin/staff management (Settings)
  - **ADMIN**: Read/write for tracks, modules, students, form config, etc. Cannot manage admins/staff
  - **STAFF**: Read-only (GET). No POST/PUT/PATCH/DELETE
  - **STUDENT**: Student routes only (own preferences)
- **Middleware**:
  - `auth:sanctum` for authentication
  - `adminArea` for admin routes (Staff read, Admin+ read-write)
  - `superAdmin` for system-admins routes (add/remove admins and staff)
  - `activeStudent` blocks inactive/archived students
- **Authorization**: Controllers and middleware enforce role checks

### Student Isolation
- Students can only view/edit their own preferences
- Admin area requires STAFF, ADMIN, or SUPER_ADMIN

### Data Validation
- **Request Validation**: Laravel Form Requests
- **Unique Constraints**: Database level (e.g., track codes, module codes)
- **Business Rules**: Enforced in controllers (e.g., min_required modules)

### Security Features
- Password hashing (bcrypt)
- SQL injection prevention (Eloquent ORM)
- XSS prevention (React escapes by default)
- CORS configuration
- Rate limiting (Laravel)
- SSL verification bypass only in local environment

---

## Data Flow

### Admin Workflow: Form Configuration

```
1. Admin opens Form Config tab
   ↓
2. Frontend: GET /api/admin/form-config/all-tracks
   ← Backend returns: tracks with active + draft configs + selection_rules
   ↓
3. Admin modifies track config:
   - Add/remove modules (checkboxes)
   - Set semester (via drag-drop or direct edit)
   - Set mandatory module count (dropdown)
   ↓
4. Frontend: PUT /api/admin/form-config/tracks/{id}/draft
   → Backend: Saves to draft_configuration JSON + validates min_required
   ← Success response
   ↓
5. Admin clicks "Save Draft" or "Publish"
   ...
```

### Admin Workflow: Curriculum Planner

```
1. Admin opens Curriculum Planner tab
   ↓
2. Frontend: GET /api/admin/curriculum/plan?year_id=X
   ← Backend returns: modules with assignments per track
   - Published state as base
   - Draft changes overlaid
   - is_historical flag for past years
   ↓
3. Admin drags modules to semesters
   ↓
4. Frontend: PUT /api/admin/curriculum/plan
   → Backend: Saves draft_configuration for each track
   ↓
5. Changes reflect in Form Configuration (draft mode)
```

### Student Workflow: Track Selection

```
1. Student logs in with email
   ↓
2. Frontend: POST /api/login
   ← Backend returns Sanctum token
   ↓
3. Frontend: GET /api/student/tracks
   ← Backend returns available tracks + modules (only if form is open)
   ↓
4. Student ranks tracks (1st choice, 2nd choice, etc.)
   Student selects optional modules per track
   ↓
5. Frontend: POST /api/student/preferences (draft mode)
   → Backend: Saves to student_track_preferences (status='draft')
   ← Success
   ↓
6. Student reviews and clicks "Submit"
   ↓
7. Frontend: POST /api/student/preferences/submit
   → Backend:
     - Validates selections (min_required modules)
     - Updates status='submitted', submitted_at=now()
   ← Success
   ↓
8. Student sees confirmation, cannot edit anymore
```

---

## Design Decisions

### 1. Draft/Publish Workflow

**Problem**: Admins need to modify track configurations without affecting students mid-selection.

**Solution**: 
- Store draft changes in `draft_configuration` JSON column
- Separate "active" (pivot table) and "draft" (JSON) configurations
- Explicit "Publish" action to promote draft → active
- "Discard" action to revert to published state

**Benefits**:
- Safe experimentation
- Atomic updates (all-or-nothing)
- Clear distinction between working copy and live config

### 2. Polymorphic Notes & Activity Logs

**Problem**: Need to attach notes and track activity for multiple entity types (Track, Module, Student, General).

**Solution**: Laravel polymorphic relationships using `loggable_type` and `loggable_id`.

**Benefits**:
- Single notes/logs table
- Unified API
- Flexible entity associations

### 3. TanStack React Query for State Management

**Problem**: Complex server state with frequent updates, cache invalidation, and optimistic updates.

**Solution**: Use React Query instead of Redux/Context for server state.

**Benefits**:
- Automatic caching & background refetching
- Declarative data fetching
- Built-in loading/error states
- Simple cache invalidation (`invalidateQueries`)

### 4. Soft Deletes for Tracks & Modules

**Decision**: Use Laravel SoftDeletes for Track and Module models.

**Implementation**:
- Both `Track` and `Module` models use `SoftDeletes` trait
- Deleted entities are hidden from UI but preserved in database
- Deletion warnings still shown when form is open (additional safeguard)

**Rationale**:
- Preserves historical data (archived students, activity logs still reference entities)
- Can recover accidentally deleted tracks/modules
- Activity logs provide full audit trail
- Works alongside `is_active` flag for visibility control

### 5. ULID Primary Keys for Users

**Why ULID instead of auto-increment?**
- Globally unique (important for distributed systems)
- Time-sortable
- URL-safe
- Better for security (no predictable IDs)

### 6. CSS Variables & Theme System

**Decision**: Custom CSS with CSS Variables for comprehensive theming support.

**Rationale**:
- CSS Variables for all colors, spacing, and visual properties
- Easy theming support (light/dark mode)
- Font size scaling (accessibility)
- High contrast mode for accessibility
- Reduced motion support for accessibility
- Centralized theme configuration in `theme-variables.css`

**CSS Architecture**:
- `theme-variables.css`: All CSS custom properties (variables)
- `styles.css`: Component styles using CSS variables
- Theme Context: React context for managing user preferences

**Theme Variables**:
- Background colors (4 levels)
- Border colors
- Text colors (primary, secondary, muted, dark)
- Accent & brand colors
- Status colors (success, danger, warning, info)
- Component-specific colors (card, header, input)
- Shadows
- Spacing

**Theme Features**:
- Light/Dark mode toggle
- Font size scaling (small, medium, large, x-large)
- High contrast mode
- Reduced motion support
- System preference detection

### 7. Monorepo Structure

**Decision**: Single repo with `/frontend` and `/backend` subdirectories.

**Benefits**:
- Synchronized versioning
- Atomic commits across frontend + backend
- Easier local development
- Conventional commits apply to both

### 8. Enrollment Form Open/Close

**Design**: Global system configuration (`enrollment_status` = 'open' | 'closed').

**Validation on Open**:
- Ensure all tracks have enough optional modules
- Prevent opening if configuration is invalid

**Effects When Open**:
- Students can access selection UI
- Deletion warnings triggered for admins
- Track/module updates show warnings

### 9. Activity Logging Strategy

**What is Logged**:
- All CRUD operations on Tracks, Modules, Students
- Form configuration operations (publish, draft update, discard)
- Form open/close events (critical!)
- Common module updates

**Metadata**:
- Old/new values for updates
- Affected entities
- Admin performing action

**Display**:
- Unified Activity tab
- Filterable by entity type, action, date range
- Detailed view per entry

### 10. Warning System for Deletions/Updates

**Context**: Admin tries to delete track/module or modify configuration while form is open.

**Flow**:
1. Backend detects risky operation (form=open + track/module active)
2. Returns `{ requires_confirmation: true, message: "..." }`
3. Frontend shows confirmation dialog
4. If confirmed, frontend retries with `?confirm=true`
5. Backend proceeds

**Benefits**:
- Prevents accidental data loss
- Transparent to user (clear warning message)
- Doesn't block legitimate use cases

### 11. Returning Students & Partial Enrollment

**Decision**: Special handling for returning students who need to retake specific modules.

**Features**:
- **Compatibility Check**: Shows which old selections exist in current year curriculum
- **Admin Override**: Direct track/module assignment without student input
- **Partial Enrollment**: Student active but with admin-assigned modules only
- **Validation Bypass**: Partial enrollments skip core module requirements and minimum optional count
- **Smart Track Swap**: Preserves module history when switching between tracks

**Implementation**:
- `intake_students.is_partial_enrollment` flag
- `ReturningStudentModal.jsx` for admin overrides
- Separate payload for primary/secondary module IDs

### 12. Email System

**Decision**: Template-based email system with logging and bulk sending.

**Features**:
- **Templates**: Pre-defined email templates with placeholders (`{{student_name}}`, etc.)
- **Bulk Sending**: Send to multiple students with filters
- **Email Logging**: All sent emails logged for audit trail
- **Preview**: Preview templates before sending

**Templates (Seeded)**:
- `form_opened` - Enrollment form opened notification
- `form_closed` - Enrollment form closed notification
- `submission_reset` - Submission reset notification
- `deadline_reminder` - Deadline reminder
- `custom` - Custom message template

### 13. Settings & Accessibility

**Decision**: User-customizable appearance and accessibility settings.

**Features**:
- **Theme Selection**: Light, Dark, or System (auto-detect)
- **Font Size Scaling**: Small, Medium, Large, X-Large
- **High Contrast Mode**: Enhanced visibility for users with visual impairments
- **Reduced Motion**: Minimizes animations for users sensitive to motion
- **Admin Management**: UI for managing system administrators (Super Admins)

**Implementation**:
- `ThemeContext.jsx`: React context managing all theme settings
- `SettingsTab.jsx`: Settings UI component
- Settings persisted to localStorage
- CSS variables update dynamically based on settings

**Admin & Staff Management** (Super Admins only):
- Super Admins (configured via `GOOGLE_ADMIN_EMAILS` env var) cannot be removed
- Admins and Staff can be added/removed via Settings UI (role: Admin or Staff)
- Staff has read-only access; Admin has read-write (except admin management)

### 14. Year-over-Year (YoY) Comparison

**Decision**: Historical trend analysis for enrollment data.

**Features**:
- **3-Year Comparison**: Compare current year with 2 previous years
- **Metrics Tracked**:
  - Total enrollments per year
  - Completion rates (submitted vs draft)
  - Track distribution trends
  - Module distribution trends
  - Primary track submission rates

**Implementation**:
- Backend: `StatisticsController::yoyComparison()` method
- Frontend: `YoyComparisonView` component in StatisticsTab
- API: `GET /api/statistics/yoy-comparison?base_year_id=optional`
- Returns data sorted chronologically (oldest to newest) for charting

**Data Calculation**:
- Aggregates enrollment counts by year
- Calculates completion rates based on:
  - Active students with primary track submitted
  - Modules submitted
  - Draft presence (any draft = incomplete)

### 15. Enrollment Deadlines & Auto Open/Close

**Decision**: Automated enrollment form management with deadlines.

**Features**:
- **Deadline Setting**: Admin sets enrollment deadline per academic year
- **Auto Open**: Form can auto-open on academic year start date
- **Auto Close**: Form auto-closes on deadline
- **Deadline Reminders**: Automated email notifications to unsubmitted students
- **Bulk Reminders**: Admin can manually trigger reminder emails

**Implementation**:
- `academic_years.enrollment_deadline` field
- `academic_years.enrollment_deadline_notified` flag
- Scheduled task: `php artisan enrollment:auto-transition` (runs on each request via service)
- Email template: `deadline_reminder`

**Admin Workflow**:
1. Set enrollment deadline in Academic Year Management or Analytics
2. Optionally enable auto-open/auto-close
3. Monitor unsubmitted students via Analytics tab
4. Send bulk reminders as needed

### 16. Curriculum Planner Enhancements

**Decision**: Visual curriculum planning with track-specific views and credit tracking.

**Features**:
- **Visual Grid**: Track rows × semester columns display
- **Drag-and-Drop**: Move modules between semesters
- **Credit Tracking**: Real-time credit totals per track/semester
- **Mandatory/Extra**: Categorize modules as mandatory (required) or extra (optional)
- **Historical View**: View past year curricula via year selector
- **Draft Overlay**: Shows published state with draft changes
- **Cross-Track Sync**: Semester changes sync across all tracks

**Implementation**:
- Backend: `CurriculumController` with year-scoped data
- Frontend: `CurriculumPlannerTab.jsx` with grid layout
- API: `GET/PUT /api/admin/curriculum/plan`

### 17. Student Activity Logging

**Decision**: Detailed per-student activity tracking with filtering.

**Features**:
- **Per-Student Logs**: Activity specific to each student
- **Subtabs**: Filter by action type (submissions, changes, etc.)
- **Labels**: Student-specific labels for easy identification
- **Context**: Links to affected tracks/modules

**Implementation**:
- Backend: Activity logs with user_id scoping
- Frontend: `StudentActivityLogSection.jsx` with filters
- Integration: Accessible from StudentDetailsModal

### 18. Session Management

**Decision**: Extended session timeout with improved warning system.

**Features**:
- **5-Minute Warning**: Session warning dialog appears 5 minutes before expiry
- **Countdown Timer**: Visual countdown in warning dialog
- **Extend Session**: One-click session extension
- **Auto Logout**: Automatic logout after timeout

**Implementation**:
- Frontend: `SessionManager.jsx` and `useInactivityTimeout` hook
- Timeout: Configurable (default 30 minutes)
- Warning: 5 minutes before timeout

### 19. Toast Notifications

**Decision**: Global toast notification system for user feedback.

**Features**:
- **Toast Types**: success, error, warning, info
- **Auto-dismiss**: Configurable duration (default 4 seconds)
- **Click to Dismiss**: Users can click to dismiss
- **Context-based**: Available throughout the app via `useToast` hook

**Implementation**:
- `ToastContext.jsx` - React context for toast state
- `useToast()` hook - Access toast functions from any component
- CSS classes: `.toast`, `.toast-success`, `.toast-error`, `.toast-warning`, `.toast-info`

### 20. Mobile Responsive Design

**Decision**: Comprehensive mobile-first responsive design.

**Features**:
- **Media Queries**: Breakpoints at 480px, 768px, 1024px
- **Mobile Menu**: Hamburger menu with dropdown navigation
- **Responsive Tables**: Horizontal scroll on small screens
- **Hide/Show Classes**: `.hide-mobile`, `.show-mobile`
- **Touch-friendly**: Large tap targets, no hover-dependent features
- **Mobile Accordions**: Collapsible content sections

### 21. Selective Form Access (Per-Student Overrides)

**Decision**: Allow/block individual students from accessing the enrollment form regardless of global state.

**Features**:
- **Per-student Open**: Open form for specific students even when globally closed
- **Per-student Close**: Close form for specific students even when globally open
- **Bulk Operations**: Open/close form for multiple students at once
- **Override Priority**: `form_closed_until` takes precedence over global `selection_open`

**Implementation**:
- `FormAccessService.php`: Centralized logic for form access determination
- `intake_students.form_open_until`: Timestamp for per-student open override
- `intake_students.form_closed_until`: Timestamp for per-student close override
- `EnsureActiveStudent.php` middleware: Blocks inactive/archived students

**Use Cases**:
- Early access for specific students (e.g., students with accessibility needs)
- Block a student who should not submit (e.g., administrative hold)
- Gradual rollout to different student groups

### 22. Admin Preview Mode

**Decision**: Allow admins to preview the student experience without affecting real data.

**Features**:
- **Preview State Selector**: Dropdown to simulate different submission states
- **States Available**:
  - Not Started
  - In Progress (Draft)
  - Submitted (Editable)
  - Submitted (Locked)
- **Visual Only**: Actions disabled, demonstrates student UI
- **Exit Button**: Returns to admin view

**Implementation**:
- `StudentDashboard.jsx`: Contains PreviewStateSelector component
- Props: `previewMode`, `previewState`, `setPreviewState`
- Conditional rendering based on preview mode

**Use Cases**:
- Admin training and demos
- UX testing without test accounts
- Demonstrating student workflow to stakeholders

---

## Future Considerations

### Scalability
- Current architecture supports ~500 students
- For larger scale: Consider caching layer (Redis), database read replicas



---

## Appendix

### Key Files to Review

**Backend**:
- `routes/api.php` - All API routes (150+ lines)
- `database/seeders/ComprehensiveSeeder.php` - Sample data
- `app/Http/Controllers/FormConfigurationController.php` - Draft/publish logic
- `app/Http/Controllers/StudentPreferenceController.php` - Student selections
- `app/Http/Controllers/StudentController.php` - Student management, bulk actions, admin override
- `app/Http/Controllers/AcademicYearController.php` - Year management & rollover
- `app/Http/Controllers/EmailController.php` - Email system
- `app/Http/Middleware/EnsureUserIsAdmin.php` - Admin authorization

**Frontend**:
- `src/App.js` / `src/AppRoutes.jsx` - Main routing + API client setup
- `src/services/api.js` - All API functions
- `src/ui/components/FormConfigurationTab.jsx` - Complex admin UI
- `src/ui/components/StudentsTab.jsx` - Student management with filters
- `src/ui/components/ReturningStudentModal.jsx` - Admin override & partial enrollment
- `src/ui/components/AcademicYearManagement.jsx` - Year management UI
- `src/ui/components/EmailTab.jsx` - Email templates & bulk send
- `src/student/StudentDashboard.jsx` - Student selection UI
- `src/styles.css` - Design system

### Database Diagram

```
users (ULID) ──────────────────────────────┐
    │                                        ├── intake_students (year-specific)
    │                                        │   └── academic_years
    │
    ├── student_track_preferences (year_id) │
    │   └── student_module_preferences      │
    │                                        │
    └── notes (polymorphic)                 │
    └── activity_logs (polymorphic)         │

tracks ────────────────────────────────────┼── track_modules (pivot, year_id)
    │                                        │   └── modules
    │                                        │       └── module_types
    │                                        │
    ├── track_selection_rules (year_id)    │
    └── notes (polymorphic)                 │
    └── activity_logs (polymorphic)         │

academic_years ─────────────────────────────┤
    ├── intake_students (year-specific)    │
    ├── track_modules (year-scoped)        │
    ├── track_selection_rules (year-scoped)│
    └── student preferences (year_id)       │

email_templates ────────────────────────────┤
    └── email_logs (audit trail)            │

system_configuration (key-value store)
```

---

**Document Version**: 1.9
**Last Updated**: 2026-02-23
**Maintained By**: Group 6 Development Team

