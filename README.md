# Student Track Selection System

## Description

This project is intended to streamline the process of specific track selection for Year 2 University of York students going onto Year 3. It allows a student to select their desired track, allows the administrator(s) to view or change that track for each student, and provides detailed analytics for each individual student's choice as well as overall selection statistics.

The repository is a monorepo that will contain two separate projects:

- `/frontend`: A React (JavaScript) single-page application that will serve as the user interface.
- `/backend`: A PHP/Laravel API that will handle all business logic and data persistence.

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen)](https://travis-ci.org/username/repo)

---

## Getting Started

This project is currently in the setup phase. The instructions below describe the ongoing selected technology stack.

### Selected Technology Stack

- **Frontend:** React (JavaScript)  
- **Backend:** PHP / Laravel  
- **Database:** MySQL  
- **Dependencies:** Node.js (for frontend), Composer (for backend).

### Installation & Execution

1. Clone the repository:
    ```bash
    git clone https://github.com/city-cs-msc/2025-g6-tracks.git
    ```

2. Install dependencies & F/B setup:

- For the backend: Navigate to `/backend` and run:
    ```bash
    cd backend
    cp .env.example .env  # Copy configuration
    composer install
    php artisan key:generate
    php artisan migrate:fresh --seed # Seeds initial Tracks & Modules
    php artisan serve
    ```

- For the frontend: Navigate to `/frontend` and run:
    ```bash
    cd frontend
    # Create local env file for API connection
    echo "REACT_APP_API_BASE_URL=http://127.0.0.1:8000" > .env.development
    npm install
    npm start
    ```

---

## Hosting (Production Environment)

The live application is currently maintained and hosted on a cPanel VPS' environment, provided by the university. All production deployments will target this server.

## Help

For any questions during the setup phase, please create an issue in the repository's "Issues" tab.

## Features

- Streamlined track selection for students.  
- Administrator functionality to view and modify student track selections.  
- Analytics for individual and overall track selections.

## Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository.  
2. Create a new branch (`git checkout -b feature/YourFeature`).  
3. Make your changes and commit them (`git commit -m 'Add some feature'`).  
4. Push to the branch (`git push origin feature/YourFeature`).  
5. Open a Pull Request.

## Authors

| Name                    | GitHub          |
| :---------------------- | :-------------- |
| Diogenis Skenderoglou   | @dskenderoglou  |
| Reis Lutoli             | @rlutoli        |
| Panos Charalampidis     | @pcharalampidis |
| Veronica Iwali Acha     | @vacha0         |
| Rrona Rama              | @rrama5         |
| Iulia-Patricia Chindris | @ichindris      |
| Lisa Rizvanolli         | @lrizvanolli    |

## License

This project is exclusively managed by GROUP 6 under the university’s guidelines.
