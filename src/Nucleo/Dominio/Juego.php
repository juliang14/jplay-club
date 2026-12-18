<?php
declare(strict_types=1);

namespace App\Nucleo\Dominio;

/**
 * Contrato que implementa cada juego de la plataforma.
 * El núcleo solo conoce esta interfaz, nunca un juego en particular.
 */
interface Juego
{
    public function id(): string;

    /**
     * Genera el resultado completo del juego.
     *
     * @param list<int>            $participantes ids de los participantes
     * @param list<list<int>>      $grupos        grupos cuyos miembros no pueden salir entre sí
     * @param array<string, mixed> $config        configuración del evento
     * @return array<int, int> mapa "quién da" => "quién recibe"
     */
    public function generar(array $participantes, array $grupos, array $config): array;
}
