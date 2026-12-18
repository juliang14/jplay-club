<?php
declare(strict_types=1);

namespace App\Nucleo\Aplicacion;

use App\Juegos\AmigoSecreto\SinSolucion;
use App\Nucleo\Dominio\ErrorApp;
use App\Nucleo\Dominio\Juego;
use App\Nucleo\Infraestructura\Cifrado;
use App\Nucleo\Infraestructura\Enlaces;
use App\Nucleo\Infraestructura\RepositorioEvento;

/** Casos de uso del panel. Ninguno devuelve a quién le tocó quién. */
final class ServicioOrganizador
{
    /** @param array<string, Juego> $juegos juegos registrados, por id */
    public function __construct(
        private readonly RepositorioEvento $repo,
        private readonly Cifrado $cifrado,
        private readonly Enlaces $enlaces,
        private readonly array $juegos,
        private readonly string $carpetaDatos,
    ) {
    }

    /** @return array<string, mixed> */
    public function estado(string $urlBase): array
    {
        $ev = $this->repo->eventoActual();
        $sorteado = $ev['estado'] === 'sorteado';
        $participantes = [];
        foreach ($this->repo->participantes((int) $ev['id']) as $p) {
            $fila = [
                'id' => (int) $p['id'],
                'nombre' => $p['nombre'],
                'categoria' => $p['categoria'],
                'alias_id' => $p['alias_id'],
                'responsable' => $p['responsable'],
                'telefono' => $p['telefono'],
                'enviado' => $p['enviado_en'] !== null,
                'consulto' => $p['primera_consulta'] !== null,
                'primera_consulta' => $p['primera_consulta'],
            ];
            if ($sorteado) {
                $fila['enlace'] = rtrim($urlBase, '/') . '/j/' . $this->enlaces->token($p['clave_publica'], (int) $ev['id'], (int) $ev['version_sorteo']);
            }
            $participantes[] = $fila;
        }
        return [
            'evento' => [
                'nombre' => $ev['nombre'],
                'juego' => $ev['juego'],
                'tema' => $ev['tema'],
                'estado' => $ev['estado'],
                'nota' => $ev['nota'],
                'mostrar_nombre' => (bool) $ev['mostrar_nombre'],
                'sin_parejas_cruzadas' => (bool) $ev['sin_parejas_cruzadas'],
            ],
            'participantes' => $participantes,
            'grupos' => $this->repo->grupos((int) $ev['id']),
        ];
    }

    /** @param array<string, mixed> $d */
    public function guardarEvento(array $d): void
    {
        $ev = $this->repo->eventoActual();
        $campos = [];
        if (isset($d['nombre'])) {
            $campos['nombre'] = $this->texto($d['nombre'], 'El nombre del evento', 1, 80);
        }
        if (isset($d['nota'])) {
            $campos['nota'] = $this->texto($d['nota'], 'La nota', 0, 300);
        }
        if (isset($d['mostrar_nombre'])) {
            $campos['mostrar_nombre'] = $d['mostrar_nombre'] ? 1 : 0;
        }
        if (isset($d['sin_parejas_cruzadas'])) {
            if ($ev['estado'] !== 'borrador') {
                throw new ErrorApp('Esa regla solo se cambia antes de sortear.', 409);
            }
            $campos['sin_parejas_cruzadas'] = $d['sin_parejas_cruzadas'] ? 1 : 0;
        }
        $this->repo->actualizarEvento((int) $ev['id'], $campos);
    }

    /** @param array<string, mixed> $d */
    public function agregarParticipante(array $d): int
    {
        $ev = $this->exigirBorrador();
        [$nombre, $categoria, $alias, $responsable, $telefono] = $this->validarParticipante($d);
        try {
            return $this->repo->crearParticipante((int) $ev['id'], $nombre, $categoria, $alias, $responsable, $telefono);
        } catch (\PDOException $e) {
            throw $this->errorDuplicado($e, $nombre);
        }
    }

    /** @param array<string, mixed> $d */
    public function editarParticipante(int $id, array $d): void
    {
        $ev = $this->repo->eventoActual();
        $p = $this->repo->participante($id);
        if ($p === null || (int) $p['evento_id'] !== (int) $ev['id']) {
            throw new ErrorApp('Ese participante no existe.', 404);
        }
        if (array_key_exists('enviado', $d) && count($d) === 1) {
            $this->repo->marcarEnviado($id, (bool) $d['enviado']);
            return;
        }
        // El contacto (quién recibe el enlace y su WhatsApp) se puede corregir aunque ya se haya sorteado.
        if (array_diff(array_keys($d), ['responsable', 'telefono']) === [] && $d !== []) {
            $this->repo->actualizarContacto(
                $id,
                $this->texto($d['responsable'] ?? $p['responsable'], 'El nombre de quien recibe', 0, 60),
                $this->telefono($d['telefono'] ?? $p['telefono'], $p['nombre'])
            );
            return;
        }
        if ($ev['estado'] !== 'borrador') {
            throw new ErrorApp('El sorteo ya está generado. Para cambiar participantes hay que reiniciarlo.', 409);
        }
        [$nombre, $categoria, $alias, $responsable, $telefono] = $this->validarParticipante($d);
        try {
            $this->repo->actualizarParticipante($id, $nombre, $categoria, $alias, $responsable, $telefono);
        } catch (\PDOException $e) {
            throw $this->errorDuplicado($e, $nombre);
        }
    }

    public function eliminarParticipante(int $id): void
    {
        $ev = $this->exigirBorrador();
        $p = $this->repo->participante($id);
        if ($p !== null && (int) $p['evento_id'] === (int) $ev['id']) {
            $this->repo->eliminarParticipante($id);
        }
    }

    /**
     * @param list<array<string, mixed>> $lista
     * @return int cantidad importada
     */
    public function importar(array $lista): int
    {
        $ev = $this->exigirBorrador();
        if (count($lista) > 200) {
            throw new ErrorApp('La lista es demasiado larga.');
        }
        $pdo = $this->repo->pdo();
        $pdo->beginTransaction();
        try {
            foreach ($lista as $d) {
                [$nombre, $categoria, $alias, $responsable, $telefono] = $this->validarParticipante($d);
                try {
                    $this->repo->crearParticipante((int) $ev['id'], $nombre, $categoria, $alias, $responsable, $telefono);
                } catch (\PDOException $e) {
                    throw $this->errorDuplicado($e, $nombre);
                }
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        return count($lista);
    }

    /** @param mixed $grupos */
    public function guardarGrupos(mixed $grupos): void
    {
        $ev = $this->exigirBorrador();
        if (!is_array($grupos)) {
            throw new ErrorApp('Formato de exclusiones inválido.');
        }
        $validos = array_map(static fn (array $p): int => (int) $p['id'], $this->repo->participantes((int) $ev['id']));
        $limpios = [];
        foreach ($grupos as $g) {
            $miembros = array_values(array_unique(array_map('intval', (array) ($g['miembros'] ?? []))));
            if (array_diff($miembros, $validos) !== []) {
                throw new ErrorApp('Un grupo tiene participantes que no existen.');
            }
            if (count($miembros) < 2) {
                continue;
            }
            $limpios[] = ['nombre' => $this->texto($g['nombre'] ?? 'Grupo', 'El nombre del grupo', 0, 60) ?: 'Grupo', 'miembros' => $miembros];
        }
        $pdo = $this->repo->pdo();
        $pdo->beginTransaction();
        $this->repo->reemplazarGrupos((int) $ev['id'], $limpios);
        $pdo->commit();
    }

    public function sortear(): void
    {
        $ev = $this->exigirBorrador();
        $id = (int) $ev['id'];
        $participantes = $this->repo->participantes($id);
        if (count($participantes) < 3) {
            throw new ErrorApp('Se necesitan al menos 3 participantes para sortear.');
        }
        $juego = $this->juegos[$ev['juego']] ?? throw new ErrorApp('Juego no disponible.', 500);
        $ids = array_map(static fn (array $p): int => (int) $p['id'], $participantes);
        $nombres = array_column($participantes, 'nombre', 'id');
        $grupos = array_map(static fn (array $g): array => $g['miembros'], $this->repo->grupos($id));

        try {
            $mapa = $juego->generar($ids, $grupos, ['sin_parejas_cruzadas' => (bool) $ev['sin_parejas_cruzadas']]);
        } catch (SinSolucion $e) {
            $quien = array_map(static fn (int $p): string => (string) ($nombres[$p] ?? '?'), $e->sinOpciones);
            throw new ErrorApp(
                'Con estas exclusiones no hay sorteo posible.' . ($quien !== [] ? ' Sin opciones: ' . implode(', ', $quien) . '.' : ' Quita alguna exclusión.'),
                422
            );
        }

        $this->respaldar('antes-de-sortear');
        $version = (int) $ev['version_sorteo'] + 1;
        $cifradas = [];
        foreach ($mapa as $da => $recibe) {
            $cifradas[$da] = $this->cifrado->cifrar((string) $recibe, "$id|$version|$da");
        }
        $pdo = $this->repo->pdo();
        $pdo->beginTransaction();
        try {
            $this->repo->guardarSorteo($id, $version, $cifradas);
            $this->repo->actualizarEvento($id, ['estado' => 'sorteado', 'version_sorteo' => $version]);
            $this->repo->auditar($id, 'sorteo', 'version ' . $version . ', ' . count($ids) . ' participantes');
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    public function reiniciar(string $confirmacion): void
    {
        $ev = $this->repo->eventoActual();
        if ($ev['estado'] !== 'sorteado') {
            throw new ErrorApp('No hay sorteo que reiniciar.', 409);
        }
        if (trim($confirmacion) !== 'REINICIAR') {
            throw new ErrorApp('Para confirmar escribe REINICIAR.');
        }
        $this->respaldar('antes-de-reiniciar');
        $id = (int) $ev['id'];
        $pdo = $this->repo->pdo();
        $pdo->beginTransaction();
        $this->repo->borrarSorteo($id);
        $this->repo->actualizarEvento($id, ['estado' => 'borrador']);
        $this->repo->auditar($id, 'reinicio', 'se invalida la version ' . $ev['version_sorteo']);
        $pdo->commit();
    }

    private function respaldar(string $motivo): void
    {
        $carpeta = $this->carpetaDatos . '/respaldos';
        if (!is_dir($carpeta)) {
            @mkdir($carpeta, 0770, true);
        }
        try {
            $this->repo->respaldar($carpeta . '/' . gmdate('Ymd-His') . '-' . $motivo . '-' . bin2hex(random_bytes(2)) . '.sqlite');
        } catch (\Throwable $e) {
            error_log('No se pudo respaldar: ' . $e->getMessage());
        }
    }

    /** @return array<string, mixed> */
    private function exigirBorrador(): array
    {
        $ev = $this->repo->eventoActual();
        if ($ev['estado'] !== 'borrador') {
            throw new ErrorApp('El sorteo ya está generado. Para cambiar algo hay que reiniciarlo.', 409);
        }
        return $ev;
    }

    /**
     * @param array<string, mixed> $d
     * @return array{string, string, string, string, string}
     */
    private function validarParticipante(array $d): array
    {
        $nombre = $this->texto($d['nombre'] ?? '', 'El nombre', 1, 60);
        $categoria = (string) ($d['categoria'] ?? '');
        if (!in_array($categoria, ['adulto', 'nino'], true)) {
            throw new ErrorApp("La categoría de «{$nombre}» debe ser adulto o niño.");
        }
        $alias = (string) ($d['alias_id'] ?? '');
        if (preg_match('/^[A-Za-z0-9_-]{1,40}$/', $alias) !== 1) {
            throw new ErrorApp("Falta elegir el país de «{$nombre}».");
        }
        return [
            $nombre,
            $categoria,
            $alias,
            $this->texto($d['responsable'] ?? '', 'El nombre de quien recibe', 0, 60),
            $this->telefono($d['telefono'] ?? '', $nombre),
        ];
    }

    /** Deja solo dígitos con indicativo de país. Un celular colombiano de 10 dígitos recibe el 57. */
    private function telefono(mixed $v, string $nombre): string
    {
        $digitos = preg_replace('/\D+/', '', is_string($v) || is_int($v) ? (string) $v : '') ?? '';
        if ($digitos === '') {
            return '';
        }
        if (strlen($digitos) === 10 && $digitos[0] === '3') {
            $digitos = '57' . $digitos;
        }
        if (strlen($digitos) < 8 || strlen($digitos) > 15) {
            throw new ErrorApp("El WhatsApp de «{$nombre}» no parece un número válido. Escríbelo con indicativo, por ejemplo 57 300 123 4567.");
        }
        return $digitos;
    }

    private function texto(mixed $v, string $campo, int $min, int $max): string
    {
        $t = trim(preg_replace('/\s+/u', ' ', is_string($v) ? $v : '') ?? '');
        $largo = mb_strlen($t);
        if ($largo < $min) {
            throw new ErrorApp("$campo es obligatorio.");
        }
        if ($largo > $max) {
            throw new ErrorApp("$campo no puede pasar de $max caracteres.");
        }
        return $t;
    }

    private function errorDuplicado(\PDOException $e, string $nombre): \Throwable
    {
        if (str_contains($e->getMessage(), 'UNIQUE')) {
            return new ErrorApp("«{$nombre}»: ya hay un participante con ese nombre o con ese país.", 409);
        }
        return $e;
    }
}
