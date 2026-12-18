<?php
// Uso: php bin/crear-clave.php
// Genera la APP_KEY y el hash de la contraseña del organizador para el archivo .env
declare(strict_types=1);

fwrite(STDOUT, "Contraseña del organizador: ");
$clave = trim((string) fgets(STDIN));
if (strlen($clave) < 10) {
    fwrite(STDERR, "Usa al menos 10 caracteres.\n");
    exit(1);
}
echo "\nCopia estas líneas en tu .env (o en los secretos de GitHub):\n\n";
echo 'APP_KEY=' . bin2hex(random_bytes(32)) . "\n";
echo "ADMIN_CLAVE_HASH='" . password_hash($clave, PASSWORD_DEFAULT) . "'\n";
