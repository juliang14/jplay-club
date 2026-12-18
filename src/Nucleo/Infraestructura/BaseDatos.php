<?php
declare(strict_types=1);

namespace App\Nucleo\Infraestructura;

use PDO;

final class BaseDatos
{
    public static function abrir(string $carpetaDatos, string $carpetaMigraciones): PDO
    {
        if (!is_dir($carpetaDatos) && !mkdir($carpetaDatos, 0770, true) && !is_dir($carpetaDatos)) {
            throw new \RuntimeException('No se pudo crear la carpeta de datos');
        }
        $pdo = new PDO('sqlite:' . $carpetaDatos . '/juegos.sqlite');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA journal_mode = WAL');
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA busy_timeout = 5000');
        self::migrar($pdo, $carpetaMigraciones);
        return $pdo;
    }

    private static function migrar(PDO $pdo, string $carpeta): void
    {
        $pdo->exec('CREATE TABLE IF NOT EXISTS schema_migrations (archivo TEXT PRIMARY KEY, aplicada_en TEXT NOT NULL)');
        $aplicadas = $pdo->query('SELECT archivo FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN);
        $archivos = glob($carpeta . '/*.sql') ?: [];
        sort($archivos);
        foreach ($archivos as $ruta) {
            $nombre = basename($ruta);
            if (in_array($nombre, $aplicadas, true)) {
                continue;
            }
            $pdo->beginTransaction();
            $pdo->exec((string) file_get_contents($ruta));
            $pdo->prepare('INSERT INTO schema_migrations (archivo, aplicada_en) VALUES (?, ?)')
                ->execute([$nombre, gmdate('c')]);
            $pdo->commit();
        }
    }
}
