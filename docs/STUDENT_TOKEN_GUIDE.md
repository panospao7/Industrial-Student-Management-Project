# Student Token Generation Guide

## Overview
To access the student selection panel in the frontend, you need a valid Sanctum API token for a student user. This guide explains how to generate tokens for your local database.

## Quick Start

### 1. Ensure student users exist
First, make sure you have student users in your database:

```bash
cd backend
php artisan db:seed --class=StudentSeeder
```

This creates a test student user: `ethan.smith@york.cityofyork.ac` (password: `password`)

### 2. List available students
See all student users in your database:

```bash
php artisan student:token --list
```

### 3. Generate a token
Generate a token for a specific student:

```bash
php artisan student:token ethan.smith@york.cityofyork.ac
```

Or run without arguments to be prompted:

```bash
php artisan student:token
```

### 4. Use the token in your browser
Copy the token output and paste it in your browser's developer console:

```javascript
localStorage.setItem('auth_token', 'YOUR_TOKEN_HERE');
```

Then refresh the page and click "Open Student Panel" in the header.

## For Team Members

Each team member should:
1. Run migrations and seeders on their local database
2. Generate their own token using the command above
3. Set the token in their browser's localStorage

**Note:** Tokens are database-specific. Each developer needs to generate their own token from their local database.

## Troubleshooting

### "Student user not found"
- Run `php artisan db:seed --class=StudentSeeder` to create test users
- Check that the email matches exactly (case-sensitive)

### "401 Unauthorized" errors
- Verify the token is set: `localStorage.getItem('auth_token')` in browser console
- Make sure you're using a student token, not an admin token
- Generate a fresh token if the old one expired

### Token not working after database reset
- Tokens are tied to the database. If you reset your database, you need to generate a new token.

### "Data truncated for column 'tokenable_id'" warning
- This is a known warning that appears due to ULID string length. **The token is still created successfully** despite the warning.
- You can safely ignore this warning and use the generated token.

