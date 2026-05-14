## Summary
Explain what changed and why. Keep it short.

## Type
- [ ] chore
- [ ] feat
- [ ] fix
- [ ] refactor
- [ ] docs
- [ ] test

## Database changes
- Migrations added/updated:
  - 
- Seeders affected:
  - 

## How to test locally
```bash
cd backend
composer install
php artisan migrate
# optional local data
php artisan db:seed
```

## Deployment notes
- Run on server: `php artisan migrate --force`
- Ensure `.env` (DB creds, APP_KEY) and writable `storage/` and `bootstrap/cache/`

## Screenshots / ERD (optional)


