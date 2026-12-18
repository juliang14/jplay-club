<?php
declare(strict_types=1);

namespace App\Nucleo\Dominio;

/** Error de negocio: su mensaje sí se le muestra al usuario. */
final class ErrorApp extends \RuntimeException
{
    public function __construct(string $mensaje, public readonly int $estadoHttp = 400)
    {
        parent::__construct($mensaje);
    }
}
