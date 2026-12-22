-- ============================================================================
-- NV excluidas del Informe de Faltantes. glaso 22-12-2026
--
-- Caso de origen: NV de CENCOSUD (cód. 76568660-1C) con entrega 21-12-2026,
-- cerradas sin entrega y reingresadas como NV nuevas con cód. 81201000-KC.
-- El motor no puede vincular la NV original con su reemplazo: contaba la
-- original como faltante (421 cj → 69 cj reales ese día) y después volvería a
-- contar la de reemplazo → doble conteo.
--
-- Efecto de una exclusión activa (faltantes.py, nv_excluidas()):
--   · la NV completa (todos sus SKU) no se considera ni en el faltante ni en el
--     programado del día, desde la próxima corrida del cálculo;
--   · NO borra filas ya persistidas en mrp_faltantes: para limpiar el histórico,
--     recalcular el día o borrar las filas a mano (con respaldo).
--
-- bd: 'TR' (SBO_TRAVERSO) o 'MO' (SBO_MONTANER), igual que FUENTES en hana_pedidos.
-- Idempotente. Ejecutar:
--   docker exec -i traverso_mrp_db psql -U mrp_user -d mrp -v ON_ERROR_STOP=1 < forecast/migrate_faltantes_nv_excluidas.sql
-- ============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS mrp_faltantes_nv_excluidas (
    id                BIGSERIAL    PRIMARY KEY,
    bd                VARCHAR(2)   NOT NULL CHECK (bd IN ('TR','MO')),
    num_nv            VARCHAR(20)  NOT NULL,
    nv_reemplazo      VARCHAR(80),
    motivo            TEXT         NOT NULL,
    creado_por        VARCHAR(80)  NOT NULL,
    creado_en         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    activo            BOOLEAN      NOT NULL DEFAULT TRUE,
    anulado_por       VARCHAR(80),
    anulado_en        TIMESTAMPTZ,
    motivo_anulacion  TEXT
);
-- A lo sumo UNA exclusión activa por NV (las anuladas quedan como historial).
CREATE UNIQUE INDEX IF NOT EXISTS uq_falt_nv_excl_activa
    ON mrp_faltantes_nv_excluidas (bd, num_nv) WHERE activo;

-- Carga inicial: caso CENCOSUD 21-12-2026.
INSERT INTO mrp_faltantes_nv_excluidas (bd, num_nv, nv_reemplazo, motivo, creado_por)
SELECT v.bd, v.num_nv, v.nv_reemplazo, v.motivo, 'glaso'
FROM (VALUES
  ('TR', '115758', '115828', 'NV cerrada sin entrega y reingresada con cód. 81201000-KC (Vinagre 72 cj, entregado 21-12)'),
  ('TR', '115761', '115854', 'NV cerrada sin entrega y reingresada con cód. 81201000-KC (Vinagre 108 cj, entrega 23-12)'),
  ('TR', '115764', '115833', 'NV cerrada sin entrega y reingresada con cód. 81201000-KC (Americana 24 cj, entrega 23-12)'),
  ('TR', '115766', '115835', 'NV cerrada sin entrega y reingresada con cód. 81201000-KC (Americana 48, Ketchup 50, BBQ 50 cj, entrega 23-12)')
) AS v(bd, num_nv, nv_reemplazo, motivo)
WHERE NOT EXISTS (
  SELECT 1 FROM mrp_faltantes_nv_excluidas e
   WHERE e.bd = v.bd AND e.num_nv = v.num_nv AND e.activo
);

SELECT bd, num_nv, nv_reemplazo, motivo FROM mrp_faltantes_nv_excluidas WHERE activo ORDER BY num_nv;

COMMIT;
