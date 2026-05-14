# Troubleshooting Guide

> **Version**: 1.1  
> **Last Updated**: 2026-02-23  
> **System**: Student Track Selection System

> **Note**: For detailed admin setup and configuration, see [COMPLETE_DOCUMENTATION.md](COMPLETE_DOCUMENTATION.md#14-admin-access-guide)

---

## Table of Contents

1. [Authentication Problems](#1-authentication-problems)
2. [Database & Migration Issues](#2-database--migration-issues)
3. [API Errors](#3-api-errors)
4. [Frontend Issues](#4-frontend-issues)
5. [Email System Problems](#5-email-system-problems)
6. [Performance Issues](#6-performance-issues)
7. [Common Error Messages](#7-common-error-messages)
8. [Recovery Procedures](#8-recovery-procedures)

> **For setup issues**, see [SETUP_TROUBLESHOOTING.md](SETUP_TROUBLESHOOTING.md)

---

## 1. Authentication Problems

### 1.1 Google OAuth Not Working

**Symptoms:**
- Redirect loop during login
- "Invalid state" error
- Can't login with Google

**Solutions:**

1. **Check Google Cloud Console:**
   - Authorized redirect URIs must match exactly
   - Example: `http://localhost:8000/api/auth/google/callback`

2. **Verify environment variables:**
   ```env
   GOOGLE_CLIENT_ID=your-client-id
   GOOGLE_CLIENT_SECRET=your-client-secret
   FRONTEND_URL=http://localhost:3000
   ```

3. **Clear sessions:**
   ```bash
   php artisan cache:clear
   php artisan session:clear
   ```

4. **Check session configuration:**
   ```env
   SESSION_DRIVER=file
   SESSION_LIFETIME=120
   ```

### 1.2 Token Authentication Fails

**Symptoms:**
- 401 Unauthorized errors
- "Unauthenticated" message

**Solutions:**

1. **Frontend - Check token is sent:**
   ```javascript
   // In api.js, ensure Authorization header is included
   headers: {
     'Authorization': `Bearer ${token}`,
     'Content-Type': 'application/json'
   }
   ```

2. **Backend - Check Sanctum config:**
   ```bash
   php artisan config:clear
   # Ensure SESSION_DOMAIN and SANCTUM_STATEFUL_DOMAINS are set correctly
   ```

3. **Token expired:**
   - User needs to re-login
   - Check `SANCTUM_EXPIRE_WITHIN` setting

### 1.3 Admin Access Denied

**Symptoms:**
- User has admin email but can't access admin routes

**Solutions:**

1. **Check GOOGLE_ADMIN_EMAILS in .env:**
   ```env
   GOOGLE_ADMIN_EMAILS=admin1@york.cityofyork.ac,admin2@york.cityofyork.ac
   ```

2. **Verify user role in database:**
   ```sql
   SELECT user_id, email, role FROM users WHERE email = 'admin@email.com';
   -- Should show role = 'ADMIN'
   ```

3. **Check user status:**
   ```sql
   SELECT * FROM users WHERE email = 'admin@email.com';
   -- status should be 'ACTIVE'
   ```

---

## 2. Database & Migration Issues

### 2.1 Migration Failures

**Symptoms:**
- "Table already exists" error
- "Duplicate column" error

**Solutions:**

```bash
# Fresh start (development only!)
php artisan migrate:fresh

# Rollback last migration
php artisan migrate:rollback

# Check migration status
php artisan migrate:status

# Force migration in production (use with caution!)
php artisan migrate --force
```

### 2.2 Database Connection Refused

**Symptoms:**
- "Connection refused" error
- "Access denied for user"

**Solutions:**

1. **Verify MySQL is running:**
   ```bash
   # Windows
   services.msc  # Check MySQL service
   
   # Linux
   sudo systemctl status mysql
   ```

2. **Check .env database credentials:**
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=tracks_db
   DB_USERNAME=root
   DB_PASSWORD=your_password
   ```

3. **Test connection:**
   ```bash
   php artisan tinker
   > DB::connection()->getPdo();
   ```

### 2.3 Foreign Key Constraint Errors

**Symptoms:**
- "Cannot add or update child row" error
- "Cannot delete or update a parent row" error

**Solutions:**

1. **Check intake_students before deleting users:**
   ```sql
   SELECT * FROM intake_students WHERE user_id = 'user-ulid';
   -- Must delete intake_students first
   ```

2. **Check student preferences before deleting tracks/modules:**
   ```sql
   SELECT * FROM student_track_preferences WHERE track_id = 1;
   SELECT * FROM student_module_preferences WHERE module_id = 1;
   ```

---

## 3. API Errors

### 3.1 404 Not Found

**Symptoms:**
- API endpoint returns 404

**Solutions:**

1. **Check route exists:**
   ```bash
   php artisan route:list | grep "students"
   ```

2. **Verify correct HTTP method:**
   - GET for fetching data
   - POST for creating data
   - PUT/PATCH for updating
   - DELETE for deleting

3. **Check URL structure:**
   - Backend: `/api/...`
   - Not `/api/v1/...`

### 3.2 422 Validation Error

**Symptoms:**
- Request fails with validation errors

**Solutions:**

1. **Check required fields:**
   ```json
   {
     "success": false,
     "message": "Validation failed",
     "errors": {
       "track_name": ["The track name field is required."]
     }
   }
   ```

2. **Common required fields:**
   - Track: `track_name`, `track_code`
   - Module: `module_code`, `module_name`
   - Student import: CSV with `email`, `first_name`, `last_name`

### 3.3 500 Internal Server Error

**Symptoms:**
- Generic server error
- No specific message

**Solutions:**

1. **Enable debug mode (development):**
   ```env
   APP_DEBUG=true
   APP_ENV=local
   ```

2. **Check Laravel logs:**
   ```bash
   # Backend storage/logs/laravel.log
   tail -f storage/logs/laravel.log
   ```

3. **Common causes:**
   - Missing environment variables
   - Database query errors
   - PHP fatal errors

### 3.4 Requires Confirmation Error

**Symptoms:**
- Delete operation returns warning

**Response:**
```json
{
  "requires_confirmation": true,
  "message": "Warning: This track has 15 students with submissions.",
  "is_form_open": true
}
```

**Solutions:**

1. **Close enrollment form first** (if appropriate)
2. **Or add confirmation flag:**
   ```bash
   DELETE /api/tracks/1?confirm=true
   ```

---

## 4. Frontend Issues

### 4.1 React App Not Loading

**Symptoms:**
- Blank page
- Console errors

**Solutions:**

1. **Check browser console for errors**

2. **Verify API is running:**
   ```bash
   # Backend should be running on port 8000
   curl http://localhost:8000/api/hello
   ```

3. **Check API URL in frontend:**
   ```env
   # frontend/.env.development
   REACT_APP_API_BASE_URL=http://localhost:8000
   ```

4. **Clear browser cache and localStorage**

### 4.2 Data Not Updating

**Symptoms:**
- Changes not reflecting in UI
- Old data displayed

**Solutions:**

1. **Clear React Query cache:**
   - Logout and login again
   - Or clear browser's Application > Local Storage

2. **Force refetch:**
   ```javascript
   queryClient.invalidateQueries(['tracks'])
   ```

### 4.3 CORS Errors

**Symptoms:**
- "Access-Control-Allow-Origin" error in console

**Solutions:**

1. **Check CORS configuration in Laravel:**
   ```php
   // bootstrap/app.php or config/cors.php
   'allowed_origins' => ['http://localhost:3000'],
   ```

2. **Ensure proper headers sent**

### 4.4 Drag and Drop Not Working

**Symptoms:**
- Can't drag tracks to reorder
- Visual glitches

**Solutions:**

1. **Check dnd-kit is loaded:**
   ```javascript
   import { DndContext } from '@dnd-kit/core';
   ```

2. **Ensure touch-action CSS property is set:**
   ```css
   .draggable {
     touch-action: none;
   }
   ```

---

## 5. Email System Problems

### 5.1 Emails Not Sending

**Symptoms:**
- Email logs show "failed" status
- No emails arrive

**Solutions:**

1. **Check mail configuration:**
   ```env
   MAIL_MAILER=smtp
   MAIL_HOST=smtp.gmail.com
   MAIL_PORT=587
   MAIL_USERNAME=your-email@gmail.com
   MAIL_PASSWORD=your-app-password
   ```

2. **For Gmail: Use App Password:**
   - Enable 2-Factor Authentication
   - Generate App Password (16 characters)
   - Use App Password in MAIL_PASSWORD

3. **Check mail log (development):**
   ```env
   MAIL_MAILER=log  # Writes to laravel.log
   ```

4. **Verify email templates exist:**
   ```bash
   php artisan tinker
   > App\Models\EmailTemplate::all();
   ```

### 5.2 Template Placeholders Not Replacing

**Symptoms:**
- Emails sent with `{{student_name}}` instead of actual name

**Solutions:**

1. **Check template is active:**
   ```sql
   SELECT * FROM email_templates WHERE is_active = 1;
   ```

2. **Verify template has proper placeholders:**
   ```html
   <!-- Correct -->
   Hello {{student_name}}, ...
   
   <!-- Wrong -->
   Hello {student_name}, ...
   ```

---

## 6. Performance Issues

### 6.1 Slow API Responses

**Symptoms:**
- Pages take >3 seconds to load

**Solutions:**

1. **Check database queries:**
   ```bash
   # Laravel Debugbar (if installed)
   # Or enable query logging
   DB::listen(function($query) {
       Log::info($query->sql);
   });
   ```

2. **Add database indexes:**
   ```bash
   # Common columns that should be indexed
   # users: email, role
   # intake_students: user_id, year_id
   # student_track_preferences: user_id, year_id
   ```

3. **Clear Laravel cache:**
   ```bash
   php artisan optimize
   php artisan cache:clear
   ```

### 6.2 Frontend Slow

**Solutions:**

1. **Check network tab for slow API calls**

2. **Reduce React Query refetch frequency:**
   ```javascript
   const { data } = useQuery({
     queryKey: ['tracks'],
     queryFn: () => tracksAPI.getAll(),
     staleTime: 5 * 60 * 1000, // 5 minutes
   });
   ```

3. **Build for production:**
   ```bash
   npm run build
   # Serve production build
   ```

---

## 7. Common Error Messages

### 7.1 "No active academic year found"

**Cause:** No academic year with `is_current = true`

**Solution:**
```bash
php artisan tinker
> App\Models\AcademicYear::create([
    'year_label' => '2025/2026',
    'start_date' => '2025-09-01',
    'end_date' => '2026-08-31',
    'is_current' => true
]);
```

### 7.2 "Form is not open for submissions"

**Cause:** Enrollment form is closed

**Solution:**
```bash
# Open form via API
PUT /api/admin/form-config/status
{"status": "open"}
```

### 7.3 "Track has active student submissions"

**Cause:** Cannot delete track with submitted preferences

**Solution:**
- Close form first
- Or reset student submissions
- Or add `?confirm=true` to force delete

### 7.4 "Email template not found"

**Cause:** Template key doesn't exist

**Solution:**
```bash
php artisan db:seed --class=EmailTemplateSeeder
```

### 7.5 "User is not authorized to perform this action"

**Cause:** Insufficient permissions

**Solution:**
- Check user role is ADMIN
- Verify GOOGLE_ADMIN_EMAILS includes your email

---

## 8. Recovery Procedures

### 8.1 Reset Student Submission

```bash
# Single student
DELETE /api/students/{userId}?notify_student=false

# Bulk reset
POST /api/students/reset-submissions
{
  "scope": "all",  // or "track"
  "track_id": 1,   // required if scope=track
  "notify_students": false
}
```

### 8.2 Restore Archived Student

```bash
POST /api/students/{userId}/restore
```

### 8.3 Close Form Emergency

```bash
PUT /api/admin/form-config/status
{"status": "closed"}
```

### 8.4 Per-Student Form Access Issues

**Symptoms:**
- Student can't access form even when globally open
- Student can access form even when globally closed

**Solutions:**

1. **Check per-student overrides:**
```sql
SELECT user_id, email, form_open_until, form_closed_until 
FROM intake_students 
WHERE user_id = 'user-ulid';
```

2. **Clear per-student overrides:**
```bash
# Open form for student
POST /api/students/{userId}/open-form

# Close form for student
POST /api/students/{userId}/close-form
```

3. **Bulk operations:**
```bash
# Open form for multiple students
POST /api/students/open-form-bulk
{"user_ids": ["ulid1", "ulid2"]}

# Close form for multiple students
POST /api/students/close-form-bulk
{"user_ids": ["ulid1", "ulid2"]}
```

### 8.5 Manual Database Backup

```bash
# Export
mysqldump -u root -p tracks_db > backup_$(date +%Y%m%d).sql

# Import
mysql -u root -p tracks_db < backup_20250101.sql
```

### 8.6 Clear All Caches

```bash
# Laravel
php artisan optimize:clear

# Frontend
# Clear browser: Local Storage, Session Storage, Cookies
```

---

## Debug Commands

### Useful Artisan Commands

```bash
# List all routes
php artisan route:list

# Show configuration
php artisan config:show app

# Test database connection
php artisan tinker
> DB::connection()->getPdo();

# Clear all caches
php artisan optimize:clear

# Run comprehensive seeder
php artisan db:seed --class=ComprehensiveSeeder

# Rollback and re-migrate
php artisan migrate:fresh --seed
```

### New Console Commands

```bash
# Generate student API token (for testing)
php artisan student:token student@example.com
php artisan student:token --list

# Check email system status
php artisan email:status
php artisan email:status --limit=20

# Run enrollment auto-transition
php artisan enrollment:auto-transition
```

### Useful SQL Queries

```sql
-- Find all active students
SELECT u.*, i.year_id FROM users u
JOIN intake_students i ON u.user_id = i.user_id
WHERE i.is_active = 1 AND i.archived_at IS NULL;

-- Count submissions by track
SELECT t.track_name, COUNT(stp.user_id) as submissions
FROM tracks t
LEFT JOIN student_track_preferences stp ON t.track_id = stp.track_id
WHERE stp.status = 'submitted'
GROUP BY t.track_id;

-- Find students without submissions
SELECT u.email FROM users u
JOIN intake_students i ON u.user_id = i.user_id
WHERE i.year_id = (SELECT year_id FROM academic_years WHERE is_current = 1)
AND i.archived_at IS NULL
AND i.is_active = 1
AND NOT EXISTS (
  SELECT 1 FROM student_track_preferences stp 
  WHERE stp.user_id = u.user_id AND stp.status = 'submitted'
);
```

---

**Document Version**: 1.1  
**Last Updated**: 2026-02-23  
**Maintained By**: Group 6 Development Team
