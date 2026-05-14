# Module Creation Validation Troubleshooting

If you're getting "failed to validate" errors when creating modules, here are the most common causes and fixes:

## Quick Diagnostic

Run this command to check your database setup:

```bash
cd backend
php test-module-validation.php
```

This will identify missing module types, missing tracks, and other configuration issues.

## Common Issues and Fixes

### 1. Missing Module Types

**Error:** `Module types (OPTIONAL, COMMON_ALL) are missing`

**Cause:** The `module_types` table is empty or missing required entries.

**Fix:**
```bash
cd backend
php artisan migrate
```

If that doesn't work, manually check:
```bash
php artisan tinker
>>> App\Models\ModuleType::all()
```

If empty, run:
```bash
php artisan db:seed --class=DatabaseSeeder
```

### 2. Invalid Track IDs

**Error:** `The selected trackIds.X is invalid` or `trackIds.* exists` error

**Cause:** The frontend is sending track IDs that don't exist in your `tracks` table.

**Check:**
```bash
php artisan tinker
>>> App\Models\Track::count()
>>> App\Models\Track::pluck('track_id', 'track_name')
```

**Fix Options:**

**Option A:** Create tracks first:
```bash
php artisan db:seed --class=TrackSeeder
```

**Option B:** If you have no tracks and want to create a module without track assignments:
- Make sure the frontend sends `isCommonAll: true` OR
- Make sure the frontend sends `trackIds: []` (empty array) OR
- Make sure the frontend omits `trackIds` entirely

### 3. Duplicate Module Code

**Error:** `The module code has already been taken`

**Cause:** You're trying to create a module with a code that already exists.

**Check:**
```bash
php artisan tinker
>>> App\Models\Module::pluck('module_code')
```

**Fix:** Use a different, unique module code (max 20 characters).

### 4. Missing Required Fields

**Error:** `The module code field is required` or `The module name field is required`

**Cause:** Frontend is not sending required fields.

**Required fields:**
- `module_code` (string, max 20 chars, must be unique)
- `module_name` (string, max 255 chars)

**Optional fields (with defaults):**
- `credits` (defaults to 15)
- `min_capacity` (defaults to 0)
- `semester` (defaults to 'FLEXIBLE')
- `is_active` (defaults to false)

### 5. Invalid Semester Value

**Error:** `The selected semester is invalid`

**Cause:** Semester value must be one of: `SEMESTER_1`, `SEMESTER_2`, `FULL_YEAR`, `FLEXIBLE`

**Fix:** Ensure frontend sends a valid semester value or omits it (will default to 'FLEXIBLE').

## Complete Database Setup

If you're starting fresh, run these commands in order:

```bash
cd backend

# 1. Run all migrations (creates tables and populates module_types)
php artisan migrate

# 2. Seed the database with sample data
php artisan db:seed --class=DatabaseSeeder
```

This will:
- Create all required tables
- Populate `module_types` with COMMON_ALL, CORE, OPTIONAL, REPLACEMENT_OPTIONAL
- Create sample tracks, modules, and relationships

## Testing Module Creation

After fixing the issues, test module creation:

```bash
php artisan tinker
```

Then try:
```php
$module = App\Models\Module::create([
    'module_code' => 'TEST001',
    'module_name' => 'Test Module',
    'credits' => 15,
    'is_active' => false
]);
echo "Module created: {$module->module_id}\n";
```

## Frontend Data Format

The frontend should send data in this format:

```json
{
  "module_code": "CSY230301",
  "module_name": "Software Engineering",
  "description": "Module description",
  "credits": 10,
  "min_capacity": 7,
  "semester": "SEMESTER_1",
  "is_active": true,
  "isCommonAll": false,
  "allTracks": false,
  "trackIds": [1, 2, 3]  // Only if assigning to specific tracks
}
```

**Important:** 
- If `isCommonAll: true`, don't send `trackIds` or `allTracks`
- If `trackIds` is provided, all IDs must exist in the `tracks` table
- If no tracks exist, send `trackIds: []` or omit it entirely

## Still Having Issues?

1. Check the exact error message in the browser console or network tab
2. Run the diagnostic script: `php test-module-validation.php`
3. Compare your database state with a working environment
4. Ensure you've run all migrations and seeders

