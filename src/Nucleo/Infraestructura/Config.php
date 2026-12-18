<?php
declare(strict_types=1);

namespace App\Nucleo\Infraestructura;

/** Configuración por variables de entorno; en desarrollo también lee el archivo .env. */
final class Config
{
    /** @var array<string, string> */
    private array $valores = [];

    public function __construct(?string $archivoEnv = null)
    {
        if ($archivoEnv !== null && is_file($archivoEnv)) {
            foreach (file($archivoEnv, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $linea) {
                $linea = trim($linea);
                if ($linea === '' || $linea[0] === '#' || !str_contains($linea, '=')) {
                    continue;
                }
                [$k, $v] = explode('=', $linea, 2);
                $v = trim($v);
                if (strlen($v) >= 2 && ($v[0] === '"' || $v[0] === "'") && $v[strlen($v) - 1] === $v[0]) {
                    $v = substr($v, 1, -1);
                }
                $this->valores[trim($k)] = $v;
            }
        }
    }

    public function obtener(string $clave, string $porDefecto = ''): string
    {
        $v = getenv($clave);
        if ($v !== false && $v !== '') {
            return $v;
        }
        return $this->valores[$clave] ?? $porDefecto;
    }

    public function exigir(string $clave): string
    {
        $v = $this->obtener($clave);
        if ($v === '') {
            throw new \RuntimeException("Falta la variable de configuración $clave");
        }
        return $v;
    }

    public function esProduccion(): bool
    {
        return $this->obtener('APP_ENV', 'desarrollo') === 'produccion';
    }
}
