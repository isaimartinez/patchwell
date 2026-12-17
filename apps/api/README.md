# Patchwell API

Laravel 13 on PHP 8.5. SQLite locally, PostgreSQL in CI and production.

```bash
composer setup   # install, create .env and the SQLite file, migrate
composer dev     # http://localhost:8000, health check at /up
composer test
composer lint    # `composer format` fixes what it finds
composer analyse
```

Routes are served under `/api/v1`.
