# cPanel Production Deployment Guide

This guide walks you through deploying the Laravel backend to a cPanel hosting environment.

## Important: Local vs Production

- **Local Development**: Use `php artisan db:seed` to populate test data
- **Production (cPanel)**: **DO NOT run seeders** - only run migrations to create the database structure
- Seeders are guarded to only run in `local` environment for safety

---

## Step 1: Create Database in cPanel

1. **Log into cPanel**
2. **Find "MySQL Databases"** (usually under "Databases" section)
3. **Create a new database**:
   - Enter database name (e.g., `yourdomain_tracks`)
   - Click "Create Database"
   - **Note the full database name** (usually `cpaneluser_dbname`)

4. **Create a database user**:
   - Scroll to "MySQL Users"
   - Enter username and strong password
   - Click "Create User"
   - **Note the full username** (usually `cpaneluser_dbuser`)

5. **Grant privileges**:
   - Scroll to "Add User to Database"
   - Select the user and database you just created
   - Check "ALL PRIVILEGES"
   - Click "Make Changes"

---

## Step 2: Upload Your Code

### Option A: Via cPanel File Manager
1. Navigate to your domain's root directory (usually `public_html` or `public_html/yourdomain`)
2. Upload your `backend` folder contents
3. **Important**: Your web root should point to `backend/public` directory

### Option B: Via Git (if SSH access available)
```bash
cd ~/public_html/yourdomain
git clone your-repo-url .
cd backend
```

---

## Step 3: Configure Environment File

1. **Create `.env` file** in the `backend` directory:
   ```bash
   # Copy from example
   cp .env.example .env
   ```

2. **Edit `.env` with production values**:
   ```env
   APP_NAME="Track Management System"
   APP_ENV=production
   APP_KEY=
   APP_DEBUG=false
   APP_URL=https://yourdomain.com

   LOG_CHANNEL=stack
   LOG_LEVEL=error

   DB_CONNECTION=mysql
   DB_HOST=localhost
   DB_PORT=3306
   DB_DATABASE=your_full_database_name
   DB_USERNAME=your_full_username
   DB_PASSWORD=your_database_password
   ```

   **Important cPanel Notes**:
   - `DB_HOST` is usually `localhost` (not `127.0.0.1`)
   - Use the **full database name** (e.g., `cpaneluser_tracks`)
   - Use the **full username** (e.g., `cpaneluser_dbuser`)
   - Never commit `.env` to Git!

3. **Generate application key**:
   ```bash
   php artisan key:generate
   ```

---

## Step 4: Install Dependencies

### Via SSH (Recommended)
```bash
cd ~/public_html/yourdomain/backend
composer install --no-dev --prefer-dist --optimize-autoloader
```

### Via cPanel Terminal (if available)
Same commands as above.

### If SSH/Composer not available
- Upload `vendor` folder from local (not recommended but works)
- Or use cPanel's "Composer" tool if available

---

## Step 5: Set Permissions

Set proper file permissions (via SSH or File Manager):
```bash
cd ~/public_html/yourdomain/backend
chmod -R 755 storage bootstrap/cache
chmod -R 775 storage/logs
```

---

## Step 6: Run Migrations (NOT Seeders!)

**Critical**: Only run migrations in production. Seeders are for local development only.

```bash
php artisan migrate --force
```

The `--force` flag is required in production environment.

**What this does**:
- Creates all database tables
- Sets up relationships and indexes
- **Does NOT insert test data** (that's what seeders do)

---

## Step 7: Configure Web Server

### Point Web Root to `backend/public`

1. **If using cPanel's "Document Root" feature**:
   - Set document root to: `public_html/yourdomain/backend/public`

2. **Or create `.htaccess` in `public_html`** (if needed):
   ```apache
   RewriteEngine On
   RewriteCond %{REQUEST_URI} !^/backend/public/
   RewriteRule ^(.*)$ /backend/public/$1 [L]
   ```

3. **Ensure `backend/public/.htaccess` exists**:
   ```apache
   <IfModule mod_rewrite.c>
       <IfModule mod_negotiation.c>
           Options -MultiViews -Indexes
       </IfModule>

       RewriteEngine On

       # Handle Authorization Header
       RewriteCond %{HTTP:Authorization} .
       RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

       # Redirect Trailing Slashes If Not A Folder...
       RewriteCond %{REQUEST_FILENAME} !-d
       RewriteCond %{REQUEST_URI} (.+)/$
       RewriteRule ^ %1 [L,R=301]

       # Send Requests To Front Controller...
       RewriteCond %{REQUEST_FILENAME} !-d
       RewriteCond %{REQUEST_FILENAME} !-f
       RewriteRule ^ index.php [L]
   </IfModule>
   ```

---

## Step 8: Test Your API

1. **Check API endpoint**:
   ```
   https://yourdomain.com/api/tracks
   ```

2. **Should return JSON** (empty array if no tracks yet):
   ```json
   {
     "data": []
   }
   ```

---

## Step 9: Configure Frontend API URL

Update your frontend `.env` or `constants.js`:
```javascript
BASE: 'https://yourdomain.com/api'
```

---

## Troubleshooting

### "500 Internal Server Error"
- Check `storage/logs/laravel.log` for errors
- Verify file permissions on `storage` and `bootstrap/cache`
- Ensure `.env` file exists and has correct values

### "Database connection failed"
- Verify database credentials in `.env`
- Check database user has proper privileges
- Try connecting via phpMyAdmin to test credentials

### "Class not found" or "Autoload errors"
- Run `composer dump-autoload`
- Ensure `vendor` folder is uploaded correctly

### "Migration errors"
- Check database user has CREATE/ALTER permissions
- Verify all migrations are in `database/migrations/`
- Check `migrations` table exists

### "APP_KEY not set"
- Run `php artisan key:generate` in backend directory

---

## Security Checklist

- ✅ `APP_DEBUG=false` in production
- ✅ `APP_ENV=production`
- ✅ Strong database password
- ✅ `.env` file not accessible via web (should be outside `public`)
- ✅ `storage` and `bootstrap/cache` have correct permissions
- ✅ Never commit `.env` to Git

---

## Adding Initial Data (Optional)

If you need initial data in production (admin users, etc.), create a **production seeder**:

1. Create `database/seeders/ProductionSeeder.php`
2. Only include essential data (admin users, system config)
3. Run manually: `php artisan db:seed --class=ProductionSeeder --force`

**Do NOT use the local development seeders** - they're designed for testing only.

---

## Summary

1. ✅ Create database and user in cPanel
2. ✅ Upload code to server
3. ✅ Configure `.env` with production database credentials
4. ✅ Install dependencies (`composer install --no-dev`)
5. ✅ Generate app key (`php artisan key:generate`)
6. ✅ Run migrations (`php artisan migrate --force`)
7. ✅ Configure web root to `backend/public`
8. ✅ Test API endpoints
9. ✅ Update frontend API URL

**Remember**: Migrations = Database structure. Seeders = Test data (local only).


