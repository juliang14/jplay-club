CREATE TABLE evento (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    juego TEXT NOT NULL,
    tema TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'sorteado', 'cerrado')),
    nota TEXT NOT NULL DEFAULT '',
    mostrar_nombre INTEGER NOT NULL DEFAULT 1,
    sin_parejas_cruzadas INTEGER NOT NULL DEFAULT 0,
    version_sorteo INTEGER NOT NULL DEFAULT 0,
    creado_en TEXT NOT NULL
);

CREATE TABLE participante (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    evento_id INTEGER NOT NULL REFERENCES evento(id) ON DELETE CASCADE,
    clave_publica TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    categoria TEXT NOT NULL CHECK (categoria IN ('adulto', 'nino')),
    alias_id TEXT NOT NULL,
    responsable TEXT NOT NULL DEFAULT '',
    enviado_en TEXT,
    primera_consulta TEXT,
    UNIQUE (evento_id, nombre),
    UNIQUE (evento_id, alias_id)
);

CREATE TABLE grupo_exclusion (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    evento_id INTEGER NOT NULL REFERENCES evento(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL
);

CREATE TABLE grupo_miembro (
    grupo_id INTEGER NOT NULL REFERENCES grupo_exclusion(id) ON DELETE CASCADE,
    participante_id INTEGER NOT NULL REFERENCES participante(id) ON DELETE CASCADE,
    PRIMARY KEY (grupo_id, participante_id)
);

CREATE TABLE asignacion (
    evento_id INTEGER NOT NULL REFERENCES evento(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    da_id INTEGER NOT NULL REFERENCES participante(id) ON DELETE CASCADE,
    recibe_cifrado TEXT NOT NULL,
    PRIMARY KEY (evento_id, version, da_id)
);

CREATE TABLE auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    evento_id INTEGER,
    accion TEXT NOT NULL,
    detalle TEXT NOT NULL DEFAULT '',
    creado_en TEXT NOT NULL
);

CREATE TABLE intento (
    clave TEXT NOT NULL,
    ts INTEGER NOT NULL
);
CREATE INDEX idx_intento ON intento (clave, ts);
