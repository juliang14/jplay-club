FROM php:8.3-apache

RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
 && echo "expose_php = Off" > "$PHP_INI_DIR/conf.d/app.ini" \
 && echo "ServerTokens Prod\nServerSignature Off" > /etc/apache2/conf-enabled/seguridad.conf

COPY docker/vhost.conf /etc/apache2/sites-available/000-default.conf
COPY . /var/www/app

# Los datos viven fuera de la carpeta pública, en un volumen.
RUN mkdir -p /datos && chown www-data:www-data /datos
ENV DATA_DIR=/datos
VOLUME /datos

HEALTHCHECK --interval=30s --timeout=5s CMD curl -fsS http://localhost/api/salud || exit 1
