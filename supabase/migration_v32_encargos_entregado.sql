-- v32: encargos — "entregado" separado de "pagado"
-- Un encargo puede estar pagado y todavía no entregado. La lista de
-- pendientes ahora se basa en "entregado".

ALTER TABLE encargos ADD COLUMN IF NOT EXISTS entregado boolean NOT NULL DEFAULT false;

-- Antes "pagado" se usaba como completado: los pagados de días anteriores
-- (o sin fecha) se marcan como entregados. Los de hoy en adelante quedan
-- pendientes de entrega.
UPDATE encargos
SET entregado = true
WHERE pagado
  AND (fecha_entrega IS NULL OR fecha_entrega < current_date)
  AND entregado = false;

NOTIFY pgrst, 'reload schema';
