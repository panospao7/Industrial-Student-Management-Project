# Testing Guide

## Testing Strategy Overview

Our testing strategy follows the **Testing Trophy** pattern, with the most investment in integration tests that give the highest confidence-to-cost ratio.

```
              ╭──────╮
              │ E2E  │          ← Playwright browser tests (critical user flows)
           ╭──┴──────┴──╮
           │  API Tests  │      ← Playwright request-context (fast, no browser)
        ╭──┴────────────┴──╮
        │  Integration/Unit │   ← Jest + RTL (api layer, transformers, components)
     ╭──┴──────────────────┴──╮
     │    Static Analysis      │ ← PHPStan, ESLint, TypeScript
     ╰────────────────────────╯
```

| Layer | Tool | Location | Speed | What it tests |
|-------|------|----------|-------|---------------|
| **Backend Feature Tests** | PHPUnit | `backend/tests/Feature/` | Fast | API endpoints, business logic, DB state |
| **Backend Static Analysis** | PHPStan L5 | `backend/` | Fast | Type safety, undefined methods |
| **Frontend Unit Tests** | Jest + RTL | `frontend/src/**/*.test.{js,jsx}` | Fast | API service layer, transformers, components |
| **API Integration Tests** | Playwright Request | `frontend/e2e/api-integration.spec.ts` | Medium | Full API CRUD flows against live backend |
| **E2E Browser Tests** | Playwright | `frontend/e2e/*.spec.ts` | Slow | User flows requiring a real browser |

---

## Running Tests

### Backend (PHPUnit)

```bash
cd backend
php artisan test
```

Run a specific test file:
```bash
php artisan test --filter=FormConfigurationTest
```

### Backend Static Analysis (PHPStan)

```bash
cd backend
composer run phpstan
```

### Frontend Unit Tests (Jest)

```bash
cd frontend
npm test
```

Run specific test file:
```bash
npm test -- --testPathPattern=api.test
npm test -- --testPathPattern=transformers.test
```

### End-to-End Tests (Playwright)

> **IMPORTANT**: Both Backend (`http://localhost:8000`) and Frontend (`http://localhost:3000`) must be running before executing E2E tests!

```bash
cd frontend

# Run all E2E tests (headless)
npm run test:e2e

# Run with interactive UI
npm run test:e2e:ui

# Run only API integration tests (no browser needed, fastest)
npx playwright test api-integration

# Run only smoke tests
npx playwright test smoke

# Run specific spec file
npx playwright test modules
```

---

## Test File Inventory

### Backend Tests - PHPUnit (`backend/tests/Feature/`)

| File | Scope | Key Scenarios |
|------|-------|---------------|
| `AcademicYearConnectivityTest.php` | Year relationships | Data scoping by year |
| `AcademicYearDataIntegrityTest.php` | Data integrity | Constraint enforcement |
| `AcademicYearTest.php` | Academic years | CRUD, make-current |
| `ActiveStudentAccessTest.php` | Student access middleware | Blocks inactive/archived (17 tests) |
| `AdminManagementTest.php` | Admin CRUD | System admin management |
| `AdminOverridePreferencesTest.php` | Admin overrides | Manual track/module assignment |
| `CurriculumPlannerTest.php` | Curriculum planner API | Planning endpoints |
| `EmailSystemTest.php` | Email system | Templates, sending, logs |
| `FormConfigurationSelectionRulesTest.php` | Selection rules | Mandatory/extra module rules |
| `FormConfigurationTest.php` | Draft/Publish workflow | Save draft, publish, discard |
| `GeneralControllerCoverageTest.php` | Misc endpoints | Coverage for smaller endpoints |
| `ModuleApiTest.php` | Module CRUD | Create/update/delete modules |
| `PartialEnrollmentTest.php` | Returning students | Partial enrollment, validation bypass |
| `ReturningStudentsTest.php` | Archive/restore | Compatibility checks |
| `RolloverTest.php` | Year transitions | Archive, clone curriculum |
| `SelectiveFormOpenTest.php` | Per-student form access | Open/close overrides (33 tests) |
| `StudentImportTest.php` | CSV bulk import | File upload, validation |
| `StudentLifecycleTest.php` | Student state | Activate/deactivate, archive |
| `TrackApiTest.php` | Track CRUD | Create/update/delete tracks |

**Total**: 19 PHPUnit Feature Tests

### Frontend Unit Tests - Jest (`frontend/src/`)

| File | Scope | What it tests |
|------|-------|---------------|
| `services/api.test.js` | **API service layer** | Auth headers, response handling, all API modules |
| `services/academicYearsAPI.test.js` | Academic years API | Year CRUD operations |
| `utils/transformers.test.js` | **Data transformers** | Semester mapping, color mapping, track/module transforms |
| `utils/constants.test.jsx` | Constants | API URL structure |
| `hooks/useInactivityTimeout.test.js` | Session timeout | Timeout hook logic |
| `context/ThemeContext.test.jsx` | Theme context | Theme settings, accessibility |
| `context/AcademicYearContext.test.jsx` | Academic year context | Year selection, state |
| `components/SessionManager.test.jsx` | Session manager | Timeout dialog |
| `ui/components/SettingsTab.test.jsx` | Settings tab | Settings UI |
| `ui/components/Skeleton.test.jsx` | Skeleton loader | Loading states |
| `ui/components/Loader.test.jsx` | Loader | Loading indicator |
| `ui/components/GlobalLoadingIndicator.test.jsx` | Global loading | App-wide loading |

**Total**: 11 Jest Unit Tests

### E2E Tests - Playwright (`frontend/e2e/`)

| File | Type | Scope |
|------|------|-------|
| `smoke.spec.ts` | Smoke | App boots, backend reachable, auth required |
| `api-integration.spec.ts` | **API Integration** | Full CRUD for tracks, modules, notes, form config |
| `api-students.spec.ts` | API Integration | Student CRUD operations |
| `modules.spec.ts` | Browser E2E | Module create/delete, draft/publish |
| `tracks.spec.ts` | Browser E2E | Track create/delete with module assignment |
| `integration.spec.ts` | Browser E2E | Cross-entity module-track associations |
| `enrollment.spec.ts` | Browser E2E | Student management, form config |
| `students.spec.ts` | Browser E2E | Student CRUD, filters |
| `academic-years.spec.ts` | Browser E2E | Academic year management |
| `deadline-override.spec.ts` | Browser E2E | Per-student form access |
| `student-enrollment.spec.ts` | Browser E2E | Student track/module selection |
| `debug.spec.ts` | Debug | Development debugging |

**Total**: 12 E2E Playwright Tests

---

## Writing Tests

### Frontend Unit Tests (Jest)

**File convention**: Place tests alongside the file they test, with `.test.js` or `.test.jsx` extension.

**API service tests pattern** (mock `fetch`):
```javascript
beforeEach(() => {
    localStorage.clear();
    global.fetch = jest.fn();
});

test('getAll fetches tracks list', async () => {
    global.fetch.mockResolvedValue(mockResponse({ data: [] }));
    await tracksAPI.getAll();

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('/api/tracks');
    expect(options.method).toBe('GET');
    expect(options.headers['Authorization']).toBe('Bearer admin-token');
});
```

**Transformer tests pattern**:
```javascript
test('transformTrack maps basic fields', () => {
    const result = transformTrack(backendTrack);
    expect(result.id).toBe(1);
    expect(result.status).toBe('published');
});
```

### Playwright E2E Tests

**Authentication**: Always use the shared auth helper:
```typescript
import { loginAsAdmin, waitForDataLoad } from './helpers/auth';

test('admin can do X', async ({ page, request }) => {
    await loginAsAdmin(page, request);
    // ... test code
});
```

**API integration tests** (fastest, no browser):
```typescript
test('CRUD lifecycle', async ({ request }) => {
    const token = await getAdminToken(request);
    
    const createRes = await authPost(request, token, '/tracks', { ... });
    expect(createRes.ok()).toBeTruthy();
    // ...
});
```

**Key rules**:
- **Never** use `.catch(() => false)` to silently ignore failures
- **Never** use early returns to skip test logic — use `test.skip()` explicitly if preconditions aren't met
- **Always** assert outcomes after actions (don't fire-and-forget)
- **Always** authenticate — don't assume the app is unauthenticated in dev
- Clean up created data at the end of each test

### Backend Tests (PHPUnit)

**Database strategy**: Use `RefreshDatabase` trait for test isolation.

**Assertion patterns**:
```php
$response->assertStatus(200);
$response->assertJsonStructure(['data' => [...]]);
$this->assertDatabaseHas('tracks', ['track_code' => 'WT']);
```

**Test naming**: `test_{action}_{expected_outcome}`

---

## Known Limitations

| Issue | Status | Workaround |
|-------|--------|------------|
| `react-router-dom` v7 incompatible with jsdom | Permanent | `App.test.jsx` and `LoginPage.test.jsx` are skipped; test routing via E2E instead |
| dnd-kit drag/drop not testable in Playwright | Known | Student track selection drag tested via API integration tests instead |
| Playwright runs Chromium only | Intentional | Cross-browser testing deferred; Chromium covers >70% of users |

---

## Test Coverage Gaps (Future Work)

- [ ] React component interaction tests (form validation, modal behavior)
- [ ] React hook tests (useQuery/useMutation patterns)
- [ ] Accessibility tests (axe-core integration)
- [ ] Visual regression tests (Playwright screenshots)
- [ ] Performance benchmarks
- [ ] CI pipeline integration for Playwright E2E tests

---

**Last Updated**: 2026-02-23
**Maintained By**: Group 6 Development Team
