<?php
declare(strict_types=1);

namespace App\Nucleo\Infraestructura;

/**
 * Enlaces personales firmados. El token no se guarda en ninguna parte:
 * se recalcula con la llave de la app, y deja de servir cuando cambia la versión del sorteo.
 */
final class Enlaces
{
    public const PATRON = '[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}';

    private string $llave;

    public function __construct(string $llaveApp)
    {
        $this->llave = hash_hkdf('sha256', $llaveApp, 32, 'enlaces');
    }

    public static function nuevaClavePublica(): string
    {
        return self::b64(random_bytes(12));
    }

    public function token(string $clavePublica, int $eventoId, int $version): string
    {
        return $clavePublica . '.' . $this->firma($clavePublica, $eventoId, $version);
    }

    public function esValido(string $token, int $eventoId, int $version): bool
    {
        [$clave, $firma] = array_pad(explode('.', $token, 2), 2, '');
        return hash_equals($this->firma($clave, $eventoId, $version), $firma);
    }

    public static function clavePublicaDe(string $token): string
    {
        return explode('.', $token, 2)[0];
    }

    private function firma(string $clavePublica, int $eventoId, int $version): string
    {
        return self::b64(substr(hash_hmac('sha256', "enlace|$eventoId|$version|$clavePublica", $this->llave, true), 0, 16));
    }

    private static function b64(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }
}
