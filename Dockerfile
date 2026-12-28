FROM php:8.4-apache
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev \
    && docker-php-ext-install pdo_pgsql \
    && rm -rf /var/lib/apt/lists/* \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && sed -i 's/^Listen 80$/Listen 10000/' /etc/apache2/ports.conf \
    && sed -i 's/:80>/:10000>/' /etc/apache2/sites-available/000-default.conf \
    && mkdir /var/www/data && chown www-data:www-data /var/www/data
WORKDIR /var/www
COPY mail.php identity.php verification-mail.php auth.php storage.php team.php ./
COPY public/api.php html/api.php
RUN php -l mail.php && php -l identity.php && php -l verification-mail.php && php -l auth.php && php -l storage.php && php -l team.php && php -l html/api.php
ENV BOLO_HOSTED=1
EXPOSE 10000
