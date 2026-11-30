// ExclusionesFaltantes.jsx — Herramientas > Exclusiones faltantes (30-11-2026).
// Administra los SKU que NO deben aparecer en el Informe de Faltantes (maquila, descontinuados,
// unitarios mal detectados, etc.). Antes vivían en SKU_EXCLUIDOS de faltantes.py y cada cambio
// requería deploy. Backend: forecast/faltantes_exclusiones.py · tabla mrp_faltantes_exclusiones.
//   · Consultar es libre; excluir o reactivar pide nombre + PIN (el mismo de Parámetros) + motivo.
//   · Excluir oculta el SKU de inmediato (dashboard, Excel, correos) sin borrar su historial.
//   · Reactivar lo devuelve al informe; la exclusión queda en el historial.

import React, { useEffect, useState } from "react";

const API = process.env.REACT_APP_API_BASE || "";
const KEY_EDITOR = "params_editor";   // mismo nombre recordado que el panel de Parámetros

const C = {
  teal: "#1D9E75", tealLt: "#E1F5EE", tealMid: "#0F6E56",
  amber: "#EF9F27", amberLt: "#FAEEDA", amberDk: "#854F0B",
  red: "#E24B4A", redLt: "#FCEBEB", redDk: "#791F1F",
  purple: "#534AB7", purpleLt: "#EEEDFE",
  gray: "#5F5E5A", grayLt: "#F1EFE8",
  border: "#D3D1C7", text: "#2C2C2A", textMuted: "#888780",
};
const TIPOS = {
  maquila: ["Maquila", C.purpleLt, C.purple],
  descontinuado: ["Descontinuado", C.redLt, C.redDk],
  temporal: ["Discontinuado temporal", C.amberLt, C.amberDk],
  unitario: ["Unitario", "#E6F1FB", "#185FA5"],
  otro: ["Otro", C.grayLt, C.gray],
};
const st = {
  card: { background: "#fff", border: `0.5px solid ${C.border}`, borderRadius: 10, padding: "16px 20px", marginBottom: 16 },
  title: { fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 6 },
  sub: { fontSize: 12, color: C.gray, marginBottom: 12, lineHeight: 1.5 },
  label: { display: "flex", flexDirection: "column", gap: 3, fontSize: 11.5, color: C.gray },
  input: { padding: "6px 8px", border: `1px solid ${C.border}`, borderRadius: 6, fontSize: 13, width: "100%", boxSizing: "border-box" },
  btn: { padding: "7px 14px", border: `1px solid ${C.border}`, borderRadius: 6, background: "#fff", cursor: "pointer", fontSize: 12.5 },
  btnPri: { padding: "7px 16px", border: "none", borderRadius: 6, background: C.teal, color: "#fff", cursor: "pointer", fontSize: 12.5, fontWeight: 700 },
  pill: (bg, col) => ({ display: "inline-block", fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 10, background: bg, color: col, whiteSpace: "nowrap" }),
  th: { textAlign: "left", fontSize: 10.5, color: C.textMuted, padding: "4px 8px", borderBottom: `1px solid ${C.border}`, fontWeight: 700, whiteSpace: "nowrap" },
  td: { fontSize: 12, padding: "6px 8px", borderBottom: `1px solid ${C.grayLt}`, verticalAlign: "top" },
};
const fmtN = (n) => Math.round(Number(n || 0)).toLocaleString("es-CL");
const fmtF = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00").toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—");

async function api(method, path, body) {
  const r = await fetch(`${API}${path}`, {
    method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await r.json(); } catch { /* sin cuerpo */ }
  if (!r.ok) {
    const d = data?.detail;
    throw new Error(typeof d === "string" ? d : "No se pudo completar la operación.");
  }
  return data;
}

function Tipo({ t }) {
  const [l, bg, col] = TIPOS[t] || TIPOS.otro;
  return <span style={st.pill(bg, col)}>{l}</span>;
}

export default function ExclusionesFaltantes() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const [verHist, setVerHist] = useState(false);
  // formulario
  const [sku, setSku] = useState("");
  const [prev, setPrev] = useState(null);           // resultado de /buscar
  const [desc, setDesc] = useState("");
  const [tipo, setTipo] = useState("maquila");
  const [motivo, setMotivo] = useState("");
  // autorización (compartida por excluir y reactivar)
  const [editor, setEditor] = useState(() => { try { return localStorage.getItem(KEY_EDITOR) || ""; } catch { return ""; } });
  const [pin, setPin] = useState("");
  const authOk = editor.trim().length >= 3 && pin.length >= 4;
  const recordar = () => { try { localStorage.setItem(KEY_EDITOR, editor.trim()); } catch { /* sin storage */ } };

  const cargar = () => api("GET", "/faltantes/exclusiones").then(setData).catch((e) => setErr(e.message));
  useEffect(() => { cargar(); }, []);

  const buscar = async () => {
    setMsg(null); setErr(null); setPrev(null);
    try {
      const r = await api("GET", `/faltantes/exclusiones/buscar?sku=${encodeURIComponent(sku.trim())}`);
      setPrev(r); setDesc(r.descripcion || "");
    } catch (e) { setErr(e.message); }
  };

  const excluir = async () => {
    setMsg(null); setErr(null);
    if (!window.confirm(`¿Excluir ${prev.sku}${desc ? ` (${desc})` : ""} del informe de faltantes?\n\n` +
                        "Deja de verse de inmediato, también en los días anteriores. Se puede reactivar.")) return;
    try {
      const r = await api("POST", "/faltantes/exclusiones", { sku: prev.sku, tipo, descripcion: desc, motivo, editor, pin });
      recordar();
      setMsg(`${r.sku} excluido. ${r.aviso}`);
      setSku(""); setPrev(null); setDesc(""); setMotivo("");
      cargar();
    } catch (e) { setErr(e.message); }
  };

  const reactivar = async (x) => {
    setMsg(null); setErr(null);
    if (!authOk) return setErr("Completa tu nombre y el PIN (arriba) para reactivar.");
    const m = window.prompt(`¿Por qué vuelve ${x.sku} al informe de faltantes? (queda registrado)`);
    if (m === null) return;
    if (m.trim().length < 5) return setErr("El motivo debe tener al menos 5 caracteres.");
    try {
      const r = await api("POST", `/faltantes/exclusiones/${x.id}/anular`, { editor, pin, motivo: m.trim() });
      recordar();
      setMsg(`${r.sku} reactivado. ${r.aviso}`);
      cargar();
    } catch (e) { setErr(e.message); }
  };

  const puedeExcluir = prev && !prev.ya_excluido && authOk && motivo.trim().length >= 5;

  return (
    <div>
      <div style={st.card}>
        <div style={st.title}>Exclusiones del Informe de Faltantes</div>
        <div style={st.sub}>
          SKU que no deben medirse como faltante: maquila para terceros, descontinuados, unitarios que la regla
          automática no detecta, etc. La exclusión se aplica <b>de inmediato</b> en el dashboard, el Excel y los correos,
          incluso en los días anteriores, y el SKU deja de calcularse desde la próxima corrida. <b>No se borra el historial:</b> al
          reactivar, vuelve a verse.
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 10, maxWidth: 520, marginBottom: 12 }}>
          <label style={st.label}>Quien edita
            <input style={st.input} value={editor} onChange={(e) => setEditor(e.target.value)} placeholder="Nombre y apellido" />
          </label>
          <label style={st.label}>PIN de edición
            <input style={st.input} type="password" value={pin} onChange={(e) => setPin(e.target.value)} autoComplete="off" />
          </label>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", maxWidth: 520 }}>
          <label style={{ ...st.label, flex: 1 }}>SKU a excluir
            <input style={st.input} value={sku} placeholder="Ej.: 260019505"
                   onChange={(e) => { setSku(e.target.value); setPrev(null); }}
                   onKeyDown={(e) => { if (e.key === "Enter" && sku.trim()) buscar(); }} />
          </label>
          <button style={{ ...st.btn, opacity: sku.trim() ? 1 : .45 }} disabled={!sku.trim()} onClick={buscar}>Buscar</button>
        </div>

        {prev && (
          <div style={{ marginTop: 12, padding: 12, background: C.grayLt, borderRadius: 8, maxWidth: 820 }}>
            {prev.ya_excluido ? (
              <div style={{ fontSize: 12.5, color: C.amberDk }}>
                <b>{prev.sku}</b> ya está excluido (por {prev.ya_excluido.creado_por}, {fmtF(prev.ya_excluido.creado_en)}).
              </div>
            ) : (<>
              <div style={{ fontSize: 12.5, marginBottom: 10 }}>
                <b>{prev.sku}</b>{" · "}
                {prev.faltante_30d.dias > 0
                  ? <>últimos 30 días: <b>{fmtN(prev.faltante_30d.cj)} cj</b> de faltante en {prev.faltante_30d.dias} día(s), último el {fmtF(prev.faltante_30d.ultima)}. Dejarán de verse.</>
                  : <span style={{ color: C.gray }}>sin faltante en los últimos 30 días.</span>}
                {!prev.descripcion && <div style={{ color: C.amberDk, marginTop: 4 }}>
                  No se encontró la descripción en el sistema: revisa el código o escríbela abajo.</div>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
                <label style={st.label}>Descripción
                  <input style={st.input} value={desc} onChange={(e) => setDesc(e.target.value)} />
                </label>
                <label style={st.label}>Tipo
                  <select style={st.input} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                    {Object.entries(TIPOS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </label>
              </div>
              <label style={{ ...st.label, marginTop: 10 }}>Motivo
                <input style={st.input} value={motivo} onChange={(e) => setMotivo(e.target.value)}
                       placeholder="Ej.: Maquila para MULTI X, no es marca Traverso" />
              </label>
              <div style={{ marginTop: 10 }}>
                <button style={{ ...st.btnPri, opacity: puedeExcluir ? 1 : .45 }} disabled={!puedeExcluir} onClick={excluir}>
                  Excluir del informe</button>
                {!authOk && <span style={{ fontSize: 11.5, color: C.gray, marginLeft: 10 }}>Completa tu nombre y el PIN.</span>}
              </div>
            </>)}
          </div>
        )}
        {msg && <div style={{ fontSize: 12, marginTop: 10, color: C.tealMid }}>{msg}</div>}
        {err && <div style={{ fontSize: 12, marginTop: 10, color: C.redDk }}>{err}</div>}
      </div>

      <div style={st.card}>
        <div style={st.title}>SKU excluidos{data ? ` (${data.activas.length})` : ""}</div>
        <div style={st.sub}>"Oculto 30d" es el faltante de los últimos 30 días que no se está mostrando por la exclusión.
          Los SKU contables quedan fuera por diseño y no aparecen en esta lista.</div>
        {!data ? <div style={{ fontSize: 12, color: C.textMuted }}>Cargando…</div> : data.activas.length === 0
          ? <div style={{ fontSize: 12, color: C.textMuted }}>Sin exclusiones.</div> : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{["SKU", "Descripción", "Tipo", "Motivo", "Quién", "Desde", "Oculto 30d", ""].map((h) => <th key={h} style={st.th}>{h}</th>)}</tr></thead>
              <tbody>{data.activas.map((x) => (
                <tr key={x.id}>
                  <td style={{ ...st.td, fontWeight: 700, color: C.tealMid }}>{x.sku}</td>
                  <td style={st.td}>{x.descripcion || <span style={{ color: C.textMuted }}>—</span>}</td>
                  <td style={st.td}><Tipo t={x.tipo} /></td>
                  <td style={{ ...st.td, maxWidth: 300 }}>{x.motivo}</td>
                  <td style={st.td}>{x.creado_por}</td>
                  <td style={{ ...st.td, whiteSpace: "nowrap" }}>{fmtF(x.creado_en)}</td>
                  <td style={{ ...st.td, textAlign: "right", whiteSpace: "nowrap" }}>
                    {x.oculto_30d.cj > 0 ? `${fmtN(x.oculto_30d.cj)} cj` : <span style={{ color: C.textMuted }}>—</span>}</td>
                  <td style={st.td}><button style={{ ...st.btn, padding: "3px 8px", fontSize: 11 }} onClick={() => reactivar(x)}>Reactivar</button></td>
                </tr>))}</tbody>
            </table>
          </div>)}

        {data && data.anuladas.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <button style={{ ...st.btn, fontSize: 11.5 }} onClick={() => setVerHist(!verHist)}>
              {verHist ? "Ocultar" : "Ver"} historial de reactivaciones ({data.anuladas.length})</button>
            {verHist && (
              <div style={{ overflowX: "auto", marginTop: 8 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>{["SKU", "Descripción", "Tipo", "Excluido", "Reactivado", "Motivo reactivación"].map((h) => <th key={h} style={st.th}>{h}</th>)}</tr></thead>
                  <tbody>{data.anuladas.map((x) => (
                    <tr key={x.id}>
                      <td style={st.td}>{x.sku}</td>
                      <td style={st.td}>{x.descripcion || "—"}</td>
                      <td style={st.td}><Tipo t={x.tipo} /></td>
                      <td style={st.td}>{fmtF(x.creado_en)} · {x.creado_por}</td>
                      <td style={st.td}>{fmtF(x.anulado_en)} · {x.anulado_por}</td>
                      <td style={{ ...st.td, maxWidth: 300 }}>{x.motivo_anulacion}</td>
                    </tr>))}</tbody>
                </table>
              </div>)}
          </div>)}
      </div>
    </div>
  );
}
