# The API image for the public demo (docs/deploy.md). FrankenPHP serves `public/` on port 8080.
# One image, three roles: `web`, `scheduler` and `queue` (docker/entrypoint.sh).
FROM dunglas/frankenphp:1.14-php8.5-trixie

RUN install-php-extensions pdo_pgsql pcntl opcache intl bcmath zip

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

ENV APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr \
    LOG_LEVEL=info \
    SERVER_NAME=:8080 \
    COMPOSER_ALLOW_SUPERUSER=1

WORKDIR /app

COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction --no-progress

COPY . .
RUN composer dump-autoload --optimize --classmap-authoritative --no-dev \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && chmod +x docker/entrypoint.sh \
    && chown -R www-data:www-data storage bootstrap/cache /config/caddy /data/caddy

USER www-data
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=30s \
    CMD php -r 'exit(@file_get_contents("http://127.0.0.1:8080/up") === false ? 1 : 0);'

ENTRYPOINT ["docker/entrypoint.sh"]
CMD ["web"]
