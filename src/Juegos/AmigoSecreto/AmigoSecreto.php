<?php
declare(strict_types=1);

namespace App\Juegos\AmigoSecreto;

use App\Nucleo\Dominio\Juego;

final class AmigoSecreto implements Juego
{
    public function __construct(private readonly MotorSorteo $motor = new MotorSorteo())
    {
    }

    public function id(): string
    {
        return 'amigo-secreto';
    }

    public function generar(array $participantes, array $grupos, array $config): array
    {
        $prohibidos = [];
        foreach ($grupos as $miembros) {
            foreach ($miembros as $a) {
                foreach ($miembros as $b) {
                    if ($a !== $b) {
                        $prohibidos["$a>$b"] = true;
                    }
                }
            }
        }
        return $this->motor->sortear($participantes, $prohibidos, (bool) ($config['sin_parejas_cruzadas'] ?? false));
    }
}
