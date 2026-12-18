<?php
declare(strict_types=1);

namespace App\Nucleo\Infraestructura;

use PDO;

final class LimiteIntentos
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function cuenta(string $clave, int $ventanaSegundos): int
    {
        $desde = time() - $ventanaSegundos;
        $this->pdo->prepare('DELETE FROM intento WHERE ts < ?')->execute([time() - 3600]);
        $s = $this->pdo->prepare('SELECT COUNT(*) FROM intento WHERE clave = ? AND ts >= ?');
        $s->execute([$clave, $desde]);
        return (int) $s->fetchColumn();
    }

    public function registrar(string $clave): void
    {
        $this->pdo->prepare('INSERT INTO intento (clave, ts) VALUES (?, ?)')->execute([$clave, time()]);
    }
}
