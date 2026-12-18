<?php
declare(strict_types=1);

namespace App\Juegos\AmigoSecreto;

/**
 * Motor puro del amigo secreto: no conoce base de datos ni HTTP.
 *
 * 1. Baraja (Fisher-Yates con azar criptográfico) y acepta solo si cumple las reglas.
 *    Así todas las soluciones válidas tienen la misma probabilidad.
 * 2. Si se agotan los intentos, busca con retroceso (backtracking).
 * 3. Si no hay solución, lanza SinSolucion.
 */
final class MotorSorteo
{
    private const INTENTOS_BARAJADO = 3000;

    /**
     * @param list<int>             $ids
     * @param array<string, true>   $prohibidos        claves "da>recibe" que no se permiten
     * @param bool                  $sinParejasCruzadas evita que A regale a B y B a A
     * @return array<int, int> mapa da => recibe
     */
    public function sortear(array $ids, array $prohibidos = [], bool $sinParejasCruzadas = false): array
    {
        $ids = array_values(array_unique($ids));
        $n = count($ids);
        if ($n < 2 || ($sinParejasCruzadas && $n < 3)) {
            throw new SinSolucion();
        }

        $opciones = [];
        $sinOpciones = [];
        foreach ($ids as $da) {
            $opciones[$da] = [];
            foreach ($ids as $recibe) {
                if ($da !== $recibe && !isset($prohibidos["$da>$recibe"])) {
                    $opciones[$da][] = $recibe;
                }
            }
            if ($opciones[$da] === []) {
                $sinOpciones[] = $da;
            }
        }
        if ($sinOpciones !== []) {
            throw new SinSolucion($sinOpciones);
        }

        for ($i = 0; $i < self::INTENTOS_BARAJADO; $i++) {
            $barajado = $this->barajar($ids);
            $mapa = array_combine($ids, $barajado);
            if ($this->esValido($mapa, $prohibidos, $sinParejasCruzadas)) {
                return $mapa;
            }
        }

        // Respaldo: retroceso, empezando por quien tiene menos opciones.
        $orden = $ids;
        usort($orden, static fn (int $a, int $b): int => count($opciones[$a]) <=> count($opciones[$b]));
        foreach ($opciones as $da => $lista) {
            $opciones[$da] = $this->barajar($lista);
        }
        $mapa = [];
        $usados = [];
        if ($this->retroceso(0, $orden, $opciones, $mapa, $usados, $sinParejasCruzadas)) {
            return $mapa;
        }
        throw new SinSolucion();
    }

    /**
     * @param array<int, int>     $mapa
     * @param array<string, true> $prohibidos
     */
    public function esValido(array $mapa, array $prohibidos, bool $sinParejasCruzadas): bool
    {
        foreach ($mapa as $da => $recibe) {
            if ($da === $recibe || isset($prohibidos["$da>$recibe"])) {
                return false;
            }
            if ($sinParejasCruzadas && ($mapa[$recibe] ?? null) === $da) {
                return false;
            }
        }
        return true;
    }

    /**
     * @param list<int>             $orden
     * @param array<int, list<int>> $opciones
     * @param array<int, int>       $mapa
     * @param array<int, true>      $usados
     */
    private function retroceso(int $pos, array $orden, array $opciones, array &$mapa, array &$usados, bool $sinCruce): bool
    {
        if ($pos === count($orden)) {
            return true;
        }
        $da = $orden[$pos];
        foreach ($opciones[$da] as $recibe) {
            if (isset($usados[$recibe])) {
                continue;
            }
            if ($sinCruce && ($mapa[$recibe] ?? null) === $da) {
                continue;
            }
            $mapa[$da] = $recibe;
            $usados[$recibe] = true;
            if ($this->retroceso($pos + 1, $orden, $opciones, $mapa, $usados, $sinCruce)) {
                return true;
            }
            unset($mapa[$da], $usados[$recibe]);
        }
        return false;
    }

    /**
     * @template T
     * @param list<T> $lista
     * @return list<T>
     */
    private function barajar(array $lista): array
    {
        for ($i = count($lista) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$lista[$i], $lista[$j]] = [$lista[$j], $lista[$i]];
        }
        return $lista;
    }
}
