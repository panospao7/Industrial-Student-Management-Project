# Google OAuth Setup Guide

This guide covers setting up Google OAuth authentication for both local development and cPanel production deployment.

## Prerequisites

1. **Google Cloud Console Project** with OAuth 2.0 credentials
2. **OAuth Client ID** (Web application type)
3. **OAuth Client Secret**

---

## Local Development Setup

### 1. Google Cloud Console Configuration

1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials)
2. Create OAuth 2.0 Client ID (type: **Web application**)
3. Add authorized redirect URI:
   ```
   http://localhost:8000/api/auth/google/callback
   ```

### 2. Backend Environment Variables

Add to `backend/.env`:

```env
# Application
APP_ENV=local
APP_URL=http://localhost:8000

# Frontend URL (for OAuth redirects)
FRONTEND_URL=http://localhost:3000

# Google OAuth
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback

# Admin emails (comma-separated)
GOOGLE_ADMIN_EMAILS=admin@example.com
```

### 3. Run Migration

```bash
cd backend
php artisan migrate
```

### 4. Start Servers

```bash
# Terminal 1 - Backend
cd backend
php artisan serve

# Terminal 2 - Frontend
cd frontend
npm start
```

### 5. Test

1. Open http://localhost:3000
2. You'll be redirected to login page
3. Click "Sign in with Google"
4. Complete Google authentication
5. You'll be redirected to the dashboard

---

## cPanel Production Deployment

### 1. Google Cloud Console Configuration

Add production redirect URI:
```
https://csd-tracks.york.citycollege.eu/api/auth/google/callback
```

### 2. Backend Environment Variables

Update `backend/.env` on cPanel:

```env
# Application
APP_ENV=production
APP_DEBUG=false
APP_URL=https://csd-tracks.york.citycollege.eu

# Frontend URL
FRONTEND_URL=https://csd-tracks.york.citycollege.eu

# Google OAuth (same credentials as local)
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-your-client-secret
GOOGLE_REDIRECT_URI=https://csd-tracks.york.citycollege.eu/api/auth/google/callback

# Admin emails
GOOGLE_ADMIN_EMAILS=pcharalampidis@york.citycollege.eu
```

### 3. Frontend Build

Build with production API URL:

```bash
REACT_APP_API_BASE_URL=https://csd-tracks.york.citycollege.eu npm run build
```

### 4. Run Migration

```bash
php artisan migrate
```

### 5. Clear Caches

```bash
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

---

## Authorization Logic

| Email Source | Role Assigned | Status |
|--------------|---------------|--------|
| In `GOOGLE_ADMIN_EMAILS` | ADMIN | ACTIVE |
| In `intake_students` table | STUDENT | ACTIVE |
| Not found in either | STUDENT | PENDING |

---

## Troubleshooting

### SSL Certificate Error (local only)
The app automatically bypasses SSL verification when `APP_ENV=local`. If you still get SSL errors, ensure your `.env` has `APP_ENV=local`.

### "Session store not set" Error
This is handled by wrapping OAuth routes with `web` middleware. If it occurs, check `routes/api.php`.

### User gets "account_suspended" error
Check the user's status in the `users` table. Set to `ACTIVE` if needed.

### Redirect URI mismatch
Ensure the redirect URI in Google Cloud Console **exactly matches** the `GOOGLE_REDIRECT_URI` in `.env`.
