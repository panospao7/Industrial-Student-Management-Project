# Documentation Index

> **Version**: 1.0  
> **Last Updated**: 2026-02-28  
> **Project**: Student Track Selection System

This file provides an overview of all documentation available in this project.

---

## Quick Start

| Task | Documentation |
|------|--------------|
| **First time setup** | [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md) |
| **Quick start** | [README.md](../README.md) |
| **Run both servers** | `.\dev-start.ps1` (Windows) |

---

## Documentation by Category

### 1. Getting Started & Installation

| File | Description | Audience |
|------|-------------|----------|
| [README.md](../README.md) | Quick overview, tech stack, basic setup | All users |
| [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md) | Detailed hardware/software requirements, installation steps, uninstallation | Developers |
| [COMPLETE_DOCUMENTATION.md](COMPLETE_DOCUMENTATION.md) | **Comprehensive guide** - getting started, tech stack, architecture, features, API, deployment | Developers |
| [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) | Common errors, solutions, recovery procedures | Developers |

### 2. Architecture & Design

| File | Description | Audience |
|------|-------------|----------|
| [architecture.md](architecture.md) | Technical architecture, database schema, design decisions | Developers |
| [architecture_appendix.md](architecture_appendix.md) | Detailed API routes, tests, configuration reference | Developers |
| [use_cases_and_flows.md](use_cases_and_flows.md) | User stories, feature flows, use cases | Product, QA |
| [conventions.md](conventions.md) | Coding standards and conventions | Developers |

### 3. Backend (Laravel)

| File | Description | Location |
|------|-------------|----------|
| [BACKEND_README.md](BACKEND_README.md) | Backend quick reference (ULID, Clockwork) | docs/ |
| [backend/README.md](../backend/README.md) | Laravel default readme | backend/ |
| [backend/CPANEL_DEPLOYMENT.md](../backend/CPANEL_DEPLOYMENT.md) | Production deployment to cPanel VPS | backend/ |
| [SETUP_TROUBLESHOOTING.md](SETUP_TROUBLESHOOTING.md) | Database & backend connection issues | docs/ |
| [backend/database/CHANGELOG.md](../backend/database/CHANGELOG.md) | Database schema changes | backend/ |
| [SEEDERS_README.md](SEEDERS_README.md) | Database seeders overview | docs/ |

### 4. Frontend (React)

| File | Description | Location |
|------|-------------|----------|
| [frontend/README.md](../frontend/README.md) | React setup and scripts | frontend/ |

### 5. Authentication & Configuration

| File | Description | Audience |
|------|-------------|----------|
| [GOOGLE_OAUTH_SETUP.md](GOOGLE_OAUTH_SETUP.md) | Google Cloud Console setup for OAuth | Developers/Admins |
| [STUDENT_TOKEN_GUIDE.md](STUDENT_TOKEN_GUIDE.md) | Generate student API tokens for testing | Developers/QA |

### 6. Testing

| File | Description | Audience |
|------|-------------|----------|
| [TESTING_GUIDE.md](TESTING_GUIDE.md) | Backend/frontend/e2e testing | Developers/QA |
| [VERIFICATION_REPORT.md](VERIFICATION_REPORT.md) | System verification and validation | QA, Stakeholders |

### 7. Development & Maintenance

| File | Description | Audience |
|------|-------------|----------|
| [CHANGELOG.md](CHANGELOG.md) | Version history and changes | All |
| [docs/SEEDERS_README.md](SEEDERS_README.md) | Database seeders overview | Developers |

---

## Recommended Reading Path

### For New Developers

1. **Start here**: [README.md](../README.md)
2. **Then this**: [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md)
3. **Full details**: [COMPLETE_DOCUMENTATION.md](COMPLETE_DOCUMENTATION.md)
4. **Coding standards**: [conventions.md](conventions.md)

### For Setting Up Production

1. [backend/CPANEL_DEPLOYMENT.md](../backend/CPANEL_DEPLOYMENT.md)
2. [GOOGLE_OAUTH_SETUP.md](GOOGLE_OAUTH_SETUP.md)

### For Debugging Issues

1. [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) - General troubleshooting
2. [SETUP_TROUBLESHOOTING.md](SETUP_TROUBLESHOOTING.md) - Backend setup issues
3. [backend/MODULE_CREATION_TROUBLESHOOTING.md](../backend/MODULE_CREATION_TROUBLESHOOTING.md) - Module creation issues

---

## File Location Summary

```
2025-g6-tracks/
├── README.md                          # Quick start
├── docs/                              # Main documentation
│   ├── README.md                      # This file - Master index
│   ├── COMPLETE_DOCUMENTATION.md      # Comprehensive guide (overview only)
│   ├── INSTALLATION_MANUAL.md         # ⭐ Detailed installation (canonical)
│   ├── TROUBLESHOOTING_GUIDE.md       # General troubleshooting
│   ├── SETUP_TROUBLESHOOTING.md       # Backend setup troubleshooting
│   ├── BACKEND_README.md              # Backend quick reference
│   ├── SEEDERS_README.md              # Database seeders
│   ├── architecture.md                # Technical architecture
│   ├── architecture_appendix.md       # API routes, tests
│   ├── use_cases_and_flows.md         # Feature flows
│   ├── conventions.md                 # Coding standards
│   ├── GOOGLE_OAUTH_SETUP.md          # OAuth configuration
│   ├── STUDENT_TOKEN_GUIDE.md         # Token generation
│   ├── TESTING_GUIDE.md               # Testing procedures
│   ├── VERIFICATION_REPORT.md         # System verification
│   └── CHANGELOG.md                   # Version history
├── backend/                           # Backend-specific docs
│   ├── README.md                      # Laravel default
│   ├── CPANEL_DEPLOYMENT.md           # Production deployment
│   ├── API_FILTERING_SORTING.md       # API filtering
│   ├── MODULE_CREATION_TROUBLESHOOTING.md  # Module creation issues
│   └── database/
│       └── CHANGELOG.md               # Schema changes
└── frontend/                          # Frontend-specific docs
    └── README.md                      # React setup
```

---

## Canonical Documentation Sources

To avoid confusion with overlapping content, here's what to look at:

| Need | Go To |
|------|-------|
| **Installation** | [INSTALLATION_MANUAL.md](INSTALLATION_MANUAL.md) |
| **Setup errors** | [SETUP_TROUBLESHOOTING.md](SETUP_TROUBLESHOOTING.md) |
| **Runtime errors** | [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) |
| **Architecture** | [architecture.md](architecture.md) |
| **API details** | [architecture_appendix.md](architecture_appendix.md) |
| **Testing** | [TESTING_GUIDE.md](TESTING_GUIDE.md) |

## Notes

- **INSTALLATION_MANUAL.md** is the single source for setup instructions
- **COMPLETE_DOCUMENTATION.md** links to others rather than duplicating
- **SETUP_TROUBLESHOOTING.md** focuses on errors, not setup steps
- Backend-specific troubleshooting stays in `backend/` folder

---

**Document Version**: 1.0  
**Maintained By**: Group 6 Development Team  
**Last Updated**: 2026-02-28
