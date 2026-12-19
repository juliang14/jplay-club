<?php
declare(strict_types=1);

namespace App\Nucleo\Infraestructura;

use PDO;

/** Todo el SQL de la plataforma vive aquí. */
final class RepositorioEvento
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function pdo(): PDO
    {
        return $this->pdo;
    }

    /** @return array<string, mixed> */
    public function eventoActual(): array
    {
        $fila = $this->pdo->query('SELECT * FROM evento ORDER BY id LIMIT 1')->fetch();
        if ($fila === false) {
            $this->pdo->prepare('INSERT INTO evento (nombre, juego, tema, creado_en) VALUES (?, ?, ?, ?)')
                ->execute(['Amigo Secreto', 'amigo-secreto', 'paises', gmdate('c')]);
            $fila = $this->pdo->query('SELECT * FROM evento ORDER BY id LIMIT 1')->fetch();
        }
        return $fila;
    }

    /** @return array<string, mixed>|null */
    public function evento(int $id): ?array
    {
        $s = $this->pdo->prepare('SELECT * FROM evento WHERE id = ?');
        $s->execute([$id]);
        return $s->fetch() ?: null;
    }

    /** @param array<string, mixed> $campos */
    public function actualizarEvento(int $id, array $campos): void
    {
        $permitidos = ['nombre', 'nota', 'mostrar_nombre', 'sin_parejas_cruzadas', 'estado', 'version_sorteo'];
        $sets = [];
        $valores = [];
        foreach ($campos as $k => $v) {
            if (in_array($k, $permitidos, true)) {
                $sets[] = "$k = ?";
                $valores[] = $v;
            }
        }
        if ($sets === []) {
            return;
        }
        $valores[] = $id;
        $this->pdo->prepare('UPDATE evento SET ' . implode(', ', $sets) . ' WHERE id = ?')->execute($valores);
    }

    /** @return list<array<string, mixed>> */
    public function participantes(int $eventoId): array
    {
        $s = $this->pdo->prepare("SELECT * FROM participante WHERE evento_id = ? ORDER BY CASE categoria WHEN 'adulto' THEN 0 ELSE 1 END, id");
        $s->execute([$eventoId]);
        return $s->fetchAll();
    }

    /** @return array<string, mixed>|null */
    public function participante(int $id): ?array
    {
        $s = $this->pdo->prepare('SELECT * FROM participante WHERE id = ?');
        $s->execute([$id]);
        return $s->fetch() ?: null;
    }

    /** @return array<string, mixed>|null */
    public function participantePorClave(string $clavePublica): ?array
    {
        $s = $this->pdo->prepare('SELECT * FROM participante WHERE clave_publica = ?');
        $s->execute([$clavePublica]);
        return $s->fetch() ?: null;
    }

    public function crearParticipante(int $eventoId, string $nombre, string $categoria, string $aliasId, string $telefono = '', ?int $tutorId = null): int
    {
        $this->pdo->prepare('INSERT INTO participante (evento_id, clave_publica, nombre, categoria, alias_id, telefono, tutor_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$eventoId, Enlaces::nuevaClavePublica(), $nombre, $categoria, $aliasId, $telefono, $tutorId]);
        return (int) $this->pdo->lastInsertId();
    }

    public function actualizarParticipante(int $id, string $nombre, string $categoria, string $aliasId, string $telefono = '', ?int $tutorId = null): void
    {
        $this->pdo->prepare('UPDATE participante SET nombre = ?, categoria = ?, alias_id = ?, telefono = ?, tutor_id = ? WHERE id = ?')
            ->execute([$nombre, $categoria, $aliasId, $telefono, $tutorId, $id]);
    }

    public function actualizarContacto(int $id, string $telefono, ?int $tutorId): void
    {
        $this->pdo->prepare('UPDATE participante SET telefono = ?, tutor_id = ? WHERE id = ?')->execute([$telefono, $tutorId, $id]);
    }

    public function actualizarDeseos(int $id, string $deseos): void
    {
        $this->pdo->prepare('UPDATE participante SET deseos = ? WHERE id = ?')->execute([$deseos, $id]);
    }

    public function tieneACargo(int $id): bool
    {
        $s = $this->pdo->prepare('SELECT COUNT(*) FROM participante WHERE tutor_id = ?');
        $s->execute([$id]);
        return (int) $s->fetchColumn() > 0;
    }

    public function eliminarParticipante(int $id): void
    {
        $this->pdo->prepare('DELETE FROM participante WHERE id = ?')->execute([$id]);
    }

    /** Marca el envío de una persona y de quienes tiene a su cargo: van en el mismo mensaje. */
    public function marcarEnviado(int $id, bool $enviado): void
    {
        $this->pdo->prepare('UPDATE participante SET enviado_en = ? WHERE id = ? OR tutor_id = ?')
            ->execute([$enviado ? gmdate('c') : null, $id, $id]);
    }

    public function marcarConsulta(int $id): void
    {
        $this->pdo->prepare('UPDATE participante SET primera_consulta = ? WHERE id = ? AND primera_consulta IS NULL')
            ->execute([gmdate('c'), $id]);
    }

    /** @return list<array{nombre: string, miembros: list<int>}> */
    public function grupos(int $eventoId): array
    {
        $s = $this->pdo->prepare('SELECT g.id, g.nombre, m.participante_id FROM grupo_exclusion g LEFT JOIN grupo_miembro m ON m.grupo_id = g.id WHERE g.evento_id = ? ORDER BY g.id, m.participante_id');
        $s->execute([$eventoId]);
        $grupos = [];
        foreach ($s->fetchAll() as $f) {
            $grupos[$f['id']] ??= ['nombre' => $f['nombre'], 'miembros' => []];
            if ($f['participante_id'] !== null) {
                $grupos[$f['id']]['miembros'][] = (int) $f['participante_id'];
            }
        }
        return array_values($grupos);
    }

    /** @param list<array{nombre: string, miembros: list<int>}> $grupos */
    public function reemplazarGrupos(int $eventoId, array $grupos): void
    {
        $this->pdo->prepare('DELETE FROM grupo_exclusion WHERE evento_id = ?')->execute([$eventoId]);
        foreach ($grupos as $g) {
            $this->pdo->prepare('INSERT INTO grupo_exclusion (evento_id, nombre) VALUES (?, ?)')->execute([$eventoId, $g['nombre']]);
            $gid = (int) $this->pdo->lastInsertId();
            foreach ($g['miembros'] as $pid) {
                $this->pdo->prepare('INSERT OR IGNORE INTO grupo_miembro (grupo_id, participante_id) VALUES (?, ?)')->execute([$gid, $pid]);
            }
        }
    }

    /** @param array<int, string> $cifradas mapa da_id => recibe cifrado */
    public function guardarSorteo(int $eventoId, int $version, array $cifradas): void
    {
        $this->pdo->prepare('DELETE FROM asignacion WHERE evento_id = ?')->execute([$eventoId]);
        $s = $this->pdo->prepare('INSERT INTO asignacion (evento_id, version, da_id, recibe_cifrado) VALUES (?, ?, ?, ?)');
        foreach ($cifradas as $da => $cifrado) {
            $s->execute([$eventoId, $version, $da, $cifrado]);
        }
        $this->pdo->prepare('UPDATE participante SET primera_consulta = NULL, enviado_en = NULL WHERE evento_id = ?')->execute([$eventoId]);
    }

    public function borrarSorteo(int $eventoId): void
    {
        $this->pdo->prepare('DELETE FROM asignacion WHERE evento_id = ?')->execute([$eventoId]);
        $this->pdo->prepare('UPDATE participante SET primera_consulta = NULL, enviado_en = NULL WHERE evento_id = ?')->execute([$eventoId]);
    }

    public function asignacionCifrada(int $eventoId, int $version, int $daId): ?string
    {
        $s = $this->pdo->prepare('SELECT recibe_cifrado FROM asignacion WHERE evento_id = ? AND version = ? AND da_id = ?');
        $s->execute([$eventoId, $version, $daId]);
        $v = $s->fetchColumn();
        return $v === false ? null : (string) $v;
    }

    /** @return array<int, string> mapa da_id => recibe cifrado */
    public function asignacionesCifradas(int $eventoId, int $version): array
    {
        $s = $this->pdo->prepare('SELECT da_id, recibe_cifrado FROM asignacion WHERE evento_id = ? AND version = ?');
        $s->execute([$eventoId, $version]);
        $mapa = [];
        foreach ($s->fetchAll() as $f) {
            $mapa[(int) $f['da_id']] = (string) $f['recibe_cifrado'];
        }
        return $mapa;
    }

    public function ultimaAuditoria(int $eventoId, string $accion): ?string
    {
        $s = $this->pdo->prepare('SELECT creado_en FROM auditoria WHERE evento_id = ? AND accion = ? ORDER BY id DESC LIMIT 1');
        $s->execute([$eventoId, $accion]);
        $v = $s->fetchColumn();
        return $v === false ? null : (string) $v;
    }

    public function auditar(?int $eventoId, string $accion, string $detalle = ''): void
    {
        $this->pdo->prepare('INSERT INTO auditoria (evento_id, accion, detalle, creado_en) VALUES (?, ?, ?, ?)')
            ->execute([$eventoId, $accion, $detalle, gmdate('c')]);
    }

    public function respaldar(string $ruta): void
    {
        $this->pdo->exec('VACUUM INTO ' . $this->pdo->quote($ruta));
    }
}
