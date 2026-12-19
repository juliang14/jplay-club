-- Ideas de regalo de cada participante: una por línea. Las ve quien le da regalo.
ALTER TABLE participante ADD COLUMN deseos TEXT NOT NULL DEFAULT '';
