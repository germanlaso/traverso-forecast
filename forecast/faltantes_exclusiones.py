"""
faltantes_exclusiones.py — Exclusiones del Informe de Faltantes administradas desde el
dashboard (Herramientas > Exclusiones faltantes). glaso 30-11-2026

Reemplaza la parte de negocio de SKU_EXCLUIDOS en faltantes.py (en el código quedan solo
los SKU contables). Tabla: mrp_faltantes_exclusiones (migrate_faltantes_exclusiones.sql).

Reglas:
  · Consultar es libre. Excluir o reactivar pide nombre + PIN + motivo (el MISMO PIN del
    panel de parámetros, mrp_params_config.pin_edicion).
  · Excluir oculta el SKU de inmediato en dashboard, Excel, correos e informe semanal
    (filtro de lectura en db_mrp) y lo saca del cálculo desde la próxima corrida.
  · No se borra nada de mrp_faltantes: reactivar devuelve el historial a la vista.
    Los días calculados mientras estuvo excluido no tienen filas (no se recalculan solos).
  · A lo sumo una exclusión activa por SKU; las anuladas quedan como historial.
"""
import re
from typing import Optional

import sqlalchemy as sa
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from db_mrp import engine as _engine
from params_edicion import Autorizacion, _verificar_identidad, _verificar_pin

router = APIRouter(prefix="/faltantes/exclusiones", tags=["Faltantes"])

TIPOS = ("maquila", "descontinuado", "temporal", "unitario", "otro")
_RE_SKU = re.compile(r"^[0-9A-Za-z\-]{3,30}$")
AVISO = ("El SKU se oculta de inmediato en el dashboard, el Excel y los correos, y deja de "
         "calcularse desde la próxima corrida. Su historial no se borra.")


class NuevaExclusion(Autorizacion):
    sku: str
    tipo: str = "otro"
    descripcion: Optional[str] = None


def _norm_sku(sku: str) -> str:
    s = (sku or "").strip()
    if not _RE_SKU.match(s):
        raise HTTPException(422, "SKU inválido.")
    return s


def _descripcion(c, sku: str) -> Optional[str]:
    """Descripción conocida del SKU: primero el informe de faltantes, luego el maestro del plan."""
    d = c.execute(sa.text("SELECT max(descripcion) FROM mrp_faltantes WHERE sku = :s"), {"s": sku}).scalar()
    if d:
        return d
    return c.execute(sa.text("SELECT descripcion FROM mrp_sku_params WHERE sku = :s"), {"s": sku}).scalar()


def _faltante_30d(c, skus) -> dict:
    """{sku: {cj, dias, ultima}} de los últimos 30 días (lo que la exclusión oculta)."""
    if not skus:
        return {}
    q = sa.text("""SELECT sku, sum(faltante_cj) AS cj, count(DISTINCT fecha) AS dias, max(fecha) AS ultima
                   FROM mrp_faltantes WHERE sku IN :skus AND fecha >= current_date - 30
                   GROUP BY sku""").bindparams(sa.bindparam("skus", expanding=True))
    return {r.sku: {"cj": float(r.cj or 0), "dias": int(r.dias), "ultima": r.ultima.isoformat() if r.ultima else None}
            for r in c.execute(q, {"skus": list(skus)})}


@router.get("")
def listar(limite_historial: int = 50):
    with _engine.connect() as c:
        act = [dict(r._mapping) for r in c.execute(sa.text(
            "SELECT * FROM mrp_faltantes_exclusiones WHERE activo ORDER BY creado_en DESC, sku"))]
        anu = [dict(r._mapping) for r in c.execute(sa.text(
            "SELECT * FROM mrp_faltantes_exclusiones WHERE NOT activo ORDER BY anulado_en DESC LIMIT :n"),
            {"n": max(1, min(limite_historial, 500))})]
        f30 = _faltante_30d(c, [a["sku"] for a in act])
    for a in act:
        a["oculto_30d"] = f30.get(a["sku"], {"cj": 0.0, "dias": 0, "ultima": None})
    return {"activas": act, "anuladas": anu, "tipos": list(TIPOS), "aviso": AVISO}


@router.get("/buscar")
def buscar(sku: str):
    """Vista previa antes de excluir: descripción, si ya está excluido y su faltante reciente."""
    s = _norm_sku(sku)
    with _engine.connect() as c:
        ya = c.execute(sa.text("SELECT id, creado_por, creado_en FROM mrp_faltantes_exclusiones "
                               "WHERE sku = :s AND activo"), {"s": s}).first()
        return {"sku": s, "descripcion": _descripcion(c, s),
                "ya_excluido": dict(ya._mapping) if ya is not None else None,
                "faltante_30d": _faltante_30d(c, [s]).get(s, {"cj": 0.0, "dias": 0, "ultima": None})}


@router.post("")
def crear(body: NuevaExclusion):
    _verificar_identidad(body.editor, body.motivo)
    s = _norm_sku(body.sku)
    if body.tipo not in TIPOS:
        raise HTTPException(422, f"Tipo inválido: {body.tipo}")
    with _engine.begin() as c:
        _verificar_pin(c, body.pin)
        if c.execute(sa.text("SELECT 1 FROM mrp_faltantes_exclusiones WHERE sku = :s AND activo"),
                     {"s": s}).first() is not None:
            raise HTTPException(409, f"El SKU {s} ya está excluido.")
        desc = (body.descripcion or "").strip() or _descripcion(c, s)
        eid = c.execute(sa.text("""INSERT INTO mrp_faltantes_exclusiones (sku, descripcion, tipo, motivo, creado_por)
                                   VALUES (:s, :d, :t, :m, :e) RETURNING id"""),
                        {"s": s, "d": desc, "t": body.tipo, "m": body.motivo.strip(),
                         "e": body.editor.strip()}).scalar()
    return {"id": eid, "sku": s, "aviso": AVISO}


@router.post("/{eid}/anular")
def anular(eid: int, body: Autorizacion):
    """Reactiva el SKU en el informe (la exclusión queda en el historial)."""
    _verificar_identidad(body.editor, body.motivo)
    with _engine.begin() as c:
        _verificar_pin(c, body.pin)
        r = c.execute(sa.text("SELECT sku, activo FROM mrp_faltantes_exclusiones WHERE id = :i FOR UPDATE"),
                      {"i": eid}).first()
        if r is None or not r.activo:
            raise HTTPException(404, "Exclusión no encontrada o ya anulada.")
        c.execute(sa.text("""UPDATE mrp_faltantes_exclusiones
                             SET activo = FALSE, anulado_por = :e, anulado_en = now(), motivo_anulacion = :m
                             WHERE id = :i"""),
                  {"e": body.editor.strip(), "m": body.motivo.strip(), "i": eid})
    return {"anulada": eid, "sku": r.sku,
            "aviso": "El SKU vuelve a verse de inmediato y se calcula desde la próxima corrida. "
                     "Los días en que estuvo excluido no se recalculan solos."}
