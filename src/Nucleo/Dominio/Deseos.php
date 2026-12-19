<?php
declare(strict_types=1);

namespace App\Nucleo\Dominio;

/** Ideas de regalo: texto libre, una idea por línea. */
final class Deseos
{
    public const MAX_IDEAS = 8;
    public const MAX_LARGO = 120;

    /** Limpia el texto y lo deja con una idea por línea. */
    public static function limpiar(mixed $valor): string
    {
        $ideas = [];
        foreach (preg_split('/\R/u', is_string($valor) ? $valor : '') ?: [] as $linea) {
            $linea = trim(preg_replace('/\s+/u', ' ', $linea) ?? '');
            $linea = trim(preg_replace('/^[-•*·]+\s*/u', '', $linea) ?? $linea);
            if ($linea === '') {
                continue;
            }
            if (mb_strlen($linea) > self::MAX_LARGO) {
                throw new ErrorApp('Cada idea de regalo puede tener hasta ' . self::MAX_LARGO . ' caracteres.');
            }
            $ideas[] = $linea;
        }
        if (count($ideas) > self::MAX_IDEAS) {
            throw new ErrorApp('Se pueden dejar hasta ' . self::MAX_IDEAS . ' ideas de regalo.');
        }
        return implode("\n", $ideas);
    }

    /** @return list<string> */
    public static function lista(string $texto): array
    {
        return $texto === '' ? [] : explode("\n", $texto);
    }
}
