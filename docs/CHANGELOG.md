# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

### 0.1.1 (2025-11-19)


### Features

* **admin:** tighten track/module publish validation and sync logic ([4e15a53](https://github.com/city-cs-msc/2025-g6-tracks/commit/4e15a53b1a4a24298959468c2f240fe7265cdb23))
* **api:** implement track creation/update with core/optional modules and exact optional count\n\n- TrackController: create/update with coreModuleIds, optionalModuleIds, exact optionalModulesMinRequired\n- Enforce disjoint sets, exclude COMMON_ALL, transactional writes\n- ModuleController: list modules with ?excludeCommon=true, CRUD for modules\n- Update routes for new endpoints ([52c6860](https://github.com/city-cs-msc/2025-g6-tracks/commit/52c6860ac0e9ada1b36476331411f07851bed27a))
* Created admin front-end pages and updated related files ([bdf08a7](https://github.com/city-cs-msc/2025-g6-tracks/commit/bdf08a71d079b02b008136a065edda37a2980979))
* **db:** add intake_students to track cohort logins and enrollment ([04bde3d](https://github.com/city-cs-msc/2025-g6-tracks/commit/04bde3dd10775b0dc967d046a754be86ef465650))
* **db:** add intake_students to track cohort logins and enrollment ([a2ef7ef](https://github.com/city-cs-msc/2025-g6-tracks/commit/a2ef7ef4d66abeb73c8ff969166840b5103c4be3))
* Implement barebones FE/BE integration ([fce9e80](https://github.com/city-cs-msc/2025-g6-tracks/commit/fce9e80ab655179605262e8dac81c79c2e91441f))
* Modern React UI with Tailwind CSS and improved UX ([e6432c9](https://github.com/city-cs-msc/2025-g6-tracks/commit/e6432c90055f235436a8a7980fc5d06fc8d80177))
* **modules:** add track assignments and min_capacity to module creation ([943fed4](https://github.com/city-cs-msc/2025-g6-tracks/commit/943fed4df11783ee348adb6b24e1d5a30d6e797b))
* **modules:** cascade delete removes module from tracks and demotes ([d706ee5](https://github.com/city-cs-msc/2025-g6-tracks/commit/d706ee5083b2f108f43330938e90bafc9b528dcf))
* **seed:** add local-only sample data for development ([61ca46e](https://github.com/city-cs-msc/2025-g6-tracks/commit/61ca46e6ae2904f1fb45bccc0adbdebc02a59bf5))
* **seed:** add local-only sample data for development ([2d131ff](https://github.com/city-cs-msc/2025-g6-tracks/commit/2d131fff4c051fe338e79fc02e7c2bdcf582dfed))
* student preferences api and tests (refs [#6](https://github.com/city-cs-msc/2025-g6-tracks/issues/6)) ([ddea060](https://github.com/city-cs-msc/2025-g6-tracks/commit/ddea0609aeea4895f56a0542924e63deeb967840))
* **track:** allow draft tracks without optional requirement ([96a699d](https://github.com/city-cs-msc/2025-g6-tracks/commit/96a699db888858c8a442d10af81ec4824f54bcd2))
* **track:** allow draft tracks without optional requirement ([5dc1d86](https://github.com/city-cs-msc/2025-g6-tracks/commit/5dc1d861ae3324a64207202cee0380a94ea6d25f))


### Bug Fixes

* Add null checks to ModuleController.php ([3278f11](https://github.com/city-cs-msc/2025-g6-tracks/commit/3278f1199348b6289f00527ac396edcce4879ea1))
* **api:** remove invalid 'default' rule from module create validation ([28e77bc](https://github.com/city-cs-msc/2025-g6-tracks/commit/28e77bcadc888430f0b96ca3ab504354d6180cc9))
* Correct and update content in README.md ([8267ba8](https://github.com/city-cs-msc/2025-g6-tracks/commit/8267ba8396b9ccb19c61330bdfb805d50eb069ae))
* **db:** Remove max_capacity from DatabaseSeeder ([f41538c](https://github.com/city-cs-msc/2025-g6-tracks/commit/f41538c88df9757f3da6b4cf097a8e2ed128bed9))
* **db:** Resolve 1071 key length error for cPanel & update CORS ([448ee5e](https://github.com/city-cs-msc/2025-g6-tracks/commit/448ee5e32437e811d6d23a1f39c6a75d784c927e))
* **deploy:** Add production domain to CORS allowed_origins ([b8ef490](https://github.com/city-cs-msc/2025-g6-tracks/commit/b8ef4906dfd2bc6b013c9f8cef34d632e7f83018))
* **deploy:** Add production domain to CORS allowed_origins ([b223b8e](https://github.com/city-cs-msc/2025-g6-tracks/commit/b223b8e5ce408c5447cf6c5a145a7abe8386a345))
* **deploy:** Apply cPanel migration fixes and update production CORS ([b5c024a](https://github.com/city-cs-msc/2025-g6-tracks/commit/b5c024a93f72fc5a9e561a21cc3878c2a7c13acb))
* Downgrade Tailwind CSS to v3.4 for PostCSS compatibility ([c43e1b0](https://github.com/city-cs-msc/2025-g6-tracks/commit/c43e1b018244bf82af7b33635b7351c1055f0004))
* **frontend:** Resolve App.js merge conflict ([d1d17b6](https://github.com/city-cs-msc/2025-g6-tracks/commit/d1d17b6f093fe2657179ab75af437ef872564ee6))
* **frontend:** Resolve App.js merge conflict [#2](https://github.com/city-cs-msc/2025-g6-tracks/issues/2) ([2c5c7e6](https://github.com/city-cs-msc/2025-g6-tracks/commit/2c5c7e6d76ba0639bc309c8cc6aec27326bcfbe2))
* Updated App.js ([707d832](https://github.com/city-cs-msc/2025-g6-tracks/commit/707d832460b906064142a2ca8415296c0a11224f))

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased] - Current Work

### Added - Features
- **Authentication Core:** Implemented Google OAuth login flow (redirect/callback logic) (by @rlutolli).
- **Frontend UI:** Merged modern React UI with Tailwind CSS integration (PR #27 by @pcharalampidis).
- **Filtering & Sorting:** Added comprehensive database-level filtering and sorting for Tracks, Modules, and Student Preferences (PR #42 by @pcharalampidis).
- **Student Preferences:** Added API endpoints and logic for saving and submitting student choices (PR #34 by @pcharalampidis).

### Fixed - Stability & Deployment
- **CORS:** Resolved CORS errors on the live server by adding the production domain to `allowed_origins` (PR #38 by @rlutolli).
- **Deployment:** Resolved critical cPanel `1071 Key Length` database migration errors (PR #33 by @rlutolli).
- **Performance:** Refactored `ModuleController` to fix N+1 query issues and ensure atomicity with database transactions (PR #30 by @rlutolli).
- **API:** Fixed API bugs by adding necessary null checks and validation guards to controllers (PR #37 by @dskenderoglou).

### Security & Configuration
- **Auth Model:** Added `google_id` and `avatar` columns to the `User` model and its migration.
- **Auth Flow:** Configured Laravel Socialite for correct, stateless OAuth flow.
- **Code Cleanup:** Fixed numerous merge conflicts and staging issues (by @rlutolli).

---

## [2025-11-07] - Admin System Development

### Added
- **Track & Module Management:** Implemented full CRUD capabilities for tracks and modules (PR #13, PR #26).
- **Testing:** Added `test:endpoints` artisan command and comprehensive flow verification scripts (PR #21).
- **Logic:** Added logic to allow Tracks to be saved as "Draft" without mandatory optional modules (PR #32).

### Changed
- **Database:** Removed legacy columns (`assigned_teacher_id`, `max_capacity`) and simplified user structure.
- **Refactor:** Centralized module assignment sync logic for better consistency.

---

## [2025-10-31] - Initial Database Schema & Setup

### Added
- **Core Database Schema:** Created all initial tables (`users`, `tracks`, `modules`, `system_configuration`, etc.), implementing ULID primary keys (PR #12 by @pcharalampidis).
- **System Logic:** Added `system_configuration` table and basic project defaults.
- **Documentation:** Initialized `backend/database/CHANGELOG.md` and updated `backend/README.md` with local/cPanel setup.
- **Tooling:** Configured development tooling, commit linting, and commit conventions (PR #9 by @rlutolli).
- **Integration:** Implemented barebones Frontend/Backend integration (Hello World) (PR #8 by @rlutolli).