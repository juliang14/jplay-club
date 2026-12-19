<?php
// Pruebas sin dependencias: php tests/run.php
declare(strict_types=1);

use App\Juegos\AmigoSecreto\AmigoSecreto;
use App\Juegos\AmigoSecreto\MotorSorteo;
use App\Juegos\AmigoSecreto\SinSolucion;
use App\Nucleo\Dominio\ErrorApp;

putenv('APP_KEY=' . str_repeat('k', 40));
require dirname(__DIR__) . '/src/arranque.php';

$fallos = 0;
$total = 0;
function comprobar(bool $condicion, string $nombre): void
{
    global $fallos, $total;
    $total++;
    if (!$condicion) {
        $fallos++;
        echo "  FALLA: $nombre\n";
    }
}
function lanza(callable $f, string $clase): bool
{
    try { $f(); } catch (Throwable $e) { return $e instanceof $clase; }
    return false;
}

echo "Motor del sorteo\n";
$motor = new MotorSorteo();
$ids = range(1, 17);
$ok = true;
for ($i = 0; $i < 3000; $i++) {
    $m = $motor->sortear($ids);
    $recibe = array_values($m);
    sort($recibe);
    $ok = $ok && $recibe === $ids && array_keys($m) === $ids;
    foreach ($m as $da => $r) { $ok = $ok && $da !== $r; }
}
comprobar($ok, '17 participantes: nadie se saca a sí mismo y todos reciben exactamente un regalo');

$juego = new AmigoSecreto();
$grupos = [[1, 2], [3, 4, 5, 6], [7, 8, 9]];
$ok = true;
for ($i = 0; $i < 2000; $i++) {
    $m = $juego->generar($ids, $grupos, ['sin_parejas_cruzadas' => true]);
    foreach ($grupos as $g) {
        foreach ($g as $a) { $ok = $ok && !in_array($m[$a], $g, true); }
    }
    foreach ($m as $da => $r) { $ok = $ok && $m[$r] !== $da && $da !== $r; }
    $ok = $ok && count(array_unique($m)) === 17;
}
comprobar($ok, 'respeta grupos de exclusión y evita parejas cruzadas');

comprobar(lanza(fn () => $juego->generar([1, 2, 3], [[1, 2, 3]], []), SinSolucion::class), 'detecta cuando todos están excluidos entre sí');
try { $juego->generar([1, 2, 3, 4], [[1, 2, 3, 4]], []); $sin = []; } catch (SinSolucion $e) { $sin = $e->sinOpciones; }
comprobar($sin === [1, 2, 3, 4], 'informa quién quedó sin opciones');
// Caso que obliga al retroceso: 1 solo puede dar a 2, y 3 solo puede dar a 2 → imposible.
comprobar(lanza(fn () => $motor->sortear([1, 2, 3], ['1>3' => true, '3>1' => true]), SinSolucion::class), 'detecta casos imposibles que no se ven a simple vista');
// Caso muy restringido con una única solución: ciclo 1→2→3→4→1.
$prohibidos = [];
foreach ([1, 2, 3, 4] as $a) { foreach ([1, 2, 3, 4] as $b) { if ($b !== ($a % 4) + 1) { $prohibidos["$a>$b"] = true; } } }
comprobar($motor->sortear([1, 2, 3, 4], $prohibidos) === [1 => 2, 2 => 3, 3 => 4, 4 => 1], 'encuentra la única solución posible');
comprobar(lanza(fn () => $motor->sortear([1]), SinSolucion::class), 'no sortea con una sola persona');

// Reparto parejo: con 4 personas hay 9 soluciones; cada una debe salir cerca de 1/9.
$conteo = [];
for ($i = 0; $i < 18000; $i++) { $k = implode(',', $motor->sortear([1, 2, 3, 4])); $conteo[$k] = ($conteo[$k] ?? 0) + 1; }
comprobar(count($conteo) === 9 && min($conteo) > 1700 && max($conteo) < 2300, 'todas las soluciones salen con la misma probabilidad');

echo "Flujo completo\n";
$tmp = sys_get_temp_dir() . '/pj-test-' . bin2hex(random_bytes(4));
$app = arrancar($tmp);
$org = $app['organizador'];
$par = $app['participante'];

comprobar(lanza(fn () => $org->sortear(), ErrorApp::class), 'no sortea con menos de 3 participantes');
comprobar(lanza(fn () => $org->resultado(), ErrorApp::class), 'sin sorteo no hay resultado que ver');
$lista = [];
foreach (range(1, 17) as $i) {
    $lista[] = ['nombre' => "Persona $i", 'categoria' => $i <= 9 ? 'adulto' : 'nino', 'alias_id' => "P$i"];
}
$org->importar($lista);
comprobar(lanza(fn () => $org->agregarParticipante(['nombre' => 'Otra', 'categoria' => 'adulto', 'alias_id' => 'P1']), ErrorApp::class), 'no permite repetir país');
comprobar(lanza(fn () => $org->agregarParticipante(['nombre' => 'Persona 1', 'categoria' => 'adulto', 'alias_id' => 'ZZ']), ErrorApp::class), 'no permite repetir nombre');
comprobar(lanza(fn () => $org->importar([['nombre' => 'Nueva', 'categoria' => 'adulto', 'alias_id' => 'N1'], ['nombre' => 'Mala', 'categoria' => 'x', 'alias_id' => 'N2']]), ErrorApp::class)
    && count($org->estado('http://x')['participantes']) === 17, 'una importación con error no guarda nada');
comprobar(lanza(fn () => $org->importar([['nombre' => 'Hija', 'categoria' => 'nino', 'alias_id' => 'H1', 'tutor' => 'Nadie Así']]), ErrorApp::class) && count($org->estado('http://x')['participantes']) === 17, 'importar con un tutor que no existe no guarda nada');

$e = $org->estado('http://x');
comprobar(!isset($e['participantes'][0]['enlace']), 'antes de sortear no hay enlaces');
$primero = $e['participantes'][0]['id'];
$nino = $e['participantes'][10]['id'];
$otroNino = $e['participantes'][11]['id'];
$org->editarParticipante($primero, ['telefono' => '300 123 4567']);
comprobar($org->estado('http://x')['participantes'][0]['telefono'] === '573001234567', 'un celular colombiano queda con el indicativo 57');
$org->editarParticipante($primero, ['telefono' => '+1 (415) 555-0100']);
comprobar($org->estado('http://x')['participantes'][0]['telefono'] === '14155550100', 'acepta números con indicativo');
comprobar(lanza(fn () => $org->editarParticipante($primero, ['telefono' => '123']), ErrorApp::class), 'rechaza un número demasiado corto');
$org->editarParticipante($nino, ['tutor_id' => $primero]);
$org->editarParticipante($otroNino, ['tutor_id' => $primero]);
comprobar($org->estado('http://x')['participantes'][10]['tutor_id'] === $primero, 'un niño queda con su tutor');
comprobar(lanza(fn () => $org->editarParticipante($nino, ['tutor_id' => $nino]), ErrorApp::class), 'nadie es su propio tutor');
comprobar(lanza(fn () => $org->editarParticipante($e['participantes'][12]['id'], ['tutor_id' => $nino]), ErrorApp::class), 'quien tiene tutor no puede ser tutor');
comprobar(lanza(fn () => $org->editarParticipante($primero, ['tutor_id' => $e['participantes'][1]['id']]), ErrorApp::class), 'quien es tutor no puede tener tutor');
$idsReales = array_column($e['participantes'], 'id');
$org->guardarGrupos([['nombre' => 'Pareja', 'miembros' => [$idsReales[0], $idsReales[1]]]]);
$org->sortear();
$e = $org->estado('https://juegos.ejemplo.com');
comprobar($e['evento']['estado'] === 'sorteado', 'el evento queda sorteado');
comprobar(!str_contains(json_encode($e), 'recibe'), 'el panel no recibe asignaciones');
comprobar(lanza(fn () => $org->agregarParticipante(['nombre' => 'Tarde', 'categoria' => 'adulto', 'alias_id' => 'T1']), ErrorApp::class), 'sorteo bloqueado: no se agregan participantes');
$org->editarParticipante($otroNino, ['tutor_id' => null]);
comprobar($org->estado('http://x')['participantes'][11]['tutor_id'] === null, 'el tutor se puede corregir después de sortear');
$org->editarParticipante($primero, ['enviado' => true]);
$trasEnvio = $org->estado('http://x')['participantes'];
comprobar($trasEnvio[0]['enviado'] && $trasEnvio[10]['enviado'] && !$trasEnvio[11]['enviado'], 'enviar al tutor marca también a quien tiene a cargo');
comprobar(lanza(fn () => $org->editarParticipante($primero, ['nombre' => 'Otro', 'categoria' => 'adulto', 'alias_id' => 'P1']), ErrorApp::class), 'después de sortear no se cambia el nombre ni el país');

$tokens = [];
foreach ($e['participantes'] as $p) { $tokens[$p['id']] = substr($p['enlace'], strlen('https://juegos.ejemplo.com/j/')); }
$resultados = [];
$nombres = array_column($e['participantes'], 'nombre', 'id');
$aliasDe = array_column($e['participantes'], 'alias_id', 'id');
foreach ($tokens as $id => $t) {
    $b = $par->bienvenida($t);
    comprobar($b['nombre'] === $nombres[$id] && $b['consulto'] === false && count($b['alias']) === 16 && !in_array($aliasDe[$id], $b['alias'], true), "bienvenida correcta de {$nombres[$id]}");
    $resultados[$id] = $par->revelar($t)['alias_id'];
}
comprobar(count(array_unique($resultados)) === 17, 'cada persona recibe de exactamente una');
$ok = true;
foreach ($resultados as $id => $alias) { $ok = $ok && $alias !== $aliasDe[$id]; }
comprobar($ok, 'nadie se sacó a sí mismo');
comprobar($resultados[$idsReales[0]] !== $aliasDe[$idsReales[1]] && $resultados[$idsReales[1]] !== $aliasDe[$idsReales[0]], 'la pareja excluida no se sacó entre sí');
$ok = true;
foreach ($tokens as $id => $t) { $ok = $ok && $par->revelar($t)['alias_id'] === $resultados[$id]; }
comprobar($ok, 'volver a consultar devuelve siempre lo mismo');
$quienDa = array_key_first($tokens);
$recibeId = null;
foreach ($org->resultado() as $par0) { if ($par0['da'] === $quienDa) { $recibeId = $par0['recibe']; } }
$org->editarParticipante($recibeId, ['deseos' => "  - Libro de cocina \n\n• Audífonos  "]);
comprobar($par->revelar($tokens[$quienDa])['deseos'] === ['Libro de cocina', 'Audífonos'], 'quien regala ve las ideas que dejó el organizador');
comprobar($par->guardarDeseos($tokens[$recibeId], "Una bufanda\nChocolates") === ['Una bufanda', 'Chocolates']
    && $par->revelar($tokens[$quienDa])['deseos'] === ['Una bufanda', 'Chocolates']
    && $par->bienvenida($tokens[$recibeId])['deseos'] === ['Una bufanda', 'Chocolates'], 'cada persona puede dejar sus ideas desde su enlace');
comprobar(lanza(fn () => $par->guardarDeseos($tokens[$recibeId], str_repeat("idea\n", 9)), ErrorApp::class), 'no se aceptan más de 8 ideas');
comprobar(lanza(fn () => $par->guardarDeseos($alterado ?? 'x.y', 'algo'), ErrorApp::class), 'sin enlace válido no se guardan ideas');
$pares = $org->resultado();
$ok = count($pares) === 17;
foreach ($pares as $par0) { $ok = $ok && $resultados[$par0['da']] === $aliasDe[$par0['recibe']]; }
comprobar($ok, 'el resultado que ve el organizador coincide con lo que ve cada persona');
comprobar($par->bienvenida($tokens[array_key_first($tokens)])['consulto'] === true, 'al volver, la bienvenida avisa que ya consultó');

$e2 = $org->estado('http://x');
comprobar(count(array_filter($e2['participantes'], fn ($p) => $p['consulto'])) === 17, 'el panel ve quién ya consultó');
$nuevo = arrancar($tmp)['participante'];
$uno = array_key_first($tokens);
comprobar($nuevo->revelar($tokens[$uno])['alias_id'] === $resultados[$uno], 'el resultado persiste al reabrir la aplicación');

$t = $tokens[$uno];
$alterado = substr($t, 0, -1) . ($t[-1] === 'A' ? 'B' : 'A');
comprobar(lanza(fn () => $par->revelar($alterado), ErrorApp::class), 'un enlace alterado no revela nada');
$otro = $tokens[$idsReales[5]];
$mezcla = explode('.', $t)[0] . '.' . explode('.', $otro)[1];
comprobar(lanza(fn () => $par->bienvenida($mezcla), ErrorApp::class), 'no sirve la firma de otra persona');

comprobar(lanza(fn () => $org->reiniciar('si'), ErrorApp::class), 'reiniciar exige escribir REINICIAR');
$org->reiniciar('REINICIAR');
comprobar(lanza(fn () => $par->bienvenida($t), ErrorApp::class), 'tras reiniciar, el enlace viejo deja de servir');
$org->sortear();
comprobar(lanza(fn () => $par->revelar($t), ErrorApp::class), 'tras sortear de nuevo, el enlace viejo sigue sin servir');
$e3 = $org->estado('http://x');
comprobar(count(array_filter($e3['participantes'], fn ($p) => $p['consulto'])) === 0, 'el nuevo sorteo empieza sin consultas');
comprobar(count(glob($tmp . '/respaldos/*.sqlite') ?: []) >= 3, 'se respalda antes de sortear y de reiniciar');

// Limpieza
array_map('unlink', glob($tmp . '/respaldos/*') ?: []);
@rmdir($tmp . '/respaldos');
array_map('unlink', glob($tmp . '/*') ?: []);
@rmdir($tmp);

echo "\n" . ($total - $fallos) . " de $total comprobaciones correctas\n";
exit($fallos === 0 ? 0 : 1);
