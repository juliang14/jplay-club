<?php
declare(strict_types=1);

use App\Juegos\AmigoSecreto\AmigoSecreto;
use App\Nucleo\Aplicacion\ServicioOrganizador;
use App\Nucleo\Aplicacion\ServicioParticipante;
use App\Nucleo\Infraestructura\BaseDatos;
use App\Nucleo\Infraestructura\Cifrado;
use App\Nucleo\Infraestructura\Config;
use App\Nucleo\Infraestructura\Enlaces;
use App\Nucleo\Infraestructura\LimiteIntentos;
use App\Nucleo\Infraestructura\RepositorioEvento;

require __DIR__ . '/autoload.php';

/**
 * Arma la aplicación. Aquí se registran los juegos: agregar uno nuevo es sumar una línea.
 *
 * @return array{config: Config, organizador: ServicioOrganizador, participante: ServicioParticipante, limite: LimiteIntentos}
 */
function arrancar(?string $carpetaDatos = null): array
{
    $raiz = dirname(__DIR__);
    $config = new Config($raiz . '/.env');
    $llave = $config->exigir('APP_KEY');
    if (strlen($llave) < 32) {
        throw new RuntimeException('APP_KEY debe tener al menos 32 caracteres');
    }
    $datos = $carpetaDatos ?? $config->obtener('DATA_DIR', $raiz . '/datos');
    $pdo = BaseDatos::abrir($datos, $raiz . '/database/migrations');
    $repo = new RepositorioEvento($pdo);
    $cifrado = new Cifrado($llave);
    $enlaces = new Enlaces($llave);
    $juegos = ['amigo-secreto' => new AmigoSecreto()];

    return [
        'config' => $config,
        'organizador' => new ServicioOrganizador($repo, $cifrado, $enlaces, $juegos, $datos),
        'participante' => new ServicioParticipante($repo, $cifrado, $enlaces),
        'limite' => new LimiteIntentos($pdo),
    ];
}
