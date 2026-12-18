-- Tutor: otro participante que recibe el enlace de esta persona (niños o quien no tiene WhatsApp).
ALTER TABLE participante ADD COLUMN tutor_id INTEGER REFERENCES participante(id) ON DELETE SET NULL;
