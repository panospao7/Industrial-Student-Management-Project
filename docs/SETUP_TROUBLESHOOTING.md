# Backend Setup & Troubleshooting Guide

This guide helps resolve common database and backend connection issues.

> **For installation steps, see [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md)**

## Prerequisites Checklist

Before starting, ensure you have:
- ✅ PHP 8.1+ installed
- ✅ **PHP MySQL PDO extension enabled** (see "Missing MySQL Driver" section if you get "could not find driver" error)
- ✅ Composer installed
- ✅ MySQL/MariaDB installed and running
- ✅ A local database created

## Common Setup Issues

### Installation Errors

**Issue:** `composer: command not found`
- **Solution:** Install Composer from https://getcomposer.org/

### Database Connection Errors

**Issue:** `SQLSTATE[HY000] [2002] No connection could be made`
- **Solution:** 
  - Check if MySQL service is running
  - Verify `DB_HOST=127.0.0.1` (not `localhost`)
  - Check firewall settings

**Issue:** `SQLSTATE[HY000] [1045] Access denied`
- **Solution:**
  - Verify username and password in `.env`
  - Check MySQL user has proper permissions
  - Try creating a new MySQL user:
    ```sql
    CREATE USER 'your_username'@'localhost' IDENTIFIED BY 'your_password';
    GRANT ALL PRIVILEGES ON your_database_name.* TO 'your_username'@'localhost';
    FLUSH PRIVILEGES;
    ```

**Issue:** `SQLSTATE[HY000] [1049] Unknown database`
- **Solution:** Create the database first:
  ```sql
  CREATE DATABASE your_database_name CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  ```

**Issue:** `Could not open input file: artisan`
- **Solution:** Make sure you're in the `backend` directory

### 4. Run Migrations

```bash
php artisan migrate
```

**Issue:** `SQLSTATE[42S01]: Base table or view already exists`
- **Solution:** 
  - If starting fresh: `php artisan migrate:fresh`
  - If updating: Check for conflicting migrations

**Issue:** `SQLSTATE[42S22]: Column not found`
- **Solution:** 
  - Run `php artisan migrate:fresh` to reset database
  - Or manually fix the migration issue

### 5. Seed Database (Optional)

```bash
php artisan db:seed
```

**Issue:** Seeder doesn't run
- **Solution:** Check `APP_ENV=local` in `.env` (seeders only run in local)

### 6. Start Development Server

```bash
php artisan serve --host=127.0.0.1 --port=8000
```

**Issue:** `Address already in use`
- **Solution:** 
  - Use a different port: `php artisan serve --port=8001`
  - Or kill the process using port 8000

**Issue:** Can't access `http://localhost:8000`
- **Solution:**
  - Use `http://127.0.0.1:8000` instead
  - Check firewall settings
  - Verify server is running (check terminal output)

## Common Database Connection Issues

### MySQL Service Not Running

**Windows:**
```powershell
# Check status
Get-Service MySQL*

# Start service
Start-Service MySQL80
# or
net start MySQL80
```

**Linux/Mac:**
```bash
# Check status
sudo systemctl status mysql
# or
sudo service mysql status

# Start service
sudo systemctl start mysql
# or
sudo service mysql start
```

### Test Database Connection

You can test your database connection:

```bash
php artisan tinker
```

Then in tinker:
```php
DB::connection()->getPdo();
// Should return: PDO object
```

If it fails, check your `.env` configuration.

### Clear Configuration Cache

If you changed `.env` but changes aren't reflected:

```bash
php artisan config:clear
php artisan cache:clear
```

## Frontend Connection Issues

### Backend API Not Accessible

**Check:**
1. Backend server is running: `php artisan serve`
2. Backend URL in frontend: `http://localhost:8000/api` or `http://127.0.0.1:8000/api`
3. CORS settings (if needed)

**Test Backend:**
```bash
# In browser or terminal
curl http://localhost:8000/api/hello
# or
curl http://127.0.0.1:8000/api/hello
```

### Frontend Can't Connect to Backend

**Check `frontend/src/utils/constants.js`:**
```javascript
export const API_URLS = {
  BASE: 'http://localhost:8000/api',  // Make sure this matches your backend
  // ...
};
```

**If backend is on different port:**
```javascript
BASE: 'http://localhost:8001/api',  // Update to match your port
```

## Complete Fresh Setup

If nothing works, start completely fresh:

```bash
# 1. Delete .env and recreate
rm .env  # or del .env on Windows
cp .env.example .env

# 2. Edit .env with your database credentials

# 3. Clear everything
php artisan config:clear
php artisan cache:clear

# 4. Fresh migration
php artisan migrate:fresh

# 5. Seed data
php artisan db:seed

# 6. Start server
php artisan serve --host=127.0.0.1 --port=8000
```

## Quick Diagnostic Commands

```bash
# Check PHP version
php -v

# Check Composer
composer --version

# Check MySQL connection
php artisan tinker
# Then: DB::connection()->getPdo();

# Check Laravel installation
php artisan --version

# List all routes
php artisan route:list

# Check environment
php artisan env
```

## Getting Help

If issues persist:

1. **Check error messages carefully** - They usually tell you what's wrong
2. **Verify all prerequisites** - PHP, Composer, MySQL versions
3. **Check `.env` file** - Database credentials must be correct
4. **Verify MySQL service** - Must be running
5. **Check port availability** - Port 8000 should be free

## Common Error Messages & Solutions

| Error | Solution |
|-------|----------|
| `could not find driver` | **PHP MySQL extension not installed** - See "Missing MySQL Driver" section below |
| `No connection could be made` | MySQL service not running or wrong host |
| `Access denied` | Wrong username/password in `.env` |
| `Unknown database` | Create database first |
| `Could not open input file: artisan` | Not in `backend` directory |
| `Address already in use` | Port 8000 in use, use different port |
| `Class not found` | Run `composer install` |
| `SQLSTATE[42S22]: Column not found` | Run `php artisan migrate:fresh` |
| `APPLICATION IN PRODUCTION` warning | Set `APP_ENV=local` in `.env` file |

## Missing MySQL Driver (could not find driver)

This is one of the most common issues! PHP needs the MySQL PDO extension to connect to databases.

### Check if Extension is Installed

```bash
php -m | findstr pdo_mysql
# or on Linux/Mac:
php -m | grep pdo_mysql
```

If nothing is returned, the extension is not installed.

### Solution: Install/Enable MySQL Extension

#### Windows (XAMPP/WAMP)

1. **Open `php.ini` file:**
   - Location: Usually in `C:\xampp\php\php.ini` or `C:\wamp\bin\php\php8.x\php.ini`
   - Or find it: `php --ini`

2. **Uncomment the MySQL extension:**
   ```ini
   ; Remove the semicolon (;) to enable:
   extension=pdo_mysql
   extension=mysqli
   ```

3. **Restart Apache/Web Server:**
   - Use XAMPP/WAMP control panel to restart Apache

4. **Verify:**
   ```bash
   php -m | findstr pdo_mysql
   ```

#### Windows (Standalone PHP)

1. **Download PHP MySQL extension DLL:**
   - Go to https://windows.php.net/download/
   - Download the same PHP version you're using
   - Extract `php_pdo_mysql.dll` to your PHP `ext/` folder

2. **Edit `php.ini`:**
   ```ini
   extension=pdo_mysql
   ```

3. **Restart any running PHP processes**

#### Linux (Ubuntu/Debian)

```bash
sudo apt-get update
sudo apt-get install php-mysql
# or for specific PHP version:
sudo apt-get install php8.1-mysql
```

#### Linux (CentOS/RHEL)

```bash
sudo yum install php-mysql
# or
sudo dnf install php-mysql
```

#### Mac (Homebrew)

```bash
brew install php
# MySQL extension is usually included, but if not:
pecl install pdo_mysql
```

### Verify Installation

After installing, verify it works:

```bash
php -m | findstr pdo_mysql
# Should output: pdo_mysql

php -r "echo extension_loaded('pdo_mysql') ? 'Installed' : 'Not installed';"
# Should output: Installed
```

### Still Not Working?

1. **Check PHP version:**
   ```bash
   php -v
   ```
   Make sure you're using PHP 8.1+ and the extension matches your PHP version.

2. **Check php.ini location:**
   ```bash
   php --ini
   ```
   Make sure you're editing the correct `php.ini` file.

3. **Check extension directory:**
   ```bash
   php -i | findstr extension_dir
   ```
   Make sure the DLL files are in the correct extension directory.

4. **Restart everything:**
   - Restart Apache/Nginx
   - Restart terminal/command prompt
   - Try again

## Database Setup (MySQL)

### Create Database

```sql
CREATE DATABASE module_selection CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### Create User (if needed)

```sql
CREATE USER 'your_username'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON module_selection.* TO 'your_username'@'localhost';
FLUSH PRIVILEGES;
```

### Update .env

```env
DB_DATABASE=module_selection
DB_USERNAME=your_username
DB_PASSWORD=your_password
```

## Still Having Issues?

1. Share the **exact error message** you're seeing
2. Share your **`.env` configuration** (without passwords)
3. Verify **MySQL service is running**
4. Check **PHP and Composer versions**

