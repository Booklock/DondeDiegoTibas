-- v30: encargos con varias líneas de producto
-- items: [{ "producto": "Chicharrón", "tipo": "peso", "peso": "2 kg" },
--         { "producto": "Ceviche", "tipo": "tamano", "tamano": "Grande", "cantidad": 2 }]
-- La columna "pedido" se sigue llenando con un resumen de texto.

ALTER TABLE encargos ADD COLUMN IF NOT EXISTS items jsonb;
