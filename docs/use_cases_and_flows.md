# Use Cases and User Flows

This document details the functional use cases and user flows for the Student Track Selection System. It describes what each actor (Admin, Student) can do, the detailed steps for each interaction, and the system's expected behavior.

## Actors
- **Admin**: Staff members who manage students, tracks, modules, and the academic year configuration.
- **Student**: Users attempting to select their Year 2 → Year 3 tracks and optional modules.

---

## 1. Authentication & Access Control

### 1.1 Admin Authentication
**Goal**: Access the administrative dashboard.
- **Pre-condition**: User email is in the `GOOGLE_ADMIN_EMAILS` environment configuration.
- **Flow**:
    1. Navigate to the Login page.
    2. Click "Sign in with Google".
    3. Authenticate with an accepted Google account.
    4. **System Check**: Verifies email against admin list.
    5. **On Success**: Redirected to Admin Dashboard (Overview tab).
    6. **On Failure**: "Access Denied" message displayed.

### 1.2 Student Authentication
**Goal**: Access the module selection form.
- **Pre-condition**: Student email exists in `intake_students` table for the *Current Active Year*.
- **Flow**:
    1. Login via Google.
    2. **System Checks**:
        - Email not found in intake → "Account not registered"
        - Found but inactive → "Contact Admin" message
        - Found but archived → "Contact Admin" message  
        - Found + active + form closed globally → Show closed message
        - Found + active + form closed per-student → Show closed message
        - Found + active + form open (globally or per-student) → Proceed to Dashboard

### 1.3 Session Management
- **Timeout**: Session expires after 30 minutes of inactivity
- **Warning**: 5-minute warning dialog appears before timeout
- **Extension**: User can click "Stay Logged In" to extend session
- **Auto Logout**: Automatic redirect to login after timeout

---

## 2. Admin User Flows

### 2.1 Dashboard Overview & Navigation
**Goal**: View system health and navigate between sections.
- **Page**: `OverviewTab`
- **Components**:
    - **Global Header**: Logo, User info, Logout button
    - **Year Selector**: Dropdown to switch between academic years
    - **Tab Navigation**: Overview, Students, Tracks, Modules, Form Config, Curriculum Planner, Analytics, Statistics, Activity, Notes, Email, Settings
- **Interactions**:
    - **Year Selector**: Selecting a different year instantly refreshes ALL data across all tabs to show that year's state
    - **KPI Cards**: Quick stats - Total Students, Submitted, In Progress, Not Started
    - **Submission Progress Bar**: Visual indicator of completion percentage
    - **Quick Actions**: Access common tasks from the overview

### 2.2 Student Management
**Goal**: Manage student enrollment, status, and troubleshoot issues.
- **Page**: `StudentsTab`
- **Views**:
    - **Active Tab**: Currently enrolled students for selected year
    - **Inactive Tab**: Students marked as inactive (with reason tracking)
    - **Archive Tab**: Students from previous academic years

#### Filters & Search
- **Search Box**: Filter by Name, Email, or Registration Number
- **Status Filter**: All, Completed (Green), Incomplete (Yellow), Not Started (Red)
- **Track Filter**: Filter by assigned primary track
- **Archive Year Filter**: In Archive view, filter by academic year
- **Column Visibility**: Toggle which columns to display

#### Bulk Actions (Multi-select)
- **Activate/Deactivate**: Batch status update
- **Reset Submissions**: Clear all selections, return to "Not Started"
- **Open Form**: Grant form access to selected students (bulk)
- **Close Form**: Revoke form access from selected students (bulk)

#### Row Interactions
- **Click Row**: Opens **Student Detail Modal**
- **Quick Status Toggle**: Activate/Deactivate button per student
- **Quick Edit**: Direct edit of track assignments

#### Individual Actions
- **Reset Submission**: Danger action - wipes student's selections
- **View Details**: Opens modal with full student information

### 2.3 Student Detail Modal
**Goal**: Deep dive into a specific student's record.
- **Page**: `StudentDetailsModal`
- **Subtabs**:
    - **Details Tab**: Personal info, primary track, secondary track, module selections
    - **Notes Tab**: Admin-only notes about this student (rich text)
    - **Activity Tab**: Audit log of all actions on this student
- **Actions**:
    - **Toggle Active**: Deactivate/Activate student with reason capture
    - **Edit Enrollment**: Manually change track/module assignments
    - **Swap Tracks**: Promote Secondary to Primary (preserves module history)
    - **Partial Enrollment**: Enable for returning students (bypasses validation)
    - **Open/Close Form**: Per-student form access override
    - **Reset**: Clear all submissions

### 2.4 Returning Students (Partial Enrollment)
**Goal**: Handle students retaking specific modules.
- **Scenario**: Student failed modules and needs to retake only 1-2 specific ones.
- **Modal**: `ReturningStudentModal`
- **Flow**:
    1. Admin clicks "Returning Student" action in Students tab
    2. System checks compatibility (compares previous year selections with current curriculum)
    3. Admin enables "Partial Enrollment" toggle
    4. Manually assigns required modules (CORE bypassed)
    5. Validation rules skipped - no min_required enforcement
    6. Student sees only admin-assigned modules

### 2.5 Smart Track Override
**Goal**: Change student's track without losing module preferences.
- **Scenario**: Admin needs to swap Primary ↔ Secondary tracks.
- **Flow**:
    1. Click "Swap" button between track dropdowns
    2. System promotes Secondary to Primary
    3. System automatically loads student's original module choices for the promoted track
    4. Previous Primary becomes Secondary

### 2.6 Track Management
**Goal**: Define specialization tracks and their requirements.
- **Page**: `TracksTab`
- **CRUD Operations**:
    - **Create**: Name, Code, Description, Color, Min Students threshold
    - **Edit**: Modify all fields
    - **Delete**: Soft delete (hidden from UI, preserved in database)
- **Module Assignment**:
    - Link modules as CORE (mandatory) or OPTIONAL
    - Set semester assignment
    - Set display order
- **Status**:
    - **Active**: Visible to students
    - **Inactive**: Hidden from students but data preserved

### 2.7 Module Management
**Goal**: Manage the master module catalog.
- **Page**: `ModulesTab`
- **CRUD Operations**:
    - **Create**: Code, Name, Credits (10 or 15), Semester
    - **Edit**: Modify all fields
    - **Delete**: Soft delete
- **Fields**:
    - `module_code`: Unique identifier (e.g., CSY230301)
    - `module_name`: Display name
    - `credits`: 10 or 15
    - `semester`: SEMESTER_1, SEMESTER_2, FLEXIBLE, FULL_YEAR
    - `min_capacity`: Minimum enrollment threshold (default: 5)

### 2.8 Form Configuration (Publishing Workflow)
**Goal**: Control what students see and when they can access it.
- **Page**: `FormConfigurationTab`

#### Draft vs. Live Concept
- **Draft Config**: Work-in-progress changes (not visible to students)
- **Live Config**: Currently active configuration students see
- **Separation**: Changes must be explicitly published to take effect

#### Actions
1. **Save Draft**: Saves work-in-progress without affecting students
2. **Publish**: Promotes Draft → Live
   - Validation checks for conflicts (e.g., removing a module a student picked)
   - Warning dialog if conflicts exist
   - Requires confirmation
3. **Discard Draft**: Reverts to currently Live config
4. **Global Open/Close**: Toggle student access globally

#### Selection Rules
- Set minimum required optional modules per track
- Cannot increase while students have submitted (must reset first)

#### Form Status Indicators
- **Open**: Students can make selections
- **Closed**: Students see "Selection Closed" message

### 2.9 Curriculum Planner
**Goal**: Visual curriculum planning across tracks and semesters.
- **Page**: `CurriculumPlannerTab`

#### Features
- **Visual Grid**: Tracks as rows, Semesters as columns
- **Drag-and-Drop**: Move modules between semesters
- **Credit Tracking**: Real-time totals per track/semester
- **Mandatory/Extra Slots**: Categorize optional modules
- **Historical View**: Select any year to view past curriculum
- **Draft Overlay**: Shows published state with draft changes overlaid

#### Workflow
1. Select year from dropdown (defaults to current)
2. Drag modules to assign semesters
3. Set module availability (selectable vs. locked)
4. Save Draft (stored in draft_configuration)
5. Publish via Form Configuration tab

### 2.10 Analytics & Monitoring
**Goal**: Identify enrollment issues and compliance problems.
- **Page**: `AnalyticsTab`

#### Sections
1. **Missing Submissions**
   - List of students who haven't submitted
   - Actions: Send reminder, Open form for individual/bulk

2. **Low Enrollment**
   - Tracks/Modules below minimum capacity threshold
   - Shows affected count
   - Click to drill down into affected students

3. **Per-Student Form Access**
   - Open form for individual students (even when globally closed)
   - Close form for individual students (even when globally open)
   - Bulk operations supported

#### Drill-Down Modals
- **StudentDrillDownModal**: Click any row to see affected students
- **Edit Enrollment**: Fix issues without leaving tab

### 2.11 Statistics & Reporting
**Goal**: Visualize trends and engagement metrics.
- **Page**: `StatisticsTab`

#### Views
1. **Current Year**: Track distribution, module popularity, completion rates
2. **Year-over-Year (YoY)**: Compare up to 3 years
   - Total enrollments trend
   - Completion rate trends
   - Track distribution evolution
   - Module distribution evolution

#### Charts
- Bar charts for track distribution
- Module popularity rankings
- Pie charts for completion status

### 2.12 Activity Logging
**Goal**: Audit trail of all system actions.
- **Page**: `ActivityTab`

#### Filters
- **Entity Type**: Student, Track, Module, All
- **Action**: created, updated, deleted, published, etc.
- **Date Range**: Custom date filtering
- **Search**: Free text search

#### Display
- Chronological timeline
- Actor information
- Before/after values for updates

### 2.13 Notes System
**Goal**: Administrative documentation and collaboration.
- **Page**: `NotesTab`

#### Features
- **Polymorphic**: Notes can be attached to any entity (Student, Track, Module) or be General
- **Categories**: Configurable categories (e.g., "Follow-up", "Urgent", "Resolved")
- **Tags**: Flexible tagging system
- **Rich Text**: Basic formatting support
- **Quick Note Button**: Floating button on all tabs for quick note creation

#### Filtering
- By entity type
- By category
- By tag
- By importance

### 2.14 Email System
**Goal**: Communicate with students.
- **Page**: `EmailTab`

#### Components
1. **Templates Tab**: Manage email templates
   - Predefined templates: form_opened, form_closed, deadline_reminder, custom
   - Placeholders: {{student_name}}, {{student_email}}, {{deadline_date}}
   - Edit subject/body, toggle active/inactive

2. **Compose Tab**: Send emails
   - Select template or write custom
   - Filter recipients: All, Active only, Inactive only
   - Filter by submission status
   - Preview before sending

3. **Logs Tab**: View sent emails
   - Pagination
   - Search by recipient
   - View delivery status

#### Bulk Actions
- Send to all active students
- Send to students with incomplete submissions
- Send deadline reminders

### 2.15 Settings & Administration
**Goal**: Customize system appearance and manage admins.
- **Page**: `SettingsTab`

#### Appearance Section
- **Theme**: Light, Dark, System (auto-detect)
- **Font Size**: Small, Medium, Large, X-Large
- **High Contrast**: Enhanced visibility mode
- **Reduced Motion**: Minimize animations

#### Admin Management (Super Admin only)
- List all administrators
- Add new administrator (email + name)
- Remove administrators
- Super Admins (from env) cannot be removed

### 2.16 Academic Year Management
**Goal**: Manage the academic calendar and transitions.
- **Page**: `AcademicYearManagement` (in Settings or standalone tab)

#### Year Lifecycle
1. **Create Year**: Label (e.g., "2025/2026"), Start/End dates
   - Automatically clones curriculum from previous year
   - Copies track_selection_rules
2. **Edit Year**: Modify dates and settings
3. **Delete Year**: Only non-current years can be deleted

#### Rollover (Year Transition)
- **Trigger**: "Start New Year" action
- **Options**:
  - Archive students (default): Sets archived_at timestamp
  - Reset form config (default): Closes enrollment
- **Process**:
  1. Archives all current year students
  2. Closes enrollment form
  3. Switches current year pointer
  4. New year becomes active

---

## 3. Student User Flows

### 3.1 Student Login & Access
**Goal**: Access the module selection form.
- **Pre-condition**: Student email in `intake_students` for current year
- **Flow**:
  1. Navigate to application
  2. Click "Login with Google"
  3. Authenticate
  4. System validates:
     - Active (not suspended)
     - Not archived
     - Form is open (globally or per-student)
  5. Redirected to Student Dashboard

### 3.2 Admin Preview Mode
**Goal**: Allow admins to preview the student experience.
- **Access**: Button/link in admin header to enter preview
- **Preview State Selector**: Dropdown to simulate:
  - Not Started
  - In Progress (Draft)
  - Submitted (Editable)
  - Submitted (Locked)
- **Behavior**:
  - Shows student dashboard in selected state
  - All actions disabled (view only)
  - "Exit Preview" button to return to admin
- **Use Cases**:
  - Training and demos
  - UX testing without test accounts
  - Demonstrating to stakeholders

### 3.2 Student Dashboard
**Goal**: View options and make selections.
- **Page**: `StudentDashboard`

#### Header
- Student name and email
- Current academic year
- Form status badge (Open/Closed)
- Deadline display (if set)
- Logout button

#### Status Display
- **Not Started**: No selections made
- **In Progress**: Draft saved, not submitted
- **Submitted (Editable)**: Submitted but admin reopened form
- **Submitted (Locked)**: Final submission, read-only

#### Visibility Rules
- **Form CLOSED**: Read-only, shows closed message
- **Form OPEN + Draft**: Editable
- **Form OPEN + Submitted (Locked)**: Read-only
- **Form OPEN + Submitted (Editable)**: Can modify until re-submit

### 3.3 Track Selection
**Goal**: Choose preferred tracks in order.
- **View**: `TrackSelection`
- **Interaction**: Drag-and-drop to rank tracks
- **Rules**:
  - Primary (1st choice) is required
  - Secondary (2nd choice) optional based on configuration
- **Display**: 
  - Track cards with color coding
  - Description preview
  - Current rank displayed

### 3.4 Module Selection
**Goal**: Select required optional modules for chosen track.
- **View**: `ModuleSelection`
- **Displayed for**: Primary track (or secondary if specified)

#### Module Categories
- **CORE**: Locked, auto-selected, not changeable
- **OPTIONAL**: Selectable with checkboxes

#### Selection Rules
- **Mandatory**: Minimum required (e.g., "Pick 2")
- **Extra**: Optional beyond mandatory (e.g., "Pick up to 2 more")
- **Validation**: Real-time as student selects
- **Visual Feedback**:
  - Green progress when requirements met
  - Red warning when requirements not met
  - Credit totals displayed

### 3.5 Saving Draft
**Goal**: Save work without submitting.
- **Action**: "Save Draft" button
- **Behavior**:
  - Preferences saved to database
  - Status remains "draft"
  - Can return later to continue
- **Persistence**: Survives browser close

### 3.6 Submission
**Goal**: Finalize choices.
- **Action**: "Submit Selections" button
- **Validation**:
  - Tracks ranked (primary required)
  - Primary track has valid module selections
  - All mandatory modules selected
- **Confirmation Modal**: "Are you sure? You cannot edit after this."
- **On Success**:
  - Status changes to "submitted"
  - UI becomes read-only
  - Confirmation displayed
  - Admin dashboard updates instantly

### 3.7 Viewing Selections
**Goal**: Review submitted choices.
- **View**: `StudentSelectionsView`
- **Display**:
  - Primary track and modules
  - Secondary track (if selected)
  - Credits breakdown
  - Submission timestamp

### 3.8 Post-Submission States
- **Admin Reopens Form**: Student can modify and re-submit
- **Form Closes**: Student cannot modify (until admin reopens)

---

## 4. System Interactions & Data Flows

### 4.1 Year Selector - Cross-Tab State
- Global year selector in header
- Changing year updates ALL tabs simultaneously
- Each tab fetches data for selected year
- Maintains user's filter/search state per tab

### 4.2 Form Access Logic
The system determines if a student can access the form using this priority:

1. **Check Intake Record**: Student must have record for current year
2. **Check Active Status**: Student must be active (not suspended)
3. **Check Archived**: Student must not be archived
4. **Per-Student Close Override**: If `form_closed_until` is in future → BLOCKED
5. **Global Open**: If `selection_open` = true → ALLOWED
6. **Per-Student Open Override**: If `form_open_until` is in future → ALLOWED

### 4.3 Draft/Publish Workflow
```
Admin makes changes in Tracks/Modules tabs
        ↓
Changes saved to Form Configuration as DRAFT
        ↓
Admin clicks "Publish" in Form Configuration
        ↓
Validation checks: Are students affected by changes?
        ↓
If conflicts: Warning dialog with affected students
        ↓
If confirmed: Draft → Live (students see changes)
```

### 4.4 Activity Logging
All CRUD operations create activity log entries:
- **Track**: created, updated, deleted, restored, published, draft_updated, draft_discarded
- **Module**: created, updated, deleted, restored
- **Student**: activated, deactivated, submission_reset, preferences_updated, form_opened, form_closed
- **System**: form_opened, form_closed, year_created, year_rolled_over

### 4.5 Email Notifications
Triggered automatically or manually:
- **Auto**: On form open/close (if enabled)
- **Manual**: Admin sends via Email tab
- **Templates**: form_opened, form_closed, deadline_reminder, custom
- **Logging**: All sent emails logged with status

---

## 5. Tab Data Specifications

### 5.1 Overview Tab
- **Purpose**: System health dashboard
- **Data**: KPIs, progress bar, year selector
- **Actions**: Navigate to detailed tabs

### 5.2 Students Tab
- **Purpose**: Student lifecycle management
- **Views**: Active, Inactive, Archive
- **Actions**: Import, Export, Activate/Deactivate, Reset, Bulk operations
- **Modal**: StudentDetailsModal with subtabs

### 5.3 Tracks Tab
- **Purpose**: Track definitions
- **Actions**: CRUD, Module assignment
- **Data**: Track details, assigned modules

### 5.4 Modules Tab
- **Purpose**: Module catalog
- **Actions**: CRUD, Capacity settings
- **Data**: Module details, assignment status

### 5.5 Form Configuration Tab
- **Purpose**: Control student-facing experience
- **Actions**: Save draft, Publish, Discard, Open/Close form
- **Data**: Draft config, Live config, Selection rules

### 5.6 Curriculum Planner Tab
- **Purpose**: Visual curriculum design
- **Actions**: Assign modules to semesters, Save draft
- **Data**: Grid view of tracks × semesters

### 5.7 Analytics Tab
- **Purpose**: Identify problems
- **Sections**: Missing submissions, Low enrollment, Per-student access
- **Actions**: Open/Close form per-student, Send reminders

### 5.8 Statistics Tab
- **Purpose**: Trends and reporting
- **Views**: Current year, Year-over-Year comparison
- **Charts**: Track distribution, Module popularity

### 5.9 Activity Tab
- **Purpose**: Audit trail
- **Filters**: Entity type, Action, Date range
- **Data**: Immutable log entries

### 5.10 Notes Tab
- **Purpose**: Documentation
- **Features**: Create, Edit, Delete notes on any entity
- **Organization**: Categories, Tags, Importance

### 5.11 Email Tab
- **Purpose**: Communication
- **Tabs**: Templates, Compose, Logs
- **Actions**: Edit templates, Send bulk, Preview

### 5.12 Settings Tab
- **Purpose**: Customization
- **Sections**: Appearance (theme, font, accessibility), Admin management

### 5.13 Academic Year Management
- **Purpose**: Year lifecycle
- **Actions**: Create, Edit, Delete, Rollover
- **Data**: Year configuration, Curriculum cloning

---

## 6. Important Business Rules

### 6.1 Submission Validation
- Primary track selection required
- All mandatory modules must be selected
- Minimum optional count must be met
- Cannot exceed maximum allowed

### 6.2 Deactivation Effects
- Student submissions revert to draft status
- Enrollment completion cleared
- Reason and timestamp captured
- Re-activation preserves previous data

### 6.3 Form Status Conflicts
- Per-student `form_closed_until` blocks access even if globally open
- Per-student `form_open_until` grants access even if globally closed
- Both can be set (close takes precedence)

### 6.4 Track Deletion
- Cannot delete if students have selected it
- Soft delete preserves historical data
- Warning shown if form is open

### 6.5 Module Deletion
- Cannot delete if students have selected it
- Soft delete preserves historical data
- Warning shown if form is open

### 6.6 Year Rollover
- Archives all current students (optional)
- Closes enrollment form
- Clones curriculum to new year
- Switches current year pointer

### 6.7 Partial Enrollment
- Bypasses core module requirement
- Bypasses minimum optional count
- Allows any single module selection
- Student sees only admin-assigned modules

---

*Document Version: 2.1*
*Last Updated: 2026-02-23*
