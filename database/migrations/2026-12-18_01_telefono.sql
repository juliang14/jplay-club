-- WhatsApp opcional de quien recibe el enlace (solo dígitos, con indicativo de país).
ALTER TABLE participante ADD COLUMN telefono TEXT NOT NULL DEFAULT '';
