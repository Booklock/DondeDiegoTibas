-- v33: control de efectivo y cuentas semanales con proveedores (Diego y Tavo)

-- ── Efectivo ─────────────────────────────────────────────────────────
-- retiro  = efectivo que se saca de caja ese día
-- deposito = efectivo que se deposita en el banco (todo o una parte)
-- Saldo sin depositar = suma de retiros − suma de depósitos
CREATE TABLE IF NOT EXISTS efectivo_movimientos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha       date NOT NULL DEFAULT current_date,
  tipo        text NOT NULL CHECK (tipo IN ('retiro', 'deposito')),
  monto       numeric(12,2) NOT NULL CHECK (monto > 0),
  notas       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS efectivo_movimientos_fecha ON efectivo_movimientos (fecha);

-- ── Cuentas con proveedores ──────────────────────────────────────────
-- pedido = costo del pedido del día; pago = pago (total o parcial) de una semana
-- semana = lunes de la semana (lunes a domingo) a la que pertenece
CREATE TABLE IF NOT EXISTS cuenta_proveedor_movimientos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proveedor   text NOT NULL,
  fecha       date NOT NULL DEFAULT current_date,
  semana      date NOT NULL,
  tipo        text NOT NULL CHECK (tipo IN ('pedido', 'pago')),
  monto       numeric(12,2) NOT NULL CHECK (monto > 0),
  notas       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cuenta_proveedor_mov_prov_semana
  ON cuenta_proveedor_movimientos (proveedor, semana);

-- ── RLS: solo el dueño ───────────────────────────────────────────────
ALTER TABLE efectivo_movimientos         ENABLE ROW LEVEL SECURITY;
ALTER TABLE cuenta_proveedor_movimientos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dueno_all_efectivo" ON efectivo_movimientos;
CREATE POLICY "dueno_all_efectivo" ON efectivo_movimientos
  FOR ALL USING (
    EXISTS (SELECT 1 FROM perfiles WHERE id = auth.uid() AND rol = 'dueno')
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM perfiles WHERE id = auth.uid() AND rol = 'dueno')
  );

DROP POLICY IF EXISTS "dueno_all_cuenta_proveedor" ON cuenta_proveedor_movimientos;
CREATE POLICY "dueno_all_cuenta_proveedor" ON cuenta_proveedor_movimientos
  FOR ALL USING (
    EXISTS (SELECT 1 FROM perfiles WHERE id = auth.uid() AND rol = 'dueno')
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM perfiles WHERE id = auth.uid() AND rol = 'dueno')
  );

-- ── Saldos pendientes con Diego (una línea por semana) ───────────────
-- Total: ₡12.362.843. Solo se insertan si esa semana todavía no tiene
-- movimientos, así que correr el script dos veces no los duplica.
INSERT INTO cuenta_proveedor_movimientos (proveedor, fecha, semana, tipo, monto, notas)
SELECT 'Diego', s.semana, s.semana, 'pedido', s.monto, 'Saldo pendiente anterior'
FROM (VALUES
  (date '2026-08-31', 2923461),
  (date '2026-11-02', 2022262),
  (date '2026-11-09', 1848980),
  (date '2026-11-16', 1856902),
  (date '2026-11-23', 1062877),
  (date '2026-11-30', 1108364),
  (date '2026-12-07',  775465),
  (date '2026-12-14',  764532)
) AS s(semana, monto)
WHERE NOT EXISTS (
  SELECT 1 FROM cuenta_proveedor_movimientos m
  WHERE m.proveedor = 'Diego' AND m.semana = s.semana
);

NOTIFY pgrst, 'reload schema';
