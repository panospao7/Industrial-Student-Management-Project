# Student Track Selection System - Coding Conventions & Standards

**Purpose**: Ensure consistent, maintainable code across the entire codebase  
**Applies To**: Backend (Laravel/PHP) + Frontend (React/JavaScript)

---

## Table of Contents
1. [General Principles](#general-principles)
2. [Backend Conventions (Laravel/PHP)](#backend-conventions-laravelphp)
3. [Frontend Conventions (React/JavaScript)](#frontend-conventions-reactjavascript)
4. [Database Conventions](#database-conventions)
5. [API Conventions](#api-conventions)
6. [Git & Version Control](#git--version-control)
7. [Testing Conventions](#testing-conventions)

---

## General Principles

### Code Quality
- **Readability over cleverness**: Write code that is easy to understand
- **DRY (Don't Repeat Yourself)**: Extract common logic into reusable functions
- **KISS (Keep It Simple, Stupid)**: Avoid over-engineering
- **Fail Fast**: Validate inputs early, return errors immediately

### Documentation
- **Self-documenting code**: Use descriptive names over comments
- **Comments for "why", not "what"**: Code shows what it does, comments explain why
- **README files**: Every complex feature should have explanatory docs

### Error Handling
- **User-friendly messages**: Don't expose technical details to end users
- **Log everything**: Use logging for debugging (Laravel Log, console.log)
- **Graceful degradation**: Handle errors without breaking the entire workflow

---

## Backend Conventions (Laravel/PHP)

### File & Directory Structure

**Follow Laravel conventions**:
- Controllers: `app/Http/Controllers/{EntityName}Controller.php`
- Models: `app/Models/{EntityName}.php`
- Migrations: `database/migrations/YYYY_MM_DD_HHMMSS_create_{table_name}_table.php`
- Seeders: `database/seeders/{FeatureName}Seeder.php`
- Tests: `tests/Feature/{FeatureName}Test.php`

### Naming Conventions

#### Classes & Files
- **PascalCase**: `TrackController.php`, `StudentPreference.php`
- **Singular for Models**: `Track.php`, `Module.php` (not `Tracks.php`)
- **Plural for Controllers**: `TracksController` manages multiple tracks

#### Methods
- **camelCase**: `getFormStatus()`, `publishTrack()`
- **Descriptive verbs**: `create`, `update`, `delete`, `toggle`, `discard`, `publish`

#### Variables
- **camelCase**: `$trackId`, `$isFormOpen`, `$draftConfig`  
- **Descriptive names**: Avoid `$data`, `$temp`, `$x`

#### Constants
- **UPPER_SNAKE_CASE**: `ModuleType::CORE`, `ModuleType::OPTIONAL`

#### Database
- **snake_case**: `track_id`, `module_type_id`, `is_active`, `created_at`
- **Plural table names**: `tracks`, `modules`, `users`
- **Pivot tables**: Alphabetical order: `module_track` → `track_modules`

### Model Conventions

#### Primary Keys
```php
// ULID for Users
protected $primaryKey = 'user_id';
public $incrementing = false;
protected $keyType = 'string';

// Auto-increment for other entities
protected $primaryKey = 'track_id'; // or module_id, etc.
```

#### Fillable Fields
```php
protected $fillable = [
    'field_name',
    'another_field',
    // List all mass-assignable fields
];
```

#### Casts
```php
protected $casts = [
    'is_active' => 'boolean',
    'draft_configuration' => 'array', // JSON column
    'created_at' => 'datetime',
];
```

#### Relationships
```php
// Use descriptive method names
public function modules()  // Many-to-many
{
    return $this->belongsToMany(Module::class, 'track_modules');
}

public function selectionRules()  // One-to-many
{
    return $this->hasMany(TrackSelectionRule::class);
}

// Polymorphic
public function notes()
{
    return $this->morphMany(Note::class, 'loggable');
}
```

### Controller Conventions

#### Method Naming
- **CRUD operations**: `index`, `store`, `show`, `update`, `destroy`
- **Custom actions**: Descriptive verb: `toggleFormStatus`, `publishTrack`, `discardDraft`

#### Request Validation
```php
// Inline validation for simple cases
$request->validate([
    'track_name' => 'required|string|max:255',
    'is_active' => 'required|boolean',
]);

// Form Requests for complex validation
class UpdateTrackRequest extends FormRequest {
    public function rules() {
        return [ ... ];
    }
}
```

#### Response Format
```php
// Success
return response()->json([
    'success' => true,
    'data' => $resource,
    'message' => 'Operation successful'
]);

// Error
return response()->json([
    'success' => false,
    'message' => 'Error description'
], 422); // Or appropriate HTTP status code

// Warning (requires confirmation)
return response()->json([
    'requires_confirmation' => true,
    'message' => 'Warning message',
    'metadata' => [ ... ]
], 200);
```

#### Activity Logging Pattern
```php
// After successful operations
ActivityLog::log(
    'App\\Models\\Track',      // Entity type
    $trackId,                  // Entity ID
    'published',               // Action
    "Published draft for track '{$track->track_name}'", // Description
    [                          // Metadata (optional)
        'track_id' => $trackId,
        'modules_count' => count($draft)
    ],
    auth()->id()              // Performer
);
```

### Database Query Conventions

#### Use Eloquent ORM
```php
// Preferred: Eloquent
$tracks = Track::where('is_active', true)->get();

// Avoid: Raw SQL (unless absolutely necessary)
DB::select('SELECT * FROM tracks WHERE is_active = 1');
```

#### Eager Loading
```php
// Prevent N+1 queries
$tracks = Track::with(['modules', 'selectionRules'])->get();

// Conditional eager loading
$tracks = Track::with(['modules' => function ($query) {
    $query->where('is_active', true);
}])->get();
```

#### Transactions
```php
DB::beginTransaction();
try {
    // Multiple database operations
    DB::commit();
} catch (\Exception $e) {
    DB::rollBack();
    Log::error('Error: ' . $e->getMessage());
    return response()->json(['error' => 'Failed'], 500);
}
```

### PHP Code Style

#### Indentation
- **4 spaces** (not tabs)

#### Braces
```php
// Opening brace on same line
if ($condition) {
    // code
}

// Methods: opening brace on new line (PSR-2)
public function myMethod()
{
    // code
}
```

#### Comments
```php
/**
 * PHPDoc for public methods
 * 
 * @param int $trackId
 * @return JsonResponse
 */
public function publishTrack(Request $request, $trackId)
{
    // Inline comments for complex logic
    // Explain why, not what
}
```

---

## Frontend Conventions (React/JavaScript)

### File & Directory Structure

```
src/
├── ui/components/          # Reusable UI components
│   └── {FeatureName}Tab.jsx
├── student/                # Student-facing pages
│   └── Student{Feature}.jsx
├── services/
│   └── api.js             # All API client functions
├── utils/
│   └── {utility}.js
├── styles.css             # Global styles
└── App.js                 # Main app component
```

### Naming Conventions

#### Files & Components
- **PascalCase for components**: `FormConfigurationTab.jsx`, `QuickNoteButton.jsx`
- **camelCase for utilities**: `api.js`, `colorUtils.js`

#### Variables & Functions
- **camelCase**: `trackData`, `isFormOpen`, `handlePublish`
- **Boolean prefixes**: `is`, `has`, `should`: `isLoading`, `hasError`, `shouldValidate`

#### Constants
- **UPPER_SNAKE_CASE**: `const API_BASE_URL = ...`

#### CSS Classes
- **kebab-case**: `tab-content`, `modal-overlay`, `btn-primary`
- **BEM-like**: `.data-table`, `.status-badge`, `.modal-overlay`

### Component Structure

#### Functional Components with Hooks
```jsx
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tracksAPI } from '../../services/api';

const MyComponent = () => {
    // 1. Hooks (state, query, mutations)
    const [localState, setLocalState] = useState(false);
    const queryClient = useQueryClient();
    
    const { data, isLoading } = useQuery({
        queryKey: ['tracks'],
        queryFn: () => tracksAPI.getAll()
    });
    
    const mutation = useMutation({
        mutationFn: (data) => tracksAPI.create(data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tracks'] });
        }
    });
    
    // 2. Handler functions
    const handleSubmit = () => {
        mutation.mutate(dataToSubmit);
    };
    
    // 3. Early returns (loading, error states)
    if (isLoading) return <div>Loading...</div>;
    
    // 4. Render
    return (
        <div className="component-wrapper">
            {/* JSX */}
        </div>
    );
};

export default MyComponent;
```

#### Props & State
```jsx
// Destructure props
const Component = ({ trackName, isActive, onUpdate }) => {
    // ...
};

// State naming
const [showModal, setShowModal] = useState(false);  // boolean
const [selectedTrack, setSelectedTrack] = useState(null);  // object/null
const [tracks, setTracks] = useState([]);  // array
```

### State Management Patterns

#### TanStack React Query
```jsx
// Data Fetching
const { data: tracks, isLoading, error } = useQuery({
    queryKey: ['tracks'],
    queryFn: () => tracksAPI.getAll(),
    // Optional: configure caching, refetching
});

// Mutations
const mutation = useMutation({
    mutationFn: async (newTrack) => tracksAPI.create(newTrack),
    onSuccess: () => {
        // Invalidate related queries to trigger refetch
        queryClient.invalidateQueries({ queryKey: ['tracks'] });
        queryClient.invalidateQueries({ queryKey: ['modules'] }); // If related
    },
    onError: (error) => {
        alert(`Failed: ${error.message}`);
    }
});

// Usage
mutation.mutate(trackData);
```

#### Local UI State
```jsx
// For modal visibility, form inputs, temporary selections
const [showModal, setShowModal] = useState(false);
const [formData, setFormData] = useState({ name: '', code: '' });
```

### API Client Conventions

#### Structure (`services/api.js`)
```javascript
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:8000';

const apiClient = {
    async get(endpoint) {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        if (!response.ok) throw new Error('Request failed');
        return response.json();
    },
    // post, put, delete methods...
};

export const tracksAPI = {
    getAll: () => apiClient.get('/api/admin/tracks'),
    create: (data) => apiClient.post('/api/admin/tracks', data),
    update: (id, data) => apiClient.put(`/api/admin/tracks/${id}`, data),
    delete: (id, confirm = false) => 
        apiClient.delete(`/api/admin/tracks/${id}${confirm ? '?confirm=true' : ''}`),
};
```

#### Naming
- API object: `{entity}API`: `tracksAPI`, `modulesAPI`, `studentsAPI`
- Methods: `getAll`, `create`, `update`, `delete`, `getById`, `bulkImport`

### Event Handler Conventions

```jsx
// Prefix with "handle"
const handleSubmit = (e) => {
    e.preventDefault();
    // ...
};

const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
};

const handleTrackSelect = (trackId) => {
    setSelectedTrack(trackId);
};
```

### CSS Conventions

#### Class Naming
- **Descriptive, kebab-case**: `.tab-content`, `.data-table`, `.modal-overlay`
- **State modifiers**: `.btn-primary`, `.status-badge.success`, `.status-badge.warning`

#### Organization
```css
/* 1. Reset & base styles */
* { box-sizing: border-box; }

/* 2. Layout components (.tab-content, .main-content) */
.tab-content { ... }

/* 3. UI components (.data-table, .modal-overlay) */
.modal-overlay { ... }

/* 4. Buttons & form controls */
.btn-primary { ... }

/* 5. Utility classes */
.text-center { text-align: center; }
```

#### Color Palette (Defined in `:root`)
```css
:root {
    --color-primary: #3b82f6;    /* Blue */
    --color-success: #10b981;    /* Green */
    --color-warning: #f59e0b;    /* Yellow */
    --color-danger: #ef4444;     /* Red */
    --color-gray-light: #f3f4f6;
    --color-gray-dark: #1f2937;
}

/* Usage */
.btn-primary {
    background: var(--color-primary);
}
```

### JavaScript Code Style

#### Indentation
- **2 spaces** (React standard)

#### Quotes
- **Single quotes** for strings: `'hello'`
- **Double quotes** for JSX attributes: `<div className="wrapper">`

#### Semicolons
- **Always use semicolons**

#### Arrow Functions
```javascript
// Preferred for short anonymous functions
const double = (x) => x * 2;

// For callbacks
data.map((item) => item.name);

// Multi-line: use braces
const handleSubmit = async () => {
    const result = await api.call();
    return result;
};
```

#### Async/Await
```javascript
// Preferred over .then()
const fetchData = async () => {
    try {
        const response = await api.getData();
        setData(response.data);
    } catch (error) {
        console.error('Failed to fetch:', error);
    }
};
```

---

## Database Conventions

### Table Naming
- **Plural, snake_case**: `tracks`, `modules`, `student_track_preferences`
- **Pivot tables**: Alphabetical, singular: `track_modules` (not `modules_tracks`)

### Column Naming
- **snake_case**: `track_id`, `module_name`, `is_active`, `created_at`
- **Foreign keys**: `{table_singular}_id`: `track_id`, `module_type_id`
- **Boolean fields**: Prefix with `is_` or `has_`: `is_active`, `has_submitted`
- **Timestamps**: `created_at`, `updated_at`, `submitted_at`, `confirmed_at`

### Primary Keys
- **Auto-increment integers**: `track_id`, `module_id`, `preference_id`
- **ULID for users**: `user_id` (string)

### Indexes
- Add indexes to foreign keys
- Add indexes to frequently filtered columns (`is_active`, `status`, `role`)

### Constraints
- **Foreign keys**: Define in migrations with `onDelete('cascade')` where appropriate
- **Unique constraints**: `track_code`, `module_code`, `email`

### Migrations
```php
// Clear, descriptive class names
class CreateStudentTrackPreferencesTable extends Migration
{
    public function up()
    {
        Schema::create('student_track_preferences', function (Blueprint $table) {
            $table->id('preference_id');
            $table->ulid('user_id');  // Foreign key
            $table->unsignedBigInteger('track_id'); // Foreign key
            $table->integer('preference_rank')->comment('1 = first choice, 2 = second');
            $table->enum('status', ['draft', 'submitted'])->default('draft');
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
            
            // Constraints
            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->foreign('track_id')->references('track_id')->on('tracks')->onDelete('cascade');
            
            // Unique constraint
            $table->unique(['user_id', 'track_id', 'status'], 'user_track_status_unique');
        });
    }
    
    public function down()
    {
        Schema::dropIfExists('student_track_preferences');
    }
}
```

---

## API Conventions

### Endpoint Naming
- **RESTful URLs**: `/api/admin/tracks`, `/api/admin/tracks/{id}`
- **Plural resources**: `tracks`, `modules`, `students` (not singular)
- **Nested resources**: `/api/admin/tracks/{id}/modules` (if applicable)
- **Custom actions**: `/api/admin/tracks/{id}/publish`, `/api/admin/form-config/toggle-status`

### HTTP Methods
- **GET**: Fetch data (no side effects)
- **POST**: Create new resource
- **PUT**: Update entire resource
- **PATCH**: Update partial resource (rarely used)
- **DELETE**: Remove resource

### Query Parameters
- **Filtering**: `?status=active`, `?role=student`
- **Sorting**: `?sort=track_name&direction=asc`
- **Searching**: `?search=business`
- **Pagination**: `?page=2&per_page=20`

### Request Body
- **JSON format**: `Content-Type: application/json`
- **snake_case keys**: `{ "track_name": "AI", "is_active": true }`

### Response Structure
See [API Design section in architecture.md](#api-design)

---

## Git & Version Control

### Commit Messages (Conventional Commits)

**Format**:
```
<type>(<scope>): <subject>

[optional body]

[optional footer]
```

**Types**:
- `feat`: New feature
- `fix`: Bug fix
- `refactor`: Code change that neither fixes a bug nor adds a feature
- `docs`: Documentation changes
- `style`: Code style changes (formatting, no logic change)
- `test`: Adding or updating tests
- `chore`: Maintenance tasks (dependencies, build scripts)

**Examples**:
```
feat(admin): add draft/publish workflow for track configuration
fix(student): resolve duplicate submission bug
docs(readme): update installation instructions
refactor(api): extract common validation logic
test(tracks): add test for track deletion warnings
```

### Branching Strategy

- **Main branch**: `main` (protected, production-ready)
- **Feature branches**: `feat/{feature-description}`
  - Example: `feat/form-config-draft-workflow`
- **Bugfix branches**: `fix/{bug-description}`
  - Example: `fix/student-duplicate-submission`

### Pull Requests

- **Title**: Follow conventional commit format
- **Description**: 
  - What changed?
  - Why was it changed?
  - How to test?
- **Review**: At least one team member review required

---

## Testing Conventions

### Backend Tests (PHPUnit)

#### File Location
- `tests/Feature/{FeatureName}Test.php`

#### Test Naming
```php
public function test_admin_can_create_track() { ... }
public function test_student_cannot_submit_without_selections() { ... }
public function test_deletion_warning_shown_when_form_is_open() { ... }
```

#### Structure
```php
use Tests\TestCase;
use App\Models\User;
use App\Models\Track;

class TrackTest extends TestCase
{
    use RefreshDatabase; // Fresh DB for each test
    
    public function test_admin_can_create_track()
    {
        // Arrange
        $admin = User::factory()->create(['role' => 'admin']);
        $trackData = [
            'track_name' => 'AI and Data Science',
            'track_code' => 'AI-DS',
            'is_active' => true
        ];
        
        // Act
        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/admin/tracks', $trackData);
        
        // Assert
        $response->assertStatus(201);
        $this->assertDatabaseHas('tracks', ['track_code' => 'AI-DS']);
    }
}
```

### Frontend Tests (React Testing Library)

#### File Location
- Colocated with components: `src/ui/components/__tests__/`

#### Test Naming
```javascript
describe('FormConfigurationTab', () => {
    it('renders track configurations', () => { ... });
    it('shows publish modal when clicking publish button', () => { ... });
});
```

---

## Summary Checklist

### Before Committing Code

- [ ] Code follows naming conventions (camelCase for JS, snake_case for DB)
- [ ] No hardcoded values (use env variables or constants)
- [ ] Error handling in place (try/catch, validation)
- [ ] Activity logs added for critical operations
- [ ] Comments explain "why", not "what"
- [ ] Tests written (or updated)
- [ ] Conventional commit message prepared
- [ ] Code reviewed (self-review first)

### Before Deploying

- [ ] All tests pass (`php artisan test`, `npm test`)
- [ ] Migrations tested (`migrate:fresh --seed`)
- [ ] Environment variables configured (`.env.production`)
- [ ] Database backups taken
- [ ] Feature flags/toggles if applicable

---

**Document Version**: 1.0  
**Last Updated**: 2025-12-09  
**Maintained By**: Group 6 Development Team
