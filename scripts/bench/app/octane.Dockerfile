# The query, plus Octane: the application stays in memory, in 8 workers, with its connections.
FROM pwbench-query
USER root
RUN composer require laravel/octane:2.28.0 laminas/laminas-diactoros:3.10.2 symfony/psr-http-message-bridge:8.2.2 \
        --update-no-dev --no-scripts --prefer-dist --no-interaction --no-progress \
    && composer dump-autoload --optimize --classmap-authoritative --no-dev \
    && cp vendor/laravel/octane/src/Commands/stubs/frankenphp-worker.php public/ \
    && sed -i 's|exec frankenphp run .*|exec php artisan octane:frankenphp --host=0.0.0.0 --port=8080 --workers="${OCTANE_WORKERS:-8}" --max-requests="${OCTANE_MAX_REQUESTS:-1000}"|' docker/entrypoint.sh \
    && grep -c octane:frankenphp docker/entrypoint.sh \
    && chown -R www-data:www-data storage bootstrap/cache
USER www-data
