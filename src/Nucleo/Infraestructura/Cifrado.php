<?php
declare(strict_types=1);

namespace App\Nucleo\Infraestructura;

/** Cifra la asignación para que no se lea al abrir la base de datos o un respaldo. */
final class Cifrado
{
    private string $llave;

    public function __construct(string $llaveApp)
    {
        $this->llave = hash_hkdf('sha256', $llaveApp, 32, 'asignacion');
    }

    public function cifrar(string $texto, string $contexto): string
    {
        $iv = random_bytes(12);
        $cifrado = openssl_encrypt($texto, 'aes-256-gcm', $this->llave, OPENSSL_RAW_DATA, $iv, $etiqueta, $contexto);
        if ($cifrado === false) {
            throw new \RuntimeException('No se pudo cifrar');
        }
        return base64_encode($iv . $etiqueta . $cifrado);
    }

    public function descifrar(string $dato, string $contexto): string
    {
        $crudo = base64_decode($dato, true);
        if ($crudo === false || strlen($crudo) < 29) {
            throw new \RuntimeException('Dato cifrado inválido');
        }
        $texto = openssl_decrypt(substr($crudo, 28), 'aes-256-gcm', $this->llave, OPENSSL_RAW_DATA, substr($crudo, 0, 12), substr($crudo, 12, 16), $contexto);
        if ($texto === false) {
            throw new \RuntimeException('No se pudo descifrar');
        }
        return $texto;
    }
}
