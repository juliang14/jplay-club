<?php
declare(strict_types=1);

use App\Nucleo\Dominio\ErrorApp;
use App\Nucleo\Infraestructura\Enlaces;

$ruta = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// Con el servidor de desarrollo de PHP, los archivos estáticos se sirven tal cual.
if (PHP_SAPI === 'cli-server' && $ruta !== '/index.php' && is_file(__DIR__ . $ruta)) {
    return false;
}

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'self'; img-src 'self' data: https://cdnjs.cloudflare.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");

if (!str_starts_with($ruta, '/api/')) {
    $vista = match (true) {
        $ruta === '/' => 'inicio.html',
        $ruta === '/admin' => 'admin.html',
        str_starts_with($ruta, '/j/') => 'participante.html',
        default => null,
    };
    if ($vista === null) {
        http_response_code(404);
        $vista = 'inicio.html';
    }
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    // Cada archivo de assets lleva su versión en la dirección: así el navegador y Cloudflare
    // no siguen mostrando el diseño anterior después de un despliegue.
    $html = (string) file_get_contents(dirname(__DIR__) . '/vistas/' . $vista);
    echo preg_replace_callback(
        '#/assets/[\\w./-]+\\.(?:css|js)#',
        static fn (array $m): string => $m[0] . '?v=' . (@filemtime(__DIR__ . $m[0]) ?: 0),
        $html
    );
    return;
}

// ---------- API ----------
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function responder(mixed $datos, int $estado = 200): never
{
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** @return array<string, mixed> */
function cuerpo(): array
{
    $crudo = (string) file_get_contents('php://input');
    if ($crudo === '') {
        return [];
    }
    $datos = json_decode($crudo, true);
    if (!is_array($datos)) {
        throw new ErrorApp('La petición no es válida.');
    }
    return $datos;
}

function ipCliente(): string
{
    return (string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? 'desconocida');
}

try {
    if ($ruta === '/api/salud') {
        responder(['ok' => true]);
    }

    require dirname(__DIR__) . '/src/arranque.php';
    $app = arrancar();
    $config = $app['config'];
    $limite = $app['limite'];
    $ip = ipCliente();

    // ----- Participante -----
    if (preg_match('#^/api/j/(' . Enlaces::PATRON . ')(/revelar|/deseos)?$#', $ruta, $m) === 1) {
        if ($limite->cuenta("j|$ip", 60) >= 120) {
            throw new ErrorApp('Demasiadas consultas. Espera un minuto e intenta de nuevo.', 429);
        }
        $limite->registrar("j|$ip");
        if (!isset($m[2]) && $metodo === 'GET') {
            responder($app['participante']->bienvenida($m[1]));
        }
        if (($m[2] ?? '') === '/revelar' && $metodo === 'POST') {
            responder($app['participante']->revelar($m[1]));
        }
        if (($m[2] ?? '') === '/deseos' && $metodo === 'PUT') {
            responder(['deseos' => $app['participante']->guardarDeseos($m[1], cuerpo()['deseos'] ?? '')]);
        }
        throw new ErrorApp('Método no permitido.', 405);
    }
    if (str_starts_with($ruta, '/api/j/')) {
        throw new ErrorApp('Este enlace ya no es válido. Pide uno nuevo a quien organiza.', 404);
    }

    // ----- Organizador -----
    if (!str_starts_with($ruta, '/api/admin/')) {
        throw new ErrorApp('No encontrado.', 404);
    }
    $seguro = $config->esProduccion();
    session_name('pj_sesion');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict', 'secure' => $seguro]);
    session_start();

    // Toda modificación exige una cabecera propia: un formulario de otro sitio no puede enviarla.
    if ($metodo !== 'GET' && ($_SERVER['HTTP_X_PJ'] ?? '') !== '1') {
        throw new ErrorApp('Petición rechazada.', 403);
    }

    if ($ruta === '/api/admin/login' && $metodo === 'POST') {
        if ($limite->cuenta("login|$ip", 60) >= 5) {
            throw new ErrorApp('Demasiados intentos. Espera un minuto.', 429);
        }
        $d = cuerpo();
        $usuarioOk = hash_equals($config->exigir('ADMIN_USUARIO'), (string) ($d['usuario'] ?? ''));
        $claveOk = password_verify((string) ($d['clave'] ?? ''), $config->exigir('ADMIN_CLAVE_HASH'));
        if (!$usuarioOk || !$claveOk) {
            $limite->registrar("login|$ip");
            throw new ErrorApp('Usuario o contraseña incorrectos.', 401);
        }
        session_regenerate_id(true);
        $_SESSION['organizador'] = true;
        responder(['ok' => true]);
    }
    if ($ruta === '/api/admin/logout' && $metodo === 'POST') {
        $_SESSION = [];
        session_destroy();
        responder(['ok' => true]);
    }
    if (($_SESSION['organizador'] ?? false) !== true) {
        throw new ErrorApp('Inicia sesión.', 401);
    }
    session_write_close();

    $org = $app['organizador'];
    $urlBase = $config->obtener('APP_URL');
    if ($urlBase === '') {
        $proto = $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ((($_SERVER['HTTPS'] ?? '') === 'on') ? 'https' : 'http');
        $urlBase = $proto . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
    }
    $accion = substr($ruta, strlen('/api/admin/'));

    if ($accion === 'evento' && $metodo === 'GET') {
        responder($org->estado($urlBase));
    }
    if ($accion === 'evento' && $metodo === 'PUT') {
        $org->guardarEvento(cuerpo());
    } elseif ($accion === 'participantes' && $metodo === 'POST') {
        $org->agregarParticipante(cuerpo());
    } elseif ($accion === 'participantes/importar' && $metodo === 'POST') {
        $org->importar(array_values((array) (cuerpo()['lista'] ?? [])));
    } elseif (preg_match('#^participantes/(\d+)$#', $accion, $m) === 1 && $metodo === 'PUT') {
        $org->editarParticipante((int) $m[1], cuerpo());
    } elseif (preg_match('#^participantes/(\d+)$#', $accion, $m) === 1 && $metodo === 'DELETE') {
        $org->eliminarParticipante((int) $m[1]);
    } elseif ($accion === 'exclusiones' && $metodo === 'PUT') {
        $org->guardarGrupos(cuerpo()['grupos'] ?? null);
    } elseif ($accion === 'sorteo' && $metodo === 'POST') {
        $org->sortear();
    } elseif ($accion === 'sorteo/resultado' && $metodo === 'POST') {
        responder(['pares' => $org->resultado()]);
    } elseif ($accion === 'reinicio' && $metodo === 'POST') {
        $org->reiniciar((string) (cuerpo()['confirmacion'] ?? ''));
    } else {
        throw new ErrorApp('No encontrado.', 404);
    }
    responder($org->estado($urlBase));
} catch (ErrorApp $e) {
    responder(['error' => $e->getMessage()], $e->estadoHttp);
} catch (Throwable $e) {
    error_log('plataforma-juegos: ' . get_class($e) . ': ' . $e->getMessage() . ' en ' . $e->getFile() . ':' . $e->getLine());
    responder(['error' => 'Error interno del servidor.'], 500);
}
