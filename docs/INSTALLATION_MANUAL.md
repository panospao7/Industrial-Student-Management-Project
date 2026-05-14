# Installation Manual

> **Version**: 1.0  
> **Last Updated**: 2026-02-28  
> **System**: Student Track Selection System  
> **Repository**: https://github.com/city-cs-msc/2025-g6-tracks

---

## Table of Contents

1. [System Requirements](#1-system-requirements)
2. [Prerequisites - Required Software](#2-prerequisites---required-software)
3. [Installation Procedure](#3-installation-procedure)
4. [Automated Installation Scripts](#4-automated-installation-scripts)
5. [Uninstallation Procedure](#5-uninstallation-procedure)
6. [Troubleshooting Installation Issues](#6-troubleshooting-installation-issues)
7. [Post-Installation Configuration](#7-post-installation-configuration)

---

## 1. System Requirements

### 1.1 Minimum Hardware Requirements

| Component | Minimum Requirement | Recommended |
|-----------|-------------------|-------------|
| **Processor (CPU)** | 2 cores @ 1.6 GHz | 4+ cores @ 2.0+ GHz |
| **Memory (RAM)** | 4 GB | 8+ GB |
| **Storage** | 2 GB free space | 5+ GB free space (SSD recommended) |
| **Network** | Broadband connection | Stable broadband for OAuth/Gmail |

### 1.2 Supported Operating Systems

The system can be installed on the following operating systems:

| OS | Version | Notes |
|----|---------|-------|
| **Windows** | 10/11 | Recommended for development |
| **macOS** | 10.15+ | Full support |
| **Linux** | Ubuntu 20.04+, Debian 11+, CentOS 8+ | Full support |

> **Note**: The production environment runs on a cPanel VPS. See `backend/CPANEL_DEPLOYMENT.md` for production deployment details.

### 1.3 Browser Requirements (for Users)

| Browser | Minimum Version |
|---------|-----------------|
| Chrome | 90+ |
| Firefox | 88+ |
| Safari | 14+ |
| Edge | 90+ |

---

## 2. Prerequisites - Required Software

Before installing the application, ensure the following software is installed on your system:

### 2.1 Required Software Stack

| Software | Minimum Version | Purpose | Download Link |
|----------|-----------------|---------|---------------|
| **PHP** | 8.1+ | Backend runtime | https://www.php.net/downloads |
| **Composer** | Latest | PHP package manager | https://getcomposer.org/download/ |
| **Node.js** | 18+ | Frontend runtime | https://nodejs.org/ |
| **npm** | 9+ (bundled with Node.js) | Node package manager | Bundled with Node.js |
| **MySQL** | 5.7+ or MariaDB 10.3+ | Database | https://www.mysql.com/downloads/ |
| **Git** | Latest | Version control | https://git-scm.com/downloads |

### 2.2 Recommended Software Bundles (All-in-One Solutions)

For easier setup on Windows, you can use:

| Bundle | Components Included | Download |
|--------|-------------------|----------|
| **XAMPP** | Apache, PHP, MySQL, phpMyAdmin | https://www.apachefriends.org |
| **WAMP** | Windows, Apache, MySQL, PHP | https://www.wampserver.com |

### 2.3 Required PHP Extensions

Ensure the following PHP extensions are enabled in your `php.ini`:

```ini
extension=mysqli
extension=pdo_mysql
extension=openssl
extension=mbstring
extension=curl
extension=gd
extension=xml
extension=bcmath
extension=tokenizer
extension=zip
```

**To enable on Windows (XAMPP/WAMP):**
1. Open `php.ini` (usually in `C:\xampp\php\php.ini`)
2. Uncomment (remove `;` from the beginning of) the lines above
3. Restart Apache

**To install on Ubuntu/Debian:**
```bash
sudo apt-get install php-mysql php-xml php-curl php-gd php-mbstring php-bcmath php-zip
```

### 2.4 Required MySQL Configuration

Create an empty database before running migrations:

```sql
CREATE DATABASE tracks_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

---

## 3. Installation Procedure

### 3.1 Step-by-Step Manual Installation

#### Step 1: Clone the Repository

```bash
git clone https://github.com/city-cs-msc/2025-g6-tracks.git
cd 2025-g6-tracks
```

#### Step 2: Backend Installation

Navigate to the backend directory and install dependencies:

```bash
cd backend

# Install PHP dependencies
composer install

# Copy environment configuration file
cp .env.example .env

# Generate application encryption key
php artisan key:generate
```

**Configure Database Connection:**

Edit `backend/.env` and update the database section:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=tracks_db
DB_USERNAME=root
DB_PASSWORD=your_mysql_password
```

**Run Database Migrations and Seeders:**

```bash
# Create tables and seed initial data
php artisan migrate:fresh --seed

# Or just migrate without seeding
php artisan migrate
```

**Start the Backend Server:**

```bash
php artisan serve
```

The backend API will be available at `http://localhost:8000`

#### Step 3: Frontend Installation

Open a new terminal window and navigate to the frontend:

```bash
cd frontend

# Install Node.js dependencies
npm install

# Create development environment file
echo "REACT_APP_API_BASE_URL=http://localhost:8000" > .env.development

# Start the development server
npm start
```

The frontend application will be available at `http://localhost:3000`

#### Step 4: Verify Installation

1. **Backend Health Check:**
   ```bash
   curl http://localhost:8000/api/hello
   ```
   Expected response: `{"message":"Hello from the Backend!"}`

2. **Frontend:** Visit `http://localhost:3000` in your browser. You should see the login page.

3. **Database:** Check that tables were created successfully.

---

## 4. Automated Installation Scripts

The project includes automated startup scripts for Windows to simplify the installation process.

### 4.1 PowerShell Script (Recommended)

**File:** `dev-start.ps1`

**What it does:**
1. Kills any existing processes on ports 8000 and 3000
2. Runs database migrations with fresh seed data
3. Starts the Laravel backend server on port 8000
4. Installs npm dependencies (if not present)
5. Starts the React frontend on port 3000
6. Opens the browser to `http://localhost:3000`

**Usage:**

```powershell
# Navigate to project root
cd C:\path\to\2025-g6-tracks

# Run the script
.\dev-start.ps1
```

**Prerequisites for the script:**
- PowerShell execution policy must allow scripts (run as Administrator):
  ```powershell
  Set-ExecutionPolicy RemoteSigned -Scope CurrentUser
  ```

### 4.2 Batch Script (Alternative)

**File:** `dev-start.bat`

**Usage:**

```cmd
cd C:\path\to\2025-g6-tracks
.\dev-start.bat
```

### 4.3 Manual Script for Linux/macOS

Create a custom startup script:

```bash
#!/bin/bash
# save as start-dev.sh

# Kill existing processes
pkill -f "php artisan serve"
pkill -f "react-scripts"

# Backend
cd backend
php artisan migrate:fresh --seed
php artisan serve &
BACKEND_PID=$!

# Frontend
cd ../frontend
npm start &
FRONTEND_PID=$!

echo "Backend: http://localhost:8000"
echo "Frontend: http://localhost:3000"
echo "Press Ctrl+C to stop all servers"

# Wait for interrupt
trap "kill $BACKEND_PID $FRONTEND_PID; exit" INT
wait
```

Make it executable:
```bash
chmod +x start-dev.sh
./start-dev.sh
```

---

## 5. Uninstallation Procedure

### 5.1 Complete Removal

To completely remove the application from your system:

#### Step 1: Stop Running Services

**On Windows:**
```powershell
# Stop Node.js processes
taskkill /F /IM node.exe

# Stop PHP artisan serve
taskkill /F /IM php.exe

# Or use the script cleanup (Ctrl+C in the PowerShell window)
```

**On Linux/macOS:**
```bash
pkill -f "php artisan serve"
pkill -f "react-scripts"
pkill -f "node"
```

#### Step 2: Remove Project Files

```bash
# Navigate to parent directory
cd ..

# Remove the project directory
rm -rf 2025-g6-tracks
```

#### Step 3: Remove Database

```sql
-- Connect to MySQL
mysql -u root -p

-- Drop the database
DROP DATABASE IF EXISTS tracks_db;

-- Exit
EXIT;
```

#### Step 4: Clean Up Dependencies (Optional)

If you want to remove the installed dependencies:

**Remove Global Composer packages (if any):**
```bash
composer global remove laravel/installer
```

**Clear npm cache:**
```bash
npm cache clean --force
```

### 5.2 Partial Uninstallation (Keep Database)

If you want to keep the database but remove the application:

```bash
# Just remove the project files
rm -rf 2025-g6-tracks

# Database remains intact for future use
```

### 5.3 Reset Installation (Fresh Start)

To reset the application without re-cloning:

```bash
cd 2025-g6-tracks/backend

# Clear all caches
php artisan optimize:clear

# Reset database (WARNING: This will delete all data!)
php artisan migrate:fresh --seed

# Clear frontend cache
rm -rf ../frontend/node_modules
rm ../frontend/package-lock.json
cd ../frontend
npm install
```

---

## 6. Troubleshooting Installation Issues

### 6.1 Common Issues

#### "Port already in use" Error

**Symptoms:**
```
Failed to listen on 127.0.0.1:8000 (or 3000)
```

**Solution:**
```bash
# Windows
netstat -ano | findstr :8000
taskkill /F /PID <PID_NUMBER>

# Use alternative port
php artisan serve --port=8001
```

#### "Composer install fails with memory error"

**Solution:**
```bash
php -d memory_limit=-1 composer install
```

#### "Module not found" after npm install

**Solution:**
```bash
cd frontend
rm -rf node_modules package-lock.json
npm cache clean --force
npm install
```

#### "Database connection refused"

**Solutions:**
1. Ensure MySQL service is running
2. Verify credentials in `backend/.env`
3. Create the database manually:
   ```bash
   mysql -u root -p -e "CREATE DATABASE tracks_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```

### 6.2 Additional Help

For more detailed troubleshooting, see:
- [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) - General runtime errors
- [SETUP_TROUBLESHOOTING.md](SETUP_TROUBLESHOOTING.md) - Backend setup issues

---

## 7. Post-Installation Configuration

### 7.1 Configure Google OAuth (Required for Login)

1. Visit [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable Google+ API
4. Create OAuth 2.0 credentials
5. Add authorized redirect URI: `http://localhost:8000/api/auth/google/callback`
6. Update `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID=your-client-id
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/google/callback
   GOOGLE_ADMIN_EMAILS=admin1@york.cityofyork.ac,admin2@york.cityofyork.ac
   ```

### 7.2 Configure Mail (Optional)

For email notifications, update `backend/.env`:

```env
MAIL_MAILER=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=your-email@gmail.com
MAIL_PASSWORD=your-app-password
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS="noreply@york.cityofyork.ac"
MAIL_FROM_NAME="Track Selection System"
```

> For Gmail, use an App Password (not your regular password).

### 7.3 Production Deployment

For production deployment on cPanel VPS, see:
- [backend/CPANEL_DEPLOYMENT.md](../backend/CPANEL_DEPLOYMENT.md)

### 7.4 Useful Commands After Installation

```bash
# Generate student API token for testing
cd backend
php artisan student:token student@example.com

# Check email system status
php artisan email:status

# Run enrollment auto-transition
php artisan enrollment:auto-transition

# Clear all caches
php artisan optimize:clear

# Run tests
php artisan test              # Backend
cd ../frontend && npm test    # Frontend
```

---

**Document Version**: 1.0  
**Maintained By**: Group 6 Development Team  
**Last Updated**: 2026-02-28
