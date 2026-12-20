#!/bin/sh
# Starts one role of the API image (docs/deploy.md). Settings come from the environment, so the
# caches are built here, at start, and not in the image.
set -eu

php artisan config:cache
php artisan route:cache
php artisan event:cache

case "${1:-web}" in
  web)
    # --isolated takes a lock, so two tasks starting during a deploy do not migrate together. The
    # lock lives in the cache table, which the first migration creates, so a first start skips it.
    if php artisan db:table cache_locks >/dev/null 2>&1; then
      php artisan migrate --force --isolated
    else
      php artisan migrate --force
    fi
    if [ "${PATCHWELL_DEMO_RESET:-false}" = "true" ]; then
      php artisan patchwell:demo-reset --if-empty
    fi
    exec frankenphp run --config /etc/frankenphp/Caddyfile
    ;;
  scheduler)
    exec php artisan schedule:work
    ;;
  queue)
    exec php artisan queue:work --tries=3 --backoff=10 --max-time=3600
    ;;
  *)
    exec "$@"
    ;;
esac
