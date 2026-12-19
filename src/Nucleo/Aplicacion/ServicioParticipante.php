<?php
declare(strict_types=1);

namespace App\Nucleo\Aplicacion;

use App\Nucleo\Dominio\Deseos;
use App\Nucleo\Dominio\ErrorApp;
use App\Nucleo\Infraestructura\Cifrado;
use App\Nucleo\Infraestructura\Enlaces;
use App\Nucleo\Infraestructura\RepositorioEvento;

/** Casos de uso del participante: solo puede ver lo suyo. */
final class ServicioParticipante
{
    private const INVALIDO = 'Este enlace ya no es válido. Pide uno nuevo a quien organiza.';

    public function __construct(
        private readonly RepositorioEvento $repo,
        private readonly Cifrado $cifrado,
        private readonly Enlaces $enlaces,
    ) {
    }

    /** Solo saluda: no revela ni marca la consulta. @return array<string, mixed> */
    public function bienvenida(string $token): array
    {
        [$p, $ev] = $this->identificar($token);
        // Los alias de los demás participantes alimentan la ruleta; son la lista pública del juego.
        $otros = [];
        foreach ($this->repo->participantes((int) $ev['id']) as $otro) {
            if ((int) $otro['id'] !== (int) $p['id']) {
                $otros[] = $otro['alias_id'];
            }
        }
        return [
            'nombre' => $p['nombre'],
            'evento' => $ev['nombre'],
            'nota' => $ev['nota'],
            'tema' => $ev['tema'],
            'consulto' => $p['primera_consulta'] !== null,
            'deseos' => Deseos::lista((string) $p['deseos']),
            'alias' => $otros,
        ];
    }

    /** @return array<string, mixed> */
    public function revelar(string $token): array
    {
        [$p, $ev] = $this->identificar($token);
        $id = (int) $ev['id'];
        $version = (int) $ev['version_sorteo'];
        $cifrado = $this->repo->asignacionCifrada($id, $version, (int) $p['id']);
        if ($cifrado === null) {
            throw new ErrorApp(self::INVALIDO, 404);
        }
        $recibe = $this->repo->participante((int) $this->cifrado->descifrar($cifrado, "$id|$version|{$p['id']}"));
        if ($recibe === null) {
            throw new ErrorApp(self::INVALIDO, 404);
        }
        $this->repo->marcarConsulta((int) $p['id']);
        $respuesta = ['alias_id' => $recibe['alias_id'], 'tema' => $ev['tema'], 'deseos' => Deseos::lista((string) $recibe['deseos'])];
        if ((bool) $ev['mostrar_nombre']) {
            $respuesta['nombre'] = $recibe['nombre'];
        }
        return $respuesta;
    }

    /**
     * Cada persona deja sus propias ideas de regalo desde su enlace.
     *
     * @return list<string>
     */
    public function guardarDeseos(string $token, mixed $texto): array
    {
        [$p] = $this->identificar($token);
        $limpio = Deseos::limpiar($texto);
        $this->repo->actualizarDeseos((int) $p['id'], $limpio);
        return Deseos::lista($limpio);
    }

    /** @return array{array<string, mixed>, array<string, mixed>} */
    private function identificar(string $token): array
    {
        $p = $this->repo->participantePorClave(Enlaces::clavePublicaDe($token));
        $ev = $p === null ? null : $this->repo->evento((int) $p['evento_id']);
        if ($p === null || $ev === null || $ev['estado'] !== 'sorteado'
            || !$this->enlaces->esValido($token, (int) $ev['id'], (int) $ev['version_sorteo'])) {
            throw new ErrorApp(self::INVALIDO, 404);
        }
        return [$p, $ev];
    }
}
