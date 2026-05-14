# Backend Documentation

Quick reference for Laravel backend specifics. For full setup, see [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md).

## Project-Specific Notes

### Database
- **ULID Primary Keys**: Users table uses `user_id` (ULID) instead of auto-increment
- **Seeders**: Only run in `local` environment - safe for production
- **Schema Changes**: See [backend/database/CHANGELOG.md](../backend/database/CHANGELOG.md)

### Development Tools

#### Clockwork Debugging
Clockwork logs request data, queries, and performance metrics to `storage/clockwork/`.

**Important**:
- Set `CLOCKWORK_ENABLE=false` in `.env` for production
- Without this, JSON files accumulate in `storage/clockwork/`
- Files are excluded from git via `.gitignore`

### Quick Commands

```bash
# Install dependencies
composer install

# Generate app key
php artisan key:generate

# Run migrations
php artisan migrate

# Seed data (local only)
php artisan db:seed

# Clear caches
php artisan optimize:clear

# Run tests
php artisan test
```

---

**Related Docs**:
- [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md) - Full installation guide
- [SETUP_TROUBLESHOOTING.md](SETUP_TROUBLESHOOTING.md) - Backend setup issues
- [backend/CPANEL_DEPLOYMENT.md](../backend/CPANEL_DEPLOYMENT.md) - Production deployment
