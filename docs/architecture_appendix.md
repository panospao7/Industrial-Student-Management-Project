# Architecture Documentation - Appendix

## APPENDIX A: Complete API Routes Reference

### Route Organization (api.php - 150 lines)

#### 1. Authentication Routes (Google OAuth)
```php
// OAuth flow (requires session)
GET  /api/auth/google/redirect    // Initiates Google OAuth flow
GET  /api/auth/google/callback    // Handles Google response, creates/updates user

// Authenticated routes
POST /api/auth/logout             // Logout, revokes token
GET  /api/user                    // Get current authenticated user
```

#### 2. Public Routes (No Authentication Required)
```php
GET  /api/hello  // Health check - returns JSON "Hello from the Backend!"
```

#### 2. Track Management (Resource Controller)
```php
GET    /api/tracks           // List all tracks
POST   /api/tracks           // Create track
GET    /api/tracks/{id}      // Get track details
PUT    /api/tracks/{id}      // Update track
DELETE /api/tracks/{id}      // Delete track
```

#### 3. Module Management
```php
GET    /api/modules                       // List modules (?excludeCommon=true)
POST   /api/modules                       // Create module
PUT    /api/modules/{moduleId}            // Update module
DELETE /api/modules/{module}              // Delete module
GET    /api/modules/archived             // List archived modules (NEW)
POST   /api/modules/{id}/restore          // Restore trashed module (NEW)
GET    /api/tracks/{track}/modules        // Get modules for a track
```

#### 3b. Track Management - Archive & Restore (NEW)
```php
GET    /api/tracks/archived              // List archived tracks
POST   /api/tracks/{id}/restore          // Restore trashed track
```

#### 4. Statistics & Analytics
```php
GET /api/statistics/overview              // Dashboard stats
GET /api/statistics/yoy-comparison        // Year-over-Year comparison (?base_year_id=optional)
GET /api/analytics/enrollment-status      // Get form open/closed status + deadline (?debug=1 for debug info)
PUT /api/analytics/enrollment-status      // Update enrollment status + deadline
GET /api/analytics/missing-submissions    // Students who haven't submitted
GET /api/analytics/low-enrollment         // Tracks with low enrollment
GET /api/analytics/tracks/{id}/students   // Students for a track
GET /api/analytics/modules/{id}/students  // Students for a module
POST /api/analytics/send-deadline-reminders // Send deadline reminder emails
```

**YoY Comparison Endpoint Details**:
- Returns data for base year + 2 preceding years
- Includes: total enrollments, completion rates, track distribution, module distribution
- Query param: `base_year_id` (optional, defaults to current year)

#### 5. Form Configuration (Admin Only)
```php
// Status Management
GET  /api/admin/form-config/status        // Get form status (open/closed)
PUT  /api/admin/form-config/status        // Toggle form open/close

// Track Configuration
GET  /api/admin/form-config/all-tracks    // Get all track configs (includes selection_rules)
GET  /api/admin/form-config/tracks/{id}   // Get single track config

// Draft/Publish Workflow
PUT    /api/admin/form-config/tracks/{id}/draft    // Save draft (modules + min_required)
POST   /api/admin/form-config/tracks/{id}/publish  // Publish draft → active
DELETE /api/admin/form-config/tracks/{id}/draft    // Discard draft

// Selection Rules (NEW)
PUT    /api/admin/form-config/tracks/{id}/selection-rule // Update mandatory module count

// Common Modules
GET /api/admin/form-config/common-modules          // List common modules
PUT /api/admin/form-config/common-modules/{id}     // Update common module

// Validation
GET /api/admin/form-config/validate-for-open       // Validate before opening form
```

#### 5b. Curriculum Planner (Admin Only) - NEW
```php
GET  /api/admin/curriculum/plan    // Get curriculum plan (?year_id=optional)
PUT  /api/admin/curriculum/plan    // Update curriculum drafts (track_drafts)
POST /api/admin/curriculum/validate // Validate curriculum plan
```

**Curriculum Planner Features**:
- Drag-and-drop semester assignment for modules
- Year selection for historical snapshots
- Draft overlay: published state + draft changes
- Cross-track semester sync when drafts exist

#### 5a. Academic Year Management (Admin)
```php
GET    /api/admin/academic-years              // List all academic years
POST   /api/admin/academic-years              // Create new year (clones curriculum from previous)
GET    /api/admin/academic-years/{id}         // Get year details
PUT    /api/admin/academic-years/{id}         // Update year settings
DELETE /api/admin/academic-years/{id}         // Delete year (not current)
PATCH  /api/admin/academic-years/{id}/make-current  // Rollover: switch current year
```

**Rollover Behavior** (`make-current`):
- Archives students from old year (`archived_at` timestamp)
- Closes enrollment form for old year
- Clones `track_modules` and `track_selection_rules` to new year
- Resets `is_selectable` → false for all modules

#### 6. Student Preferences (Protected: auth:sanctum)
```php
GET    /api/student/me                  // Current student profile
GET    /api/student/tracks             // Get available tracks
GET    /api/student/preferences        // Get own preferences
POST   /api/student/preferences        // Save draft preferences
DELETE /api/student/preferences        // Delete own preferences
GET    /api/student/common-modules    // Get common modules
```

#### 7. Student Management (Admin)
```php
GET    /api/students                      // List students (with filters)
DELETE /api/students/{userId}             // Delete student
PATCH  /api/students/{userId}/toggle-active  // Toggle active/inactive
POST   /api/students/import               // CSV bulk import
POST   /api/students/manual               // Manual single student import (NEW)
POST   /api/students/bulk-action          // Bulk operations
GET    /api/students/export               // Export students
GET    /api/students/archive              // List archived students
POST   /api/students/{userId}/restore     // Restore from archive
POST   /api/students/reset-submissions    // Bulk reset submissions (scope: all|track)
PATCH  /api/students/{userId}/profile     // Update student profile (NEW)

// Selective Form Access (NEW)
POST   /api/students/{userId}/open-form    // Open form for single student (until optional)
POST   /api/students/{userId}/close-form   // Close form for single student
POST   /api/students/open-form-bulk         // Open form for multiple students
POST   /api/students/close-form-bulk        // Close form for multiple students

// Returning Students Feature
GET    /api/students/{userId}/compatibility   // Check archived student's selections vs current year
POST   /api/students/{userId}/preferences     // Admin override: assign track/modules for returning student
```

#### 8. Activity Logs
```php
GET /api/activity-logs                    // List all logs (with filters)
GET /api/activity-logs/actions            // Get available actions for filtering
GET /api/students/{id}/activity-logs      // Logs for a student
GET /api/tracks/{id}/activity-logs        // Logs for a track
GET /api/modules/{id}/activity-logs       // Logs for a module
```

#### 9. Notes (Universal/Polymorphic)
```php
GET    /api/notes                        // List notes (with filters)
GET    /api/notes/categories             // Get categories
GET    /api/notes/tags                   // Get tags
GET    /api/notes/{entityType}/{entityId}  // Notes for specific entity
POST   /api/notes                        // Create note
PUT    /api/notes/{noteId}               // Update note
DELETE /api/notes/{noteId}               // Delete note (creator only)
```

#### 10. Legacy Student Notes Routes (Backward Compatibility)
```php
GET    /api/students/{userId}/notes       // → routes to polymorphic
POST   /api/students/{userId}/notes       // → routes to polymorphic
PUT    /api/students/{userId}/notes/{id}  // → routes to polymorphic
DELETE /api/students/{userId}/notes/{id}  // → routes to polymorphic
```

#### 11. Email Management (Admin)
```php
// Template Management
GET /api/admin/emails/templates              // List all email templates
PUT /api/admin/emails/templates/{id}         // Update template (subject, body, is_active)

// Email Logs
GET /api/admin/emails/logs                   // List sent emails (paginated, with filters)

// Sending
POST /api/admin/emails/send-bulk             // Send bulk emails to selected students
POST /api/admin/emails/send-test             // Send test email to specified address
POST /api/admin/emails/preview               // Preview template with sample placeholders

// Recipients
GET /api/admin/emails/students               // Get students for email targeting
                                             // ?status=ACTIVE|INACTIVE|all
                                             // ?submission_status=submitted|not_submitted
                                             // ?search={term}
```

**Email Templates (Seeded)**:
- `form_opened` - Notification when enrollment form opens
- `form_closed` - Notification when enrollment form closes  
- `submission_reset` - Notification when a student's submission is reset
- `deadline_reminder` - Reminder before submission deadline
- `custom` - Custom message template

**Placeholders**: `{{student_name}}`, `{{student_email}}`, `{{deadline_date}}`, `{{custom_message}}`


### Route Patterns

**Query Parameters**:
- `?excludeCommon=true` - Exclude COMMON_ALL modules
- `?search={term}` - Search filter
- `?role={admin|student}` - Filter by role
- `?status={active|inactive|submitted|draft}` - Filter by status
- `?sort={field}&direction={asc|desc}` - Sorting
- `?confirm=true` - Confirm dangerous operations (deletion, updates)

**Authentication**:
- Most routes assume authentication (no explicit middleware in api.php)
- Student preference routes explicitly use `auth:sanctum` middleware
- `/api/hello` is public

---

## APPENDIX B: Database Seeder Details

### ComprehensiveSeeder (477 lines)

**Purpose**: Seeds realistic development/test data for the entire system.

#### Seeded Data Summary

**Tracks (3)**:
1. **Web Technologies (WT)** - #3b82f6 (Blue)
   - Core modules: 3 (Software Engineering, Web Development, Cloud Computing)
   - Optional modules: 6 (min_required: 2)
   
2. **AI and Data Science (AIDS)** - #8b5cf6 (Purple)
   - Core modules: 3 (Software Engineering, Machine Learning, Data Analytics)
   - Optional modules: 8 (min_required: 2)

3. **Business Informatics (BI)** - #10b981 (Green)
   - Core modules: 3 (Software Engineering, Business Process Management, Enterprise Systems)
   - Optional modules: 6 (min_required: 1)

**Modules (30)**:
- **Credits**: 10 or 15 credits per module
- **Semesters**: SEMESTER_1, SEMESTER_2, FLEXIBLE, FULL_YEAR
- **Min Capacity**: 5 students per module
- **Examples**:
  - CSY230301: Software Engineering (10 credits, Semester 1)
  - CSY230305: Machine Learning (15 credits, Semester 2)
  - CSY230329: Research Methods (10 credits, Full Year) - COMMON_ALL
  - CSY230330: Professional Development (10 credits, Full Year) - COMMON_ALL

**Common Modules (2)** - Assigned to all tracks:
- Research Methods (FULL_YEAR)
- Professional Development (FULL_YEAR)

**Students (10)**:
- Ethan Smith (`ethan.smith@york.cityofyork.ac`)
- Emma Johnson, Michael Brown, Sophia Davis, James Wilson
- Olivia Martinez, William Anderson, Ava Taylor, Benjamin Thomas, Isabella Jackson
- **All students have**:
  - `status`: ACTIVE
  - `role`: STUDENT
  - Completed enrollment (tracks + modules submitted)
  - Realistic timestamps (invited 20-30 days ago, enrolled 1-10 days ago)

**Student Preferences (Realistic)**:
- Each student selects 2 tracks (primary + secondary)
- Random track assignment
- Module selections respect track min_required rules
- **Status**: All submitted (not drafts)
- **Module categories**: mandatory + extra selections

**Academic Year**:
- 2025/2026 (current)
- Start: 2025-09-01, End: 2026-06-30
- `selection_open`: true
- `allow_secondary_track`: true

**Admin User**:
- Email: `admin@york.cityofyork.ac`
- Name: Admin User
- Role: ADMIN

#### Seeder Logic Highlights

```php
// Module type handling
$coreTypeId = DB::table('module_types')->where('type_name', 'CORE')->value('type_id');
$optionalTypeId = DB::table('module_types')->where('type_name', 'OPTIONAL')->value('type_id');
$commonTypeId = DB::table('module_types')->where('type_name', 'COMMON_ALL')->value('type_id');

// Track-module linking with pivot data
private function attachModule(int $trackId, int $moduleId, int $moduleTypeId, int $displayOrder)
{
    DB::table('track_modules')->updateOrInsert(
        ['track_id' => $trackId, 'module_id' => $moduleId],
        ['module_type_id' => $moduleTypeId, 'display_order' => $displayOrder]
    );
}

// Smart module selection for students
private function getOptionalModuleIdsForTrack(...) {
    // Excludes COMMON_ALL modules from optional selections
    // Orders by display_order
    // Returns only active modules
}
```

**Use Cases**:
- `php artisan db:seed --class=ComprehensiveSeeder` - Run standalone
- `php artisan migrate:fresh --seed` - Full reset with seeding

---

## APPENDIX C: Test Coverage

### Test Files (16 in tests/Feature/)

| File | Description |
|------|-------------|
| `AcademicYearConnectivityTest.php` | Year relationships |
| `AcademicYearDataIntegrityTest.php` | Data integrity |
| `AcademicYearTest.php` | Academic year CRUD, make-current |
| `AdminManagementTest.php` | Admin management (add/remove admins) |
| `AdminOverridePreferencesTest.php` | Admin manual overrides |
| `EmailSystemTest.php` | Email templates, sending, logs |
| `ExampleTest.php` | Basic application tests |
| `FormConfigurationTest.php` | Draft/publish workflow |
| `GeneralControllerCoverageTest.php` | Coverage for smaller endpoints |
| `PartialEnrollmentTest.php` | Returning students |
| `ReturningStudentsTest.php` | Archive/restore |
| `RolloverTest.php` | Year transitions |
| `StudentImportTest.php` | CSV import |
| `StudentLifecycleTest.php` | Activate/deactivate, archive/restore |
| `TrackApiTest.php` | Track/module CRUD, filtering |
| `YearTiedCurriculumTest.php` | Curriculum per year |
| `FormConfigurationSelectionRulesTest.php` | Selection rules (mandatory/extra) | (NEW)
| `CurriculumPlannerTest.php` | Curriculum planner API | (NEW)
| `SelectiveFormOpenTest.php` | Per-student form access overrides (33 tests) | (NEW)
| `ActiveStudentAccessTest.php` | Active/archived student middleware (17 tests) | (NEW)

### Frontend Unit Tests (Jest)

**Location**: `frontend/src/`

| File | Scope |
|------|-------|
| `services/api.test.js` | API service layer, auth headers, response handling |
| `utils/transformers.test.js` | Data transformers, semester mapping, color mapping |
| `utils/constants.test.jsx` | API URL constants |
| `hooks/useInactivityTimeout.test.js` | Session timeout hook |
| `context/ThemeContext.test.jsx` | Theme context and settings |
| `context/AcademicYearContext.test.jsx` | Academic year context |
| `components/SessionManager.test.jsx` | Session manager component |
| `ui/components/SettingsTab.test.jsx` | Settings tab component |
| `ui/components/Skeleton.test.jsx` | Skeleton loader component |
| `ui/components/Loader.test.jsx` | Loader component |
| `ui/components/GlobalLoadingIndicator.test.jsx` | Loading indicator |

**Running Frontend Tests**:
```bash
cd frontend
npm test                    # Run all tests
npm test -- --testPathPattern=api.test  # Run specific test
```

### Testing Conventions

**Database Strategy**: `RefreshDatabase` trait
- Fresh database for each test
- Migrations run automatically
- No test pollution

**Assertion Patterns**:
```php
$response->assertStatus(200);                  // HTTP status
$response->assertJsonStructure([...]);         // JSON shape
$this->assertDatabaseHas('table', ['key' => 'value']); // Database state
$this->assertNotNull($object);                 // Object existence
```

**Test Naming**: `test_{action}_{expected}`
- Example: `test_can_create_track_with_modules`

### Frontend E2E Tests (Playwright)

**Location**: `frontend/e2e/`

| File | Type | Scope |
|------|------|-------|
| `smoke.spec.ts` | Smoke | App boots, backend reachable, auth required |
| `api-integration.spec.ts` | API Integration | Full CRUD for tracks, modules, notes, form config |
| `modules.spec.ts` | Browser E2E | Module create/delete, draft/publish, search |
| `tracks.spec.ts` | Browser E2E | Track create/delete with module assignment |
| `integration.spec.ts` | Browser E2E | Cross-entity: module-track tag association |
| `enrollment.spec.ts` | Browser E2E | Student management, form config, CSV import |
| `academic-years.spec.ts` | Browser E2E | Academic year management |
| `deadline-override.spec.ts` | Browser E2E | Enrollment deadline and overrides |
| `student-enrollment.spec.ts` | Browser E2E | Student track/module selection |
| `api-students.spec.ts` | API Integration | Student CRUD operations |

**Running E2E Tests**:
```bash
cd frontend
npm run test:e2e           # Run all E2E tests (headless)
npm run test:e2e:ui        # Run with interactive UI
npx playwright test api-integration  # API integration only (fastest)
```

---

## APPENDIX D: Security & Middleware Configuration

### Authentication Middleware

**File**: `app/Http/Middleware/Authenticate.php` (18 lines)

```php
protected function redirectTo(Request $request): ?string
{
    return $request->expectsJson() ? null : route('login');
}
```

**Behavior**:
- If request expects JSON (API call) → returns `null` (no redirect, 401 error)
- Otherwise → redirects to login route

### Sanctum Configuration

**File**: `config/sanctum.php`

**Key Settings**:

```php
// Stateful domains (cookies-based auth)
'stateful' => explode(',', env('SANCTUM_STATEFUL_DOMAINS', 
    'localhost,localhost:3000,127.0.0.1,127.0.0.1:8000,::1'
)),

// Guards
'guard' => ['web'],

// Token expiration
'expiration' => null, // Never expires

// Middleware stack
'middleware' => [
    'authenticate_session' => AuthenticateSession::class,
    'encrypt_cookies' => EncryptCookies::class,
    'verify_csrf_token' => VerifyCsrfToken::class,
],
```

**Important**:
- **SPA Authentication**: Uses stateful cookies for localhost:3000 (React dev server)
- **CSRF Protection**: Enabled for stateful domains
- **Token Prefix**: None (can be set via `SANCTUM_TOKEN_PREFIX` env)

### CORS Configuration

**File**: `config/cors.php`

```php
'paths' => ['api/*', 'sanctum/csrf-cookie'],

'allowed_methods' => ['*'],  // All HTTP methods

'allowed_origins' => [
    'http://localhost:3000',                    // Local development
    'https://csd-tracks.york.citycollege.eu',  // Production
],

'allowed_headers' => ['*'],

'supports_credentials' => true,  // Important for cookies
```

**Security Notes**:
- **Credentials Support**: `true` allows cookies to be sent cross-origin
- **Specific Origins**: Only localhost:3000 and production domain allowed
- **Wildcard Headers**: All headers accepted (consider restricting in production)

### Middleware Stack

**Global Middleware** (app/Http/Kernel.php - not shown but standard Laravel):
1. `TrustProxies` - Handle load balancer headers
2. `PreventRequestsDuringMaintenance` - Maintenance mode
3. `TrimStrings` - Trim request inputs
4. `ValidateSignature` - Signed URL validation

**API Middleware** (applied to all `/api` routes):
1. `throttle:api` - Rate limiting (60 requests/minute by default)
2. `auth:sanctum` - Applied selectively (see routes)

**Sanctum-Specific**:
1. `EncryptCookies` - Encrypt session cookies
2. `VerifyCsrfToken` - CSRF protection for stateful requests
3. `AuthenticateSession` - Session-based auth validation

### Security Best Practices Implemented

1. **Password Hashing**: Laravel's bcrypt (automatic)
2. **SQL Injection Prevention**: Eloquent ORM + Parameter binding
3. **XSS Prevention**: React escapes output by default
4. **CSRF Tokens**: Sanctum CSRF protection for stateful requests
5. **CORS Whitelist**: Only allowed origins can make requests
6. **HTTPS**: Production uses HTTPS (csd-tracks.york.citycollege.eu)
7. **Rate Limiting**: API throttling (configurable)
8. **Token Validation**: Sanctum validates tokens on each request

### Authentication Flow

**Student Login (Token-Based)**:
```
1. POST /api/login { email, password }
2. Backend validates credentials
3. Returns Sanctum token
4. Frontend stores token in localStorage
5. All subsequent requests: Authorization: Bearer {token}
6. Backend validates token via Sanctum middleware
```

**Admin Login (Session-Based)**:
- Uses Laravel's built-in session authentication
- Cookies encrypted and CSRF-protected

### Authorization Strategy

**Role-Based Access Control** (RBAC):
- **Roles**: `STUDENT` | `STAFF` | `ADMIN` | `SUPER_ADMIN`
- **Middleware**:
  - `adminArea`: STAFF (read-only), ADMIN and SUPER_ADMIN (read-write)
  - `superAdmin`: SUPER_ADMIN or env-configured admins (system-admins routes only)
  - `activeStudent`: Blocks inactive/archived students; STAFF/ADMIN/SUPER_ADMIN bypass for preview

```php
// Example: controller check for admin actions
if (!in_array(auth()->user()->role, ['ADMIN', 'SUPER_ADMIN'], true)) {
    return response()->json(['error' => 'Unauthorized'], 403);
}
```

---

## APPENDIX E: Key Configuration Files

### Environment Variables (.env.example)

**Database**:
```
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=tracks_db
DB_USERNAME=root
DB_PASSWORD=
```

**Application**:
```
APP_NAME="Student Track Selection"
APP_ENV=local
APP_DEBUG=true
APP_URL=http://localhost:8000
```

**Sanctum Stateful Domains**:
```
SANCTUM_STATEFUL_DOMAINS=localhost:3000,127.0.0.1:3000
```

**Frontend (.env.development)**:
```
REACT_APP_API_BASE_URL=http://127.0.0.1:8000
```

### Database Configuration

**File**: `config/database.php` (not shown, standard Laravel)

**Key Settings**:
- **Connection**: MySQL
- **Charset**: utf8mb4
- **Collation**: utf8mb4_unicode_ci (supports emoji, international characters)
- **Strict Mode**: true (enforces SQL standards)

---

## APPENDIX F: Data Validation Rules

### Track Validation (TrackController::store)
```php
'track_name' => 'required|string|max:255',
'track_code' => 'required|string|max:10|unique:tracks,track_code',
'description' => 'nullable|string|max:500',
'color_hex' => 'required|string|regex:/^#[0-9A-F]{6}$/i',
'is_active' => 'boolean',
'coreModuleIds' => 'array',
'coreModuleIds.*' => 'exists:modules,module_id',
'optionalModuleIds' => 'array',
'optionalModuleIds.*' => 'exists:modules,module_id',
'optionalModulesMinRequired' => 'integer|min:0'
```

### Module Validation (ModuleController::store)
```php
'module_code' => 'required|string|max:20|unique:modules,module_code',
'module_name' => 'required|string|max:255',
'credits' => 'required|integer|min:1|max:30',
'semester' => 'required|in:SEMESTER_1,SEMESTER_2,FLEXIBLE,FULL_YEAR',
'is_active' => 'boolean',
```

### Student Preference Validation (StudentPreferenceController)
```php
// Track preferences
'tracks' => 'required|array|min:1|max:2',
'tracks.*.track_id' => 'required|exists:tracks,track_id',
'tracks.*.rank' => 'required|integer|min:1|max:2|distinct',

// Module preferences
'modules' => 'required|array',
'modules.*.track_id' => 'required|exists:tracks,track_id',
'modules.*.module_id' => 'required|exists:modules,module_id',
'modules.*.rank' => 'required|integer|min:1',
```

**Business Logic Validation**:
- Minimum required optional modules enforced (from `track_selection_rules`)
- No duplicate module selections
- Module belongs to selected track
- Track is active and open for selection

---

## APPENDIX G: Activity Log Implementation Details

### Entity Type Transformation

**Backend** (`ActivityLogController::simplifyEntityType()`):
- Transforms full class names to simple identifiers for frontend
- Mapping:
  - `App\Models\Track` → `track`
  - `App\Models\Module` → `module`
  - `App\Models\User` → `student`
  - `enrollment_form` → `enrollment_form` (unchanged)
  - `system` → `system` (deprecated, use `enrollment_form`)

### Contextual Entity Display (Frontend)

**Pattern**: Distinguish operations by context

| Entity Type | Action | Display |
|-------------|--------|---------|
| `track` | `created`, `updated`, `deleted` | **Track** |
| `track` | `published`, `draft_updated`, `draft_discarded` | **Track - Form** |
| `module` | `created`, `updated`, `deleted` | **Module** |
| `module` | `common_module_updated` | **Module - Form** |
| `enrollment_form` | `form_opened`, `form_closed` | **Enrollment Form** |
| `student` | any | **Student** |

**Implementation** (`ActivityTab.jsx::getEntityLabel()`):
```javascript
const formConfigActions = ['published', 'draft_updated', 'draft_discarded', 'common_module_updated'];
const isFormConfig = formConfigActions.includes(action);

// Returns "Track - Form" or "Track" based on action
return isFormConfig ? 'Track - Form' : 'Track';
```

### Activity Log Actions (Complete List)

**Form Configuration**:
- `form_opened` - Enrollment form opened
- `form_closed` - Enrollment form closed
- `published` - Track configuration published
- `draft_updated` - Track draft configuration updated
- `draft_discarded` - Track draft discarded
- `common_module_updated` - Common module updated

**Track/Module Management**:
- `created` - Entity created
- `updated` - Entity updated
- `deleted` - Entity deleted

**Student Management**:
- `activated` - Student activated
- `deactivated` - Student deactivated
- `archived` - Student archived
- `restored` - Student restored from archive
- `reset` - Student submission reset

**Notes**:
- `note_added` - Note attached to entity
- `note_updated` - Note modified
- `note_deleted` - Note removed

### Activity Logging Pattern

**Standard Usage**:
```php
ActivityLog::log(
    'enrollment_form',              // Entity type (simple name or full class)
    null,                           // Entity ID (null for global actions)
    'form_opened',                  // Action
    "Enrollment form opened",       // Human-readable description
    [                              // Metadata (optional)
        'old_status' => 'closed',
        'new_status' => 'open'
    ],
    auth()->id()                   // Performer user ID
);
```

**Bug Fix Notes**:

1. **2025-12-09**: `count()` error on null `draft_configuration` after publish
   - Solution: Save count before setting `draft_configuration = null`

2. **2025-12-10**: Activity log filtering not working for entity types
   - Problem: Backend searched for `'track'` but database contains `'App\Models\Track'`
   - Solution: Added `expandEntityType()` method to convert simple names → full class names before querying
   - Added contextual filter options: "Tracks - Form Config" and "Modules - Form Config"

3. **2025-12-10**: Undefined `$currentStatus` variable in `toggleFormStatus()`
   - Problem: Variable used in ActivityLog metadata but never defined
   - Solution: Added query to get current status before updating

4. **2025-12-10**: 500 error when toggling form status
   - Problem: `ActivityLog::log()` received `null` for `loggableId` but requires `string`
   - Solution: Changed `null` to empty string `''` for global form actions

5. **2025-12-10**: Added publish confirmation warning modal
   - Feature: Warning banner shown when publishing changes while form is open
   - Explains: Impact on students filling form, students with drafts, and submitted preferences

6. **2025-12-10**: Added bulk reset submissions feature
   - Feature: Reset all or track-specific student submissions to draft status
   - Endpoint: `POST /api/students/reset-submissions` with `scope` (all|track) and optional `track_id`
   - UI: "Submission Management" section in Form Configuration tab with confirmation modal

7. **2025-12-14**: Admin override incorrectly reassigning module categories
   - Problem: Submitting "Edit Enrollment" without changes turned preferred optionals into fallbacks
   - Cause: Frontend deduplicated shared modules; backend used complex sorting instead of category field
   - Solution: Frontend sends `primary_module_ids` and `secondary_module_ids` separately; backend uses `category` field for display

8. **2025-12-14**: Partial enrollment students couldn't select just 1 module
   - Problem: Validation required all core modules + minimum optionals even for partial enrollments
   - Solution: Skip all validation when `is_partial_enrollment: true`

9. **2025-12-14**: Archive page showed all modules as green (OPTIONAL)
   - Problem: Archive module display didn't use `category` field
   - Solution: Applied same category-based display logic as active students

10. **2025-12-10**: Google OAuth integration completed
    - Added: `GoogleAuthController.php` for OAuth 2.0 flow with Laravel Socialite
    - OAuth routes: `/api/auth/google/redirect`, `/api/auth/google/callback`
    - User creation: Creates/updates users based on email domain
    - Authorization: Admin emails configured via `GOOGLE_ADMIN_EMAILS` env var
    - Students matched against `intake_students` table, others get `PENDING` status
    - Frontend: `LoginPage.jsx` with Google Sign-In button, `AuthCallback.jsx` for token handling

11. **2025-12-10**: Student import bug fix
    - Problem: Newly imported students incorrectly assigned `PENDING` status
    - Solution: Explicitly set `status = 'ACTIVE'` during CSV import in `StudentController::import()`
    - Test: Updated `StudentImportTest.php` to verify ACTIVE status

12. **2025-12-10**: Student Dashboard enrollment status check
    - Added: Enrollment status check on dashboard load
    - If enrollment closed: Shows "Enrollment Closed" message with lock icon
    - API: `GET /api/analytics/enrollment-status` added to routes
    - Frontend: Logout button added to student header

13. **2025-12-10**: Merge conflict resolution (feat/student-form → develop)
    - Resolved conflicts in: `StudentDashboard.jsx`, `GoogleAuthController.php`, `LoginPage.jsx`, `services.php`, migration
    - Fixed: Track model pivot columns (removed `semester`, `is_selectable` that didn't exist in DB)
    - After running migrations: Added missing columns via `2025_12_05_133022_add_semester_and_availability_to_track_modules.php`

14. **2025-12-10**: GitHub Actions deployment fix
     - Problem: Frontend builds without production API URL, causing localhost references in production
     - Solution: Added `REACT_APP_API_BASE_URL` as GitHub secret, injected during build in `deploy-frontend.yml`

15. **2026-02-21**: Curriculum Planner Module Display Bug
     - Problem: When a track had any draft, only modules IN the draft were shown, hiding all published modules
     - Solution: Changed draft logic to overlay mode - draft changes apply ON TOP of published state
     
16. **2026-02-21**: Form Configuration Publish Deletion Bug
     - Problem: Publishing was DELETING modules not in draft (instead of just updating)
     - Solution: Removed dangerous delete logic - modules remain unless explicitly handled

17. **2026-02-21**: Selection Rules Moved to Form Configuration
     - Feature: Mandatory module count (min_required) now set via dropdown in Form Configuration tab
     - Validation: Prevents increasing mandatory count if students have submitted
     - Validation: Checks draft+published available optionals against min_required

---

## Academic Year API
- GET /api/admin/academic-years: List all years.
- POST /api/admin/academic-years: Create new year.
- PATCH /api/admin/academic-years/{id}/make-current: Switch active year.
- GET /api/admin/academic-years/{id}: Show details.
- PUT /api/admin/academic-years/{id}: Update.
- DELETE /api/admin/academic-years/{id}: Delete.

---

## APPENDIX I: Archive and Year Selector Improvements (2025-12-13)

### Archive Endpoint Enhancements

**Endpoint**: `GET /api/students/archive`

**Query Parameters**:
- `year_id` (optional) - Filter by specific past academic year

**Response** includes `details.modules` array with CORE + OPTIONAL modules, track colors, and secondary track object.

**Archive Query Filters**:
1. Current year students excluded
2. Restored students excluded via whereNotExists subquery
3. Retention window: 2 years

### Restore Endpoint Fix

**Bug Fixed**: Restored students no longer appear in archive
- Old year `intake_students` records marked with `archived_at`
- Archive query excludes students with current year intake record

### Frontend Changes

**StudentsTab.jsx**:
- Archive table rows clickable to open student details panel
- Student details panel shows read-only archived student view
- Year selector filters archive by selected past year

---

## APPENDIX J: Future Architecture Plans

### Year-Tied Curriculum Configuration
- Add `year_id` to `track_modules` for historical accuracy
- Enables curriculum versioning and correct CORE/OPTIONAL display for archived students

### Admin Manual Override (Future)
- Edit individual student's module assignments
- Partial enrollment for retake students

### Soft-Delete for Curriculum Entities
- Add `is_archived` flag to `tracks` and `modules` to preserve historical data

---

## APPENDIX K: Admin Override & Module Category Fixes (2025-12-14)

### Bug Fix: Admin Override Incorrectly Reassigning Module Categories

**Problem**: When submitting the "Edit Enrollment" modal without changes, preferred optional modules were being reassigned as fallback modules.

**Root Causes**:
1. **Frontend deduplication issue**: `handleSubmit` used `Set` for deduplication, causing modules shared between tracks to only be included once
2. **Backend display logic**: Used complex sorting/counting logic instead of the stored `category` field

**Solution - Frontend (`ReturningStudentModal.jsx`)**:
- Modified payload to send `primary_module_ids` and `secondary_module_ids` as separate arrays
- Each module's track context is now preserved using composite keys (`trackId-moduleId`)

**Solution - Backend (`StudentController.php`)**:
- Updated `adminOverridePreferences` to accept both new format and old `module_ids` for backward compatibility
- Processes primary and secondary track modules separately for category assignment
- Simplified `getStudentsIndex` display logic to use `category` field directly:
  - `category === 'mandatory'` → displays as **OPTIONAL** (green)
  - `category === 'extra'` → displays as **REPLACEMENT_OPTIONAL** (red/fallback)

### Feature: Skip Validation for Partial Enrollments

**Change**: Partial enrollment students (`is_partial_enrollment: true`) bypass all validation rules:
- No requirement for ALL CORE modules
- No minimum optional module count enforcement
- Can select any single module (core or optional)

**Rationale**: Returning/retake students may only need 1-2 specific modules, regardless of whether they are core or optional.

**Implementation**: Wrapped validation block in `if (!$isPartialEnrollment)` check in `adminOverridePreferences`.

### Bug Fix: Archive Page Module Display

**Problem**: Archive page showed all optional modules with same styling (green) regardless of category.

**Solution**: Applied same category-based display logic from active students:
- Archive endpoint's `processedModules` now checks `$m->category` field
- `'mandatory'` → OPTIONAL (green), `'extra'` → REPLACEMENT_OPTIONAL (red)

### Test Updates

Updated `PartialEnrollmentTest.php` to properly test both scenarios:
- Partial enrollment tests use `is_partial_enrollment: true` with minimal module selection
- Non-partial enrollment tests include all required core + optional modules

**Files Changed**:
- `frontend/src/ui/components/ReturningStudentModal.jsx`
- `backend/app/Http/Controllers/StudentController.php`
- `backend/tests/Feature/PartialEnrollmentTest.php`
- `backend/tests/Feature/AdminOverridePreferencesTest.php`

---

## APPENDIX L: Admin Management & Settings (2026-02)

### Admin & Staff Management API

```php
GET    /api/admin/system-admins                   // List admins and staff
POST   /api/admin/system-admins                   // Add admin or staff (body: role=ADMIN|STAFF)
DELETE /api/admin/system-admins/{id}              // Remove admin or staff (Super Admin only)
```

**Authorization**: Only Super Admins (SUPER_ADMIN role or `GOOGLE_ADMIN_EMAILS` env) can manage admins and staff.

**Roles**:
- **Super Admin**: In `GOOGLE_ADMIN_EMAILS` env var, cannot be removed via UI
- **Admin**: Added via Settings, full read-write (except admin management)
- **Staff**: Added via Settings, read-only access to admin area

### Settings Tab Features

**Appearance Section**:
- Theme selection: Light, Dark, System (auto-detect)

**Accessibility Section**:
- Font Size: Small, Medium, Large, X-Large
- High Contrast Mode toggle
- Reduce Motion toggle

**Admin & Staff Management Section** (Super Admin only):
- Add admin or staff with email, name, and role (Admin/Staff)
- List admins and staff with role badges
- Remove admins or staff (Super Admins protected from removal)

### CSS Variables Theme System

**Files**:
- `frontend/src/theme-variables.css` - All theme variables
- `frontend/src/styles.css` - Component styles using variables

**Light Theme Variables**:
- Background: `#ffffff`, `#f9fafb`, `#f3f4f6`, `#f8fafc`
- Text: `#111827`, `#6b7280`, `#9ca3af`, `#1f2937`
- Accent: `#f97316` (orange)
- Status: Success `#10b981`, Danger `#ef4444`, Warning `#f59e0b`, Info `#3b82f6`

**Dark Theme Variables**:
- Background: `#0f172a`, `#1e293b`, `#334155`
- Text: `#f1f5f9`, `#94a3b8`, `#64748b`, `#cbd5e1`
- Accent: `#fb923c`
- Status colors adjusted for dark backgrounds

**Accessibility Variables**:
- Font size scaling: `--font-size-base` (14px-20px)
- High contrast mode overrides
- Reduced motion support via CSS

---

**Last Updated**: 2026-02-23
**Version**: 1.9

**End of Appendix**
