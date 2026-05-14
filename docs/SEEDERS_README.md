# Database Seeders

This directory contains seeders to populate the database with test data for local development.

## Main Seeder

### ComprehensiveSeeder

The primary seeder that creates all test data:

- **Academic Years**: 3 past years + 1 current (2022/2023 through 2025/2026)
- **Tracks**: 3 published tracks with full configuration
- **Modules**: 30 modules with all fields
- **Track-Module Relationships**: Core and optional assignments
- **Selection Rules**: Minimum required optional modules per track
- **Students**: 20 students per past year (archived) + 10 students for current year + 1 test student

## Usage

### Run all seeders:
```bash
cd backend
php artisan db:seed
```

### Run specific seeder:
```bash
php artisan db:seed --class=ComprehensiveSeeder
```

### Fresh migration with seeding:
```bash
php artisan migrate:fresh --seed
```

## Seeded Data Overview

### Academic Years (4)
- 2022/2023 (archived)
- 2023/2024 (archived)
- 2024/2025 (archived)
- 2025/2026 (current)

### Published Tracks (3)
- Web Technologies (WT)
- AI and Data Science (AIDS)
- Business Informatics (BI)

### Modules (30)
- Core modules per track
- Optional modules per track
- Common-to-all modules (Research Methods, Professional Development)

### Students
- 20 students per archived year
- 10 students for current year (2025/2026)
- 1 test student: `anoj@york.citycollege.eu` (REG-2026-TEST01)

### E2E Test Tokens
- Admin token: `test-admin-token`
- Student token: `test-student-token`

## Important Notes

- **Seeders only run in `local` environment** for safety
- All seeders use `updateOrInsert` to be **idempotent** (safe to run multiple times)
- Form starts **closed** by default (selection_open=false)
- Admin must open enrollment via Form Configuration tab

## Command Reference

```bash
# Seed the database
php artisan db:seed

# Fresh database with seed
php artisan migrate:fresh --seed

# Seed specific class
php artisan db:seed --class=ComprehensiveSeeder
```

---

**Last Updated**: 2026-02-23
