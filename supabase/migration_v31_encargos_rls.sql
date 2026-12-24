-- v31: permisos (RLS) de encargos
-- La tabla tenía RLS activo sin una política que permitiera insertar,
-- por eso Supabase rechazaba los encargos nuevos.
-- Cualquier usuario con sesión iniciada puede ver, crear, editar y borrar
-- encargos (igual que lo permite la pantalla).

ALTER TABLE encargos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_select_encargos" ON encargos;
DROP POLICY IF EXISTS "auth_insert_encargos" ON encargos;
DROP POLICY IF EXISTS "auth_update_encargos" ON encargos;
DROP POLICY IF EXISTS "auth_delete_encargos" ON encargos;

CREATE POLICY "auth_select_encargos" ON encargos
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_insert_encargos" ON encargos
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "auth_update_encargos" ON encargos
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_delete_encargos" ON encargos
  FOR DELETE TO authenticated USING (true);
