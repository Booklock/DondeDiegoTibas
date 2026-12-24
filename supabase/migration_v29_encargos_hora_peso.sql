-- v29: encargos — hora de retiro y peso separado del producto

ALTER TABLE encargos ADD COLUMN IF NOT EXISTS hora_entrega time;
ALTER TABLE encargos ADD COLUMN IF NOT EXISTS peso text;

CREATE INDEX IF NOT EXISTS encargos_entrega_idx ON encargos (fecha_entrega, hora_entrega);
