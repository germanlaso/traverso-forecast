-- ============================================================================
-- Exclusiones del Informe de Faltantes administradas desde el dashboard
-- (Herramientas > Exclusiones faltantes). glaso 30-11-2026
--
-- Reemplaza la parte "de negocio" de SKU_EXCLUIDOS en faltantes.py. En el código
-- quedan solo los SKU contables (1000000000, 1061000000, 1061000001).
--
-- Efecto de una exclusión activa:
--   · cálculo (faltantes.py): el SKU no se calcula desde la próxima corrida;
--   · lectura (dashboard, Excel, correos, informe semanal): el SKU se oculta de
--     inmediato, también en el historial. NO se borran filas de mrp_faltantes:
--     al reactivar, el historial vuelve a verse.
--
-- Idempotente: la carga inicial solo inserta SKU que nunca estuvieron en la tabla.
-- Ejecutar: docker exec -i traverso_mrp_db psql -U mrp_user -d mrp -v ON_ERROR_STOP=1 < forecast/migrate_faltantes_exclusiones.sql
-- ============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS mrp_faltantes_exclusiones (
    id                BIGSERIAL    PRIMARY KEY,
    sku               VARCHAR(30)  NOT NULL,
    descripcion       TEXT,
    tipo              VARCHAR(20)  NOT NULL DEFAULT 'otro'
                      CHECK (tipo IN ('maquila','descontinuado','temporal','unitario','otro')),
    motivo            TEXT         NOT NULL,
    creado_por        VARCHAR(80)  NOT NULL,
    creado_en         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    activo            BOOLEAN      NOT NULL DEFAULT TRUE,
    anulado_por       VARCHAR(80),
    anulado_en        TIMESTAMPTZ,
    motivo_anulacion  TEXT
);
-- A lo sumo UNA exclusión activa por SKU (las anuladas quedan como historial).
CREATE UNIQUE INDEX IF NOT EXISTS uq_falt_excl_activa ON mrp_faltantes_exclusiones (sku) WHERE activo;

-- Carga inicial: exclusiones de negocio que hoy están en faltantes.py.
INSERT INTO mrp_faltantes_exclusiones (sku, descripcion, tipo, motivo, creado_por, creado_en)
SELECT v.sku, v.descripcion, v.tipo, v.motivo, 'glaso (migrado de faltantes.py)', v.creado_en::timestamptz
FROM (VALUES
  ('500170200', NULL, 'otro', 'Excluido por logística/negocio (migrado de faltantes.py)', '2026-08-01'),
  ('141041660', NULL, 'otro', 'Excluido por logística/negocio (migrado de faltantes.py)', '2026-08-01'),
  ('141041650', NULL, 'otro', 'Excluido por logística/negocio (migrado de faltantes.py)', '2026-08-01'),
  ('115038175', NULL, 'otro', 'Migrado de faltantes.py (sin comentario en el código)', '2026-08-01'),
  ('210038250', 'AJI CREMA NUESTRA COCINA', 'temporal', 'Discontinuado temporalmente', '2026-10-13'),
  ('220038250', 'AJI PEBRE NUESTRA COCINA', 'temporal', 'Discontinuado temporalmente', '2026-10-13'),
  ('230030105', 'AJI SALSA TOTTUS 10x1000 BOLSA', 'temporal', 'Discontinuado temporalmente por cambio de imagen. Reintegrar cuando Tottus defina la nueva imagen', '2026-10-27'),
  ('260033175', 'MOSTAZA CUISINE &CO 12x500 DOYPACK', 'descontinuado', 'Descontinuado hasta nuevo aviso', '2026-10-29'),
  ('270024110', 'ENVASE PET FOOD SERV. MAYONESA VINTAGE 10X450', 'maquila', 'Descontinuado, maquila (fuera de MRP)', '2026-11-06'),
  ('641071256', 'CAFE MELITTA 250', 'unitario', 'Unitario (EXTRAFUERTE engaña la regla sin x)', '2026-11-18'),
  ('164010176', NULL, 'unitario', 'Unitario (la regla sin x no lo detecta)', '2026-11-23'),
  ('260019505', 'MOSTAZA MIEL 250X25G', 'maquila', 'Maquila MULTI X, no es marca Traverso', '2026-11-30')
) AS v(sku, descripcion, tipo, motivo, creado_en)
WHERE NOT EXISTS (SELECT 1 FROM mrp_faltantes_exclusiones e WHERE e.sku = v.sku);

COMMIT;

SELECT sku, tipo, activo, left(motivo, 50) AS motivo FROM mrp_faltantes_exclusiones ORDER BY creado_en, sku;
