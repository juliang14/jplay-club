<?php
declare(strict_types=1);

namespace App\Juegos\AmigoSecreto;

final class SinSolucion extends \RuntimeException
{
    /** @param list<int> $sinOpciones participantes que quedaron sin nadie a quien regalar */
    public function __construct(public readonly array $sinOpciones = [])
    {
        parent::__construct('No existe un sorteo que cumpla todas las reglas.');
    }
}
