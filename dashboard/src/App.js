import React, { useState, useEffect, useRef } from 'react';
import { ComposedChart, Line, Area, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import axios from 'axios';
import StockProyeccion from './components/StockProyeccion';
import DetalleProduccion from './components/DetalleProduccion';
import ProgramacionDiaria from './components/ProgramacionDiaria';
import StockDiario from './components/StockDiario';
import Faltantes from './components/Faltantes';
import ParametrosDiagnostico from './components/ParametrosDiagnostico';
import Campanas from './components/Campanas';
import MapaQuiebres from './components/MapaQuiebres';
import MiniStock from './components/MiniStock';
import Eventos from './components/Eventos';
import ConciliacionOF from './components/ConciliacionOF';
import FaltantesResumen from './components/FaltantesResumen';
import MonitorDatalake from './components/MonitorDatalake';
import ExclusionesFaltantes from './components/ExclusionesFaltantes';   // Herramientas > Exclusiones faltantes
import BitacoraEventos from './components/BitacoraEventos';
import DashboardOperacion from './components/DashboardOperacion';
import InformesOperacion from './components/InformesOperacion';
import AnalisisLinea from './components/AnalisisLinea';
import LoAprendido from './components/LoAprendido';
import Landing from './components/Landing';
import PrecisionForecast from './components/PrecisionForecast';
import Ayuda from './components/Ayuda';                 // Soporte > Ayuda
import PanelAyuda from './components/PanelAyuda';       // Ayuda contextual "?"
import MostacinFlotante, { MostacinChat } from './components/Mostacin';   // Chat de ayuda
import Academia from './components/Academia';           // Soporte > Academia
import { VERSION, FECHA_VERSION } from './version';      // Versión de la app (barra superior → Novedades)

const API = process.env.REACT_APP_API_BASE || '';
// BACKEND_URL: URL absoluta para navegaciones reales del browser (<a href>),
// distinto de API que es path relativo (funciona con el proxy del dev-server
// para fetch/XHR). En dev (dashboard:3000) backend esta en :8000.
// En produccion (mismo origen tras nginx) usa el origin sin cambio.
// En produccion (build con REACT_APP_API_BASE) las navegaciones reales del
// browser (<a href> a descargas del backend) tambien deben pasar por el proxy
// bajo /planificacion/api, si no dan 404. En dev se mantiene la logica
// absoluta a :8000 (un <a href> relativo no lo proxea el dev-server).
const BACKEND_URL = process.env.REACT_APP_API_BASE
  ? process.env.REACT_APP_API_BASE
  : (() => {
      const { protocol, hostname, port } = window.location;
      const backendPort = port === '3000' ? '8000' : port;
      return `${protocol}//${hostname}${backendPort ? ':' + backendPort : ''}`;
    })();

// (28-07-2026) Ancho del contenedor principal según la pestaña.
// Las vistas de TABLA (muchas columnas) aprovechan todo el monitor; las de texto y
// gráficos conservan el tope de 1100 px: una línea de ~1900 px se lee mal y los
// gráficos de altura fija (330 px) se achatan al estirarse.
// Para volver al comportamiento anterior, dejar TABS_ANCHAS vacío.
const TABS_ANCHAS = new Set(['parametros','detalle','stockdiario','programacion','campanas','resumen30','monitor','rendimiento','informeia','analisislinea','aprendido']);
const MAIN_MAXW_ANCHO = 1800;

// ── Modelo de navegación en dos niveles (mismos keys de tab de siempre) ──
const NAV = [
  { key:'home', label:'🏠 Inicio', tab:'home' },
  // Reorganización del menú (12-11-2026). Las claves de pestaña NO cambian: las usan la ayuda "?",
  // la Academia, Mostacín y el Landing. Una pestaña puede estar en dos secciones (Faltantes,
  // Resumen 30d, Precisión); irAPantalla() lleva a la primera sección que la contiene.
  // Ocultas del menú (el render sigue en este archivo, reversible): 'plan' (Plan de Producción)
  // y 'conciliacion' (Conciliación; Rendimiento usa su backend, no tocar).
  { key:'forecast', label:'📈 Forecast', tabs:[['forecast','Forecast de Demanda'],['eventos','Eventos'],['precision','Precisión Forecast']] },
  { key:'planificacion', label:'🏭 Planificación', tabs:[['stockdiario','Stock Diario'],['detalle','Detalle Producción'],['campanas','Campañas'],['programacion','Programación Diaria'],['bitacora','Bitácora']] },
  { key:'control', label:'📊 Control', tabs:[['faltantes','Faltantes'],['resumen30','Resumen 30d'],['quiebres','Mapa de Quiebres'],['analisislinea','Análisis de Línea']] },
  { key:'informes', label:'📑 Informes', tabs:[['faltantes','Faltantes'],['resumen30','Resumen 30d'],['precision','Precisión Forecast'],['rendimiento','Rendimiento'],['informeia','Informe semanal'],['aprendido','Base de conocimiento']] },
  { key:'herramientas', label:'🛠️ Herramientas', tabs:[['parametros','Parámetros'],['exclusiones','Exclusiones faltantes'],['monitor','Salud Datalake']] },
  { key:'soporte', label:'🛟 Soporte', tabs:[['ayuda','Ayuda'],['academia','Academia'],['mostacin','Chat de consultas'],['novedades','Novedades']] },
];

const C = {
  teal:'#1D9E75',tealLt:'#E1F5EE',tealMid:'#0F6E56',
  blue:'#185FA5',blueLt:'#E6F1FB',
  purple:'#534AB7',purpleLt:'#EEEDFE',
  amber:'#EF9F27',amberLt:'#FAEEDA',
  gray:'#5F5E5A',grayLt:'#F1EFE8',
  danger:'#E24B4A',dangerLt:'#FCEBEB',
  border:'#D3D1C7',text:'#2C2C2A',textMuted:'#888780',
};

const s = {
  app: {fontFamily:'Arial,sans-serif',background:'#F8F7F4',minHeight:'100vh',color:C.text},
  topbar: {background:C.teal,color:'#fff',padding:'0 28px',height:52,display:'flex',alignItems:'center',justifyContent:'space-between'},
  topTitle: {fontWeight:700,fontSize:15,letterSpacing:.3},
  topSub: {fontSize:12,opacity:.8},
  main: {maxWidth:1100,margin:'0 auto',padding:'24px 20px'},
  card: {background:'#fff',border:`0.5px solid ${C.border}`,borderRadius:10,padding:'16px 20px',marginBottom:16},
  cardTitle: {fontSize:13,fontWeight:700,color:C.text,marginBottom:12},
  metric: {background:C.grayLt,borderRadius:8,padding:'10px 14px',textAlign:'center'},
  mLabel: {fontSize:10,color:C.textMuted,textTransform:'uppercase',letterSpacing:'0.05em'},
  mValue: {fontSize:22,fontWeight:700,color:C.text,marginTop:2},
  mSub: {fontSize:11,color:C.textMuted,marginTop:2},
  grid4: {display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:10,marginBottom:16},
  grid2: {display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16},
  btn: {fontSize:12,padding:'7px 14px',borderRadius:7,border:`0.5px solid ${C.border}`,background:'#fff',color:C.text,cursor:'pointer',fontWeight:600},
  btnPrimary:{fontSize:12,padding:'7px 14px',borderRadius:7,border:'none',background:C.teal,color:'#fff',cursor:'pointer',fontWeight:600},
  badge: (bg,color)=>({display:'inline-block',background:bg,color,fontSize:10,fontWeight:700,padding:'2px 8px',borderRadius:10}),
  row: {display:'flex',alignItems:'center',gap:10,flexWrap:'wrap',marginBottom:14},
  pill: (color)=>({width:10,height:10,borderRadius:2,background:color,display:'inline-block',marginRight:4}),
  eventRow: {display:'flex',gap:8,alignItems:'center',padding:'6px 0',borderBottom:`0.5px solid ${C.border}`},
  input: {fontSize:12,padding:'5px 8px',borderRadius:6,border:`0.5px solid ${C.border}`,background:'#fff',color:C.text},
  alert: (type)=>({
    background:type==='ok'?C.tealLt:type==='warn'?C.amberLt:C.dangerLt,
    border:`0.5px solid ${type==='ok'?C.teal:type==='warn'?C.amber:C.danger}`,
    color:type==='ok'?'#085041':type==='warn'?'#633806':'#A32D2D',
    borderRadius:7,padding:'8px 12px',fontSize:12,marginBottom:10,
  }),
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extrae un string legible desde el error de axios.
 * Maneja: string, array de objetos Pydantic, objeto con message, etc.
 */
// Barra superior: fecha de hoy y semana ISO (lunes a domingo), la misma numeración "Sem NN"
// que usan los informes semanales.
const DIAS_CORTOS = ['dom','lun','mar','mié','jue','vie','sáb'];
function semanaISO(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dia = t.getUTCDay() || 7;            // lunes=1 … domingo=7
  t.setUTCDate(t.getUTCDate() + 4 - dia);   // jueves de la misma semana
  const ini = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - ini) / 86400000 + 1) / 7);
}
function fechaBarra(d) {
  const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${DIAS_CORTOS[d.getDay()]} ${dd}-${mm}-${d.getFullYear()} · Sem ${semanaISO(d)}`;
}
// created_at del plan: si viene sin zona horaria se asume UTC.
function parseFechaUTC(v) {
  if (!v) return NaN;
  const s = String(v);
  return Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s.replace(' ', 'T') + 'Z');
}

// (v2.3.0) "dd-mm hh:mm" en hora local, para el número de plan y el aviso de plan nuevo.
function fmtGenerado(v) {
  const t = parseFechaUTC(v);
  if (isNaN(t)) return '';
  const d = new Date(t), p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function extractErrorMsg(e) {
  const detail = e?.response?.data?.detail;
  if (!detail) return e?.message || 'Error desconocido';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail.map(d => d.msg || d.message || JSON.stringify(d)).join(' · ');
  }
  if (typeof detail === 'object') return detail.msg || detail.message || JSON.stringify(detail);
  return String(detail);
}

// ── Componentes ───────────────────────────────────────────────────────────────

const CustomTooltip = ({active,payload,label}) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{background:'#fff',border:`0.5px solid ${C.border}`,borderRadius:8,padding:'10px 14px',fontSize:12}}>
      <div style={{fontWeight:700,marginBottom:6,color:C.text}}>{label}</div>
      {payload.map((p,i) => (
        <div key={i} style={{color:p.color||C.text,marginBottom:2}}>
          <span style={s.pill(p.color||C.teal)}/>{p.name}: <strong>{Math.round(p.value).toLocaleString('es-CL')}</strong>
        </div>
      ))}
    </div>
  );
};

function SkuSearch({skus, value, onChange}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const ref = useRef(null);
  const selected = skus.find(s => s.sku === value);
  const filtered = query.trim() === ''
    ? skus.slice(0, 100)
    : skus.filter(s => s.sku.toLowerCase().includes(query.toLowerCase()) || (s.descripcion||'').toLowerCase().includes(query.toLowerCase()));

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) { setOpen(false); setQuery(''); } };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const select = (sku) => { onChange(sku.sku); setQuery(''); setOpen(false); };

  return (
    <div ref={ref} style={{position:'relative',flex:1,maxWidth:480}}>
      <input
        style={{...s.input,width:'100%',fontSize:13,padding:'7px 10px',borderColor:focused?C.teal:C.border,outline:'none',boxSizing:'border-box'}}
        placeholder="Buscar por código o nombre de SKU..."
        value={open ? query : (selected ? `${selected.sku} — ${selected.descripcion}` : '')}
        onChange={e => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => { setFocused(true); setOpen(true); setQuery(''); }}
        onBlur={() => setFocused(false)}
      />
      {open && filtered.length > 0 && (
        <div style={{position:'absolute',top:'100%',left:0,right:0,zIndex:200,background:'#fff',border:`0.5px solid ${C.border}`,borderRadius:8,boxShadow:'0 4px 16px rgba(0,0,0,.10)',maxHeight:320,overflowY:'auto',marginTop:2}}>
          {query.trim() === '' && <div style={{fontSize:10,color:C.textMuted,padding:'6px 12px',borderBottom:`0.5px solid ${C.border}`}}>Top 100 por volumen · escribe para buscar todos</div>}
          {filtered.map((sk, i) => (
            <div key={sk.sku} onMouseDown={() => select(sk)}
              style={{padding:'8px 12px',cursor:'pointer',fontSize:12,background:sk.sku===value?C.tealLt:i%2===0?'#fff':C.grayLt,borderBottom:`0.5px solid ${C.border}`,display:'flex',gap:8,alignItems:'baseline'}}>
              <span style={{fontWeight:700,color:C.teal,minWidth:90,flexShrink:0}}>{sk.sku}</span>
              <span style={{color:C.text}}>{sk.descripcion}</span>
              <span style={{color:C.textMuted,marginLeft:'auto',fontSize:11,flexShrink:0}}>{Math.round(sk.volumen_total||0).toLocaleString('es-CL')} u.</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── App principal ─────────────────────────────────────────────────────────────

// ── Hook columnas redimensionables ───────────────────────────────────────────
function useResizableColumns(initialWidths) {
  const [widths, setWidths] = useState(initialWidths);
  const dragRef = useRef({ active: false, index: 0, startX: 0, startW: 0 });

  const onMouseDown = (index) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = { active: true, index, startX: e.clientX, startW: widths[index] };

    const onMove = (ev) => {
      if (!dragRef.current.active) return;
      const { index: idx, startX, startW } = dragRef.current;
      const newW = Math.max(40, startW + ev.clientX - startX);
      setWidths(prev => {
        const next = [...prev];
        next[idx] = newW;
        return next;
      });
    };

    const onUp = () => {
      dragRef.current.active = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  return { widths, onMouseDown };
}

// -- Error boundary global --------------------------------------------------
// Si cualquier error de render revienta el arbol (p.ej. un endpoint que
// responde algo inesperado), en build de produccion NO hay overlay: la
// pantalla queda en blanco sin pista. Este boundary muestra un mensaje
// legible en su lugar. Debe ser PADRE de AppInner (un boundary no atrapa
// errores de su propio render), por eso AppInner va envuelto en el export
// default del final del archivo.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, msg: '' };
  }
  static getDerivedStateFromError(err) {
    return { hasError: true, msg: (err && err.message) ? err.message : String(err) };
  }
  componentDidCatch(err, info) {
    console.error('ErrorBoundary capturo un error de render:', err, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{fontFamily:'Arial,sans-serif',padding:'40px 24px',maxWidth:640,margin:'40px auto',
          background:'#fff',border:'0.5px solid #D3D1C7',borderRadius:10,color:'#2C2C2A'}}>
          <div style={{fontSize:16,fontWeight:700,marginBottom:10}}>No se pudieron cargar los datos</div>
          <div style={{fontSize:13,lineHeight:1.5,color:'#5F5E5A'}}>
            Ocurrio un error al mostrar la aplicacion. Suele deberse a que el backend
            no respondio lo esperado (conexion, proxy o servicio caido).
          </div>
          <div style={{fontSize:12,marginTop:14,color:'#888780'}}>
            Detalle tecnico: {this.state.msg}
          </div>
          <button
            onClick={() => window.location.reload()}
            style={{marginTop:18,fontSize:12,padding:'8px 16px',borderRadius:7,border:'none',
              background:'#1D9E75',color:'#fff',cursor:'pointer',fontWeight:600}}>
            Reintentar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppInner() {
  const [skus, setSkus] = useState([]);
  const [selSku, setSelSku] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Helper: formatea un ISO timestamp como "hace X min/h/dias"
  const formatTimestampRelativo = (iso) => {
    if (!iso) return '';
    const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (diffMin < 1) return 'recien';
    if (diffMin < 60) return `hace ${diffMin} min`;
    const diffH = Math.round(diffMin / 60);
    if (diffH < 24) return `hace ${diffH} h`;
    return `hace ${Math.round(diffH / 24)} dias`;
  };
  const [dbStatus, setDbStatus] = useState(null);
  const [csvMode] = useState(false);   // fuente fija: SQL Server (selector quitado 12-11-2026)
  const [csvPath] = useState('/app/data/ventas.csv');
  const [periods, setPeriods] = useState(26);
  const [canal, setCanal] = useState('');
  const [canales, setCanales] = useState([]);
  const [activeTab, setActiveTab] = useState('home');
  const [activeSection, setActiveSection] = useState('home');
  // Soporte: panel "?" de la pantalla actual y destino a abrir en la pestaña Ayuda
  const [panelAyuda, setPanelAyuda] = useState(false);
  const [ayudaDestino, setAyudaDestino] = useState(null);
  const [destinoNovedades] = useState({ id: 'novedades', t: 0 });   // Soporte > Novedades = artículo de Ayuda
  const irAPantalla = (tab) => {
    const sec = NAV.find(n => n.tab === tab || (n.tabs || []).some(([t]) => t === tab));
    if (sec) { setActiveSection(sec.key); setActiveTab(tab); }
  };
  const abrirEnAyuda = (id) => {
    setPanelAyuda(false);
    setAyudaDestino(id ? { id, t: Date.now() } : null);
    setActiveSection('soporte'); setActiveTab('ayuda');
  };
  const [stockSku, setStockSku] = useState('');  // SKU pre-seleccionado en tab stock
  const [stockNav,  setStockNav]  = useState(0);   // contador para forzar navegación

  const irAStock = (sku) => {
    setStockSku(sku);
    setStockNav(n => n + 1);   // fuerza re-render aunque el SKU sea el mismo
    setActiveTab('stockdiario');   // navega a Stock Diario (antes: 'stock' / Stock por SKU)
  };
  // Plan persiste entre refreshes via localStorage. El usuario decide cuando
  // regenerarlo con el boton "Regenerar Plan" (cierra V6.36 — auto-trigger
  // hacia esperar ~90s en cada refresh).
  const [plan, setPlan] = useState(() => {
    try {
      const cached = localStorage.getItem('traverso:lastPlan');
      return cached ? JSON.parse(cached) : null;
    } catch { return null; }
  });
  const [lastPlanTimestamp, setLastPlanTimestamp] = useState(() => {
    return localStorage.getItem('traverso:lastPlanTimestamp') || null;
  });
  // V6.38: planStale marca el plan como desactualizado cuando el operador
  // modifica/desaprueba una OF. Persiste en localStorage para sobrevivir
  // refreshes. Se limpia cuando se regenera con exito.
  const [planStale, setPlanStale] = useState(() => {
    return localStorage.getItem('traverso:planStale') === '1';
  });
  const marcarPlanStale = () => {
    localStorage.setItem('traverso:planStale', '1');
    localStorage.setItem('traverso:planStaleDesde', new Date().toISOString());
    setPlanStale(true);
  };
  // Fecha y semana en la barra superior (se refresca cada minuto por si la app queda abierta).
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  const [planLoading, setPlanLoading] = useState(false);
  const [planHorizonte, setPlanHorizonte] = useState(4);
  const [planOptimizar, setPlanOptimizar] = useState(true);
  // Filtro VISUAL de la tabla del plan por línea (no regenera plan, no afecta KPIs).
  const [filtroLinea, setFiltroLinea] = useState('');  // '' = todas
  // Anchos iniciales columnas tabla plan (en px): N°Orden SKU Desc Tipo F.Entrada F.Lanzam Cajas Línea Alerta Acciones
  const { widths: colWidths, onMouseDown: onColDrag } = useResizableColumns(
    [120, 90, 180, 55, 90, 100, 70, 55, 160, 80]
  );
  const [stockRefreshing, setStockRefreshing] = useState(false);
  const [ordenesAprobadas, setOrdenesAprobadas] = useState([]);  // {key, cantidad_real_cj, responsable, comentario, ts}
  const [modalOrden, setModalOrden] = useState(null);   // orden a aprobar
  const [aprobForm, setAprobForm]   = useState({});     // campos del form
  const [aprobando, setAprobando]   = useState(false);
  const [stockInfo, setStockInfo] = useState(null);
  const [events] = useState([   // sin UI desde 12-11-2026 (eventos en Forecast > Eventos); inactivos
    {name:'promo_verano', label:'Promo verano', dates:'', value:1.25, active:false},
    {name:'nuevo_competidor', label:'Nuevo competidor', dates:'', value:0.88, active:false},
  ]);
  const canalRef = useRef('');
  const fcReqRef = useRef(0);   // Forecast: id de la última consulta (descarta respuestas viejas)

  useEffect(() => {
    axios.get(`${API}/health`).then(r => setDbStatus(r.data)).catch(() => setDbStatus({status:'error'}));
  }, []);

  useEffect(() => {
    axios.get(`${API}/dimensions`).then(r => { setCanales(Array.isArray(r.data?.canales) ? r.data.canales : []); }).catch(() => {});
  }, []);

  useEffect(() => {
    axios.get(`${API}/stock/summary`).then(r => setStockInfo(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    axios.get(`${API}/ordenes/aprobadas`)
      .then(r => setOrdenesAprobadas(Array.isArray(r.data) ? r.data : []))
      .catch(() => {});
  }, []);

  // Cargar el PLAN VIGENTE persistido (el que promovio el cron). El dashboard
  // lo muestra por defecto; el boton 'Generar plan' queda deshabilitado (warm
  // start futuro). Si no hay vigente, deja el plan como estaba (cache local).
  const [planFrescura, setPlanFrescura] = useState(null);
  // (v2.3.0) planNuevo: el plan vigente cambió respecto del que muestra la pantalla.
  const [planNuevo, setPlanNuevo] = useState(null);
  const cargarPlanVigente = () => {
    return axios.get(`${API}/plan/vigente`)
      .then(r => {
        if (r.data && r.data.disponible) {
          setPlan(r.data);
          setPlanNuevo(null);
          // "OF modificadas" se apaga cuando el plan vigente se generó DESPUÉS del último cambio.
          // Marcas antiguas sin fecha (de cuando solo se limpiaba con runPlan) también se apagan.
          if (localStorage.getItem('traverso:planStale') === '1') {
            const desde = Date.parse(localStorage.getItem('traverso:planStaleDesde') || '');
            const creado = parseFechaUTC(r.data.created_at);
            if (isNaN(desde) || (!isNaN(creado) && creado > desde)) {
              localStorage.removeItem('traverso:planStale');
              localStorage.removeItem('traverso:planStaleDesde');
              setPlanStale(false);
            }
          }
          setPlanFrescura({
            stockEsHoy: r.data.stock_es_hoy,
            advertencia: r.data.advertencia_frescura,
            timestampStock: r.data.timestamp_stock,
            createdAt: r.data.created_at,
            gap: r.data.gap, horizonteSem: r.data.horizonte_sem,
          });
          if (r.data.stock_info) setStockInfo(r.data.stock_info);
        }
      })
      .catch(() => {});
  };
  useEffect(() => { cargarPlanVigente(); }, []);
  // (v2.3.0) Aviso de plan más nuevo: consulta liviana cada 5 min y al volver a la pestaña. Si el
  // plan vigente no es el que se muestra, aviso en la barra (sin recarga automática: el usuario
  // podría estar a mitad de una edición).
  const planIdRef = useRef(null);
  useEffect(() => { planIdRef.current = plan?.plan_id ?? null; }, [plan]);
  useEffect(() => {
    const chequear = () => {
      axios.get(`${API}/plan/vigente/meta`).then(r => {
        const m = r.data;
        setPlanNuevo(m && m.disponible && m.plan_id !== planIdRef.current ? m : null);
      }).catch(() => {});
    };
    const id = setInterval(chequear, 5 * 60 * 1000);
    const t0 = setTimeout(chequear, 20000);
    const onVis = () => { if (document.visibilityState === 'visible') chequear(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(id); clearTimeout(t0); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  useEffect(() => {
    const params = csvMode ? {use_csv: csvPath} : {};
    axios.get(`${API}/skus`, {params})
      .then(r => { const data = Array.isArray(r.data) ? r.data : []; if (!Array.isArray(r.data)) setError('Respuesta inesperada al cargar SKUs (no es una lista). Revisa la conexion con el backend.'); setSkus(data); if (data.length > 0 && !selSku) setSelSku(data[0].sku); })
      .catch(e => setError(`Error cargando SKUs: ${extractErrorMsg(e)}`));
  }, [csvMode, csvPath]);

  const runForecast = async (forceRetrain = false) => {
    if (!selSku) return;
    const reqId = ++fcReqRef.current;
    setLoading(true); setError(''); setResult(null);
    const canalVal = canalRef.current || null;
    const activeEvents = events
      .filter(e => e.active && e.dates.trim())
      .map(e => ({name:e.name, dates:e.dates.split(',').map(d=>d.trim()).filter(Boolean), value:parseFloat(e.value), label:e.label}));
    try {
      const {data} = await axios.post(`${API}/forecast`, {
        sku: selSku, canal: canalVal, zona: null,
        periods: Number(periods), freq:'W',
        events: activeEvents, force_retrain: forceRetrain,
        use_csv: csvMode ? csvPath : null,
      });
      if (reqId !== fcReqRef.current) return;   // llegó otra consulta después
      setResult(data);
    } catch(e) {
      if (reqId === fcReqRef.current) setError(`Error: ${extractErrorMsg(e)}`);
    } finally {
      if (reqId === fcReqRef.current) setLoading(false);
    }
  };

  // Forecast de Demanda (12-11-2026): se muestra solo al elegir SKU, canal o semanas, usando el
  // modelo en caché. Reemplaza los botones "Generar forecast" y "Reentrenar": el forecast diario y
  // el reentrenamiento semanal (domingos) los hace el cron. Endpoints /forecast y /train/batch intactos.
  useEffect(() => {
    if (activeTab === 'forecast' && selSku) runForecast(false);
  }, [activeTab, selSku, canal, periods]);

  const runPlan = async () => {
    setPlanLoading(true); setPlan(null); setError('');
    try {
      const {data} = await axios.post(`${API}/plan`, {
        horizonte_semanas: Number(planHorizonte),
        canal: canalRef.current || null,
        optimizar: planOptimizar,
      });
      setPlan(data);
      // Cachear plan para sobrevivir refreshes (V6.36)
      try {
        localStorage.setItem('traverso:lastPlan', JSON.stringify(data));
        const ts = new Date().toISOString();
        localStorage.setItem('traverso:lastPlanTimestamp', ts);
        setLastPlanTimestamp(ts);
        // V6.38: limpiar stale tras regeneracion exitosa
        localStorage.removeItem('traverso:planStale');
        localStorage.removeItem('traverso:planStaleDesde');
        setPlanStale(false);
      } catch (e) { console.warn('No se pudo cachear plan en localStorage:', e); }
      // V6.48: refetch de ordenesAprobadas para reconciliar el state local
      // con la verdad de BD. Sin esto, modificaciones locales (desaprobaciones
      // via setOrdenesAprobadas que despues son re-aprobadas en BD por otro
      // flujo, o cambios de version no reflejados) dejan el grid mostrando
      // OFs como pendientes cuando en BD estan aprobadas.
      try {
        const aps = await axios.get(`${API}/ordenes/aprobadas`);
        setOrdenesAprobadas(aps.data || []);
      } catch (e) { console.warn('No se pudieron refetchear aprobadas:', e); }
      // Actualizar resumen de stock si viene en la respuesta
      if (data.stock_info) setStockInfo(data.stock_info);
    } catch(e) {
      setError(`Error plan: ${extractErrorMsg(e)}`);
    } finally {
      setPlanLoading(false);
    }
  };

  // ── Auto-trigger del plan: ELIMINADO el 12/05/2026 (V6.36) ─────────────
  // Antes: cada refresh regeneraba el plan (~90s espera) porque setState
  // arrancaba en null. Ahora el plan persiste en localStorage entre refreshes
  // (single source: el state inicializado en useState al montar el componente).
  // El usuario regenera explicitamente con el boton "Regenerar Plan".
  //
  // Helper para mostrar "hace X minutos / horas / dias" en la UI.

  // (sin useEffect — el cache de localStorage hace el trabajo)

  const refreshStock = async () => {
    setStockRefreshing(true); setError('');
    try {
      // Iniciar refresh en background
      await axios.post(`${API}/stock/refresh`);
      // Polling cada 3 segundos hasta que termine
      let intentos = 0;
      const poll = setInterval(async () => {
        intentos++;
        try {
          const {data: st} = await axios.get(`${API}/stock/refresh/status`);
          if (st.status === 'ok') {
            clearInterval(poll);
            setStockRefreshing(false);
            axios.get(`${API}/stock/summary`).then(r => setStockInfo(r.data)).catch(() => {});
          } else if (st.status === 'error') {
            clearInterval(poll);
            setStockRefreshing(false);
            setError(`Error actualizando stock: ${st.mensaje}`);
          } else if (intentos > 40) {
            // timeout 2 minutos
            clearInterval(poll);
            setStockRefreshing(false);
            setError('Timeout actualizando stock — intenta de nuevo');
          }
        } catch(e) {
          clearInterval(poll);
          setStockRefreshing(false);
          setError(`Error actualizando stock: ${extractErrorMsg(e)}`);
        }
      }, 3000);
    } catch(e) {
      setStockRefreshing(false);
      setError(`Error actualizando stock: ${extractErrorMsg(e)}`);
    }
  };

  const abrirModal = (orden) => {
    setModalOrden(orden);
    // Si ya estaba aprobada, precargar con los valores aprobados
    const aprobada = aprobadaMap[ordenKey(orden)];
    setAprobForm({
      cantidad_real_cj:       aprobada?.cantidad_real_cj    ?? orden.cantidad_cajas,
      // v1.2: prefill con la fecha exacta del optimizador (día), no el agrupador semanal.
      // Si la orden viene de una respuesta vieja sin fecha_*, cae a semana_*.
      fecha_lanzamiento_real: aprobada?.fecha_lanzamiento_real ?? orden.fecha_lanzamiento ?? orden.semana_emision,
      fecha_entrada_real:     aprobada?.fecha_entrada_real    ?? orden.fecha_entrada_real ?? orden.semana_necesidad,
      responsable:            aprobada?.responsable ?? '',
      comentario:             aprobada?.comentario  ?? '',
    });
  };

  const cerrarModal = () => { setModalOrden(null); setAprobForm({}); };

  const submitAprobacion = async () => {
    if (!aprobForm.responsable?.trim()) {
      alert('El campo Responsable es obligatorio');
      return;
    }
    setAprobando(true);
    try {
      const {data: aprobData} = await axios.post(`${API}/ordenes/aprobar`, {
        sku:                    modalOrden.sku,
        descripcion:            modalOrden.descripcion,
        tipo:                   modalOrden.tipo,
        semana_emision:         modalOrden.semana_emision,
        semana_necesidad:       modalOrden.semana_necesidad,
        cantidad_sugerida_cj:   modalOrden.cantidad_cajas,
        cantidad_real_cj:       Number(aprobForm.cantidad_real_cj),
        // V6.46: NO usar `|| 1` (falsy-coalescing): al editar una OF ya aprobada
        // modalOrden no trae u_por_caja y se enviaba 1, dejando cantidad_real_u en
        // CAJAS. El backend resuelve el upc real desde parametros MRP si va null.
        u_por_caja:             modalOrden.u_por_caja ?? null,
        responsable:            aprobForm.responsable,
        comentario:             aprobForm.comentario || '',
        linea:                  modalOrden.linea || '',
        fecha_lanzamiento:      modalOrden.fecha_lanzamiento || modalOrden.semana_emision || '',
        fecha_lanzamiento_real: aprobForm.fecha_lanzamiento_real || '',
        fecha_entrada_real:     aprobForm.fecha_entrada_real     || '',
        plan_id:                plan?.plan_id ?? null,   // v2.3.0: el backend rechaza (409) si ya no es el vigente
      });
      setOrdenesAprobadas(prev => {
        // Dedup por numero_of (PK estable). Si la orden ya estaba aprobada,
        // la reemplaza; si es nueva, la agrega.
        const numero = aprobData.numero_of;
        return [...prev.filter(a => a.numero_of !== numero), aprobData];
      });
      // Reflejar la aprobacion en el plan en memoria sin esperar al proximo
      // runPlan: reemplazar el OFT tentativo por el OF definitivo y marcar
      // aprobada=true. Match por numero_of (el OFT-... que tenia la fila
      // clickeada), unico por OFT incluso cuando el optimizer parte un SKU
      // en varias OFTs dentro de la misma semana. No usar (sku, se, sn)
      // como clave porque no es unica: el plan tiene multiples OFTs del
      // mismo SKU con misma semana cuando el batch se parte (~43% de OFTs
      // en h=4 estan en tuplas duplicadas, ver V6.24/V6.32).
      const oftAnterior = modalOrden.numero_of;
      setPlan(prev => {
        if (!prev?.ordenes) return prev;
        return {
          ...prev,
          ordenes: prev.ordenes.map(o =>
            o.numero_of === oftAnterior
              ? { ...o, numero_of: aprobData.numero_of, aprobada: true }
              : o
          ),
        };
      });
      // V6.43: marcar plan stale solo si la aprobacion difiere de lo sugerido
      // por el optimizer (en cantidad o en fecha de lanzamiento). Aprobar tal
      // cual lo sugiere el sistema no rompe el balance global del plan, asi
      // que no hay nada que regenerar. Pero un cambio si invalida los calculos
      // de cap/N_max para el resto del plan -> avisamos.
      const cantSugerida = Number(modalOrden.cantidad_cajas);
      const cantAprobada = Number(aprobForm.cantidad_real_cj);
      const fechaSugerida = String(modalOrden.fecha_lanzamiento || modalOrden.semana_emision || '').slice(0,10);
      const fechaAprobada = String(aprobForm.fecha_lanzamiento_real || '').slice(0,10);
      const cambioCantidad = !isNaN(cantSugerida) && !isNaN(cantAprobada) && cantSugerida !== cantAprobada;
      const cambioFecha = fechaAprobada && fechaSugerida && fechaAprobada !== fechaSugerida;
      if (cambioCantidad || cambioFecha) {
        marcarPlanStale();
      }
      cerrarModal();
    } catch(e) {
      if (e?.response?.status === 409) {
        // v2.3.0: el plan cambió desde que se abrió la página -> se actualiza y no se aprueba
        alert(e.response.data?.detail || 'El plan cambió. Revisa la orden en el plan actualizado antes de aprobar.');
        cerrarModal();
        cargarPlanVigente();
      } else {
        alert(`Error: ${e?.response?.data?.detail || e.message}`);
      }
    } finally {
      setAprobando(false);
    }
  };

  const chartData = React.useMemo(() => {
    if (!result) return [];
    const hist = (result.history||[]).map(h => ({fecha:h.fecha?.slice(0,10), real:Math.round(h.real)}));
    const lastHistDate = hist[hist.length-1]?.fecha;
    const fore = (result.forecast||[])
      .filter(f => f.ds >= (lastHistDate||''))
      .map(f => ({fecha:f.ds?.slice(0,10), forecast:Math.round(f.yhat), lowerBound:Math.round(f.yhat_lower), upperBound:Math.round(f.yhat_upper), trend:Math.round(f.trend)}));
    const merged = {};
    hist.forEach(h => { merged[h.fecha] = {...merged[h.fecha], ...h}; });
    fore.forEach(f => { merged[f.fecha] = {...merged[f.fecha], ...f}; });
    return Object.values(merged).sort((a,b) => a.fecha.localeCompare(b.fecha));
  }, [result]);

  const metrics = result?.metrics || {};
  const mapeOk = metrics.mape !== null && metrics.mape !== undefined;
  const mapeType = !mapeOk ? 'warn' : metrics.mape < 10 ? 'ok' : metrics.mape < 20 ? 'warn' : 'error';
  const todayStr = new Date().toISOString().slice(0, 10);
  const selectedSku = skus.find(s => s.sku === selSku);
  // v1.2: match por numero_of (PK estable en mrp_aprobaciones).
  // Antes: triple `sku__sem_nec__sem_emi` que se rompía si el optimizer
  // recalculaba semana_emision/semana_necesidad entre corridas.
  const ordenKey = (o) => o.numero_of;
  const aprobadaMap = Object.fromEntries(ordenesAprobadas.map(a => [a.numero_of, a]));
  const tipoColor = (tipo) => tipo==='PRODUCCION' ? {bg:C.tealLt,color:C.teal} : tipo==='IMPORTACION' ? {bg:C.purpleLt,color:C.purple} : {bg:C.amberLt,color:C.amber};

  // ── Descarga del plan completo a CSV (formato Chile) ────────────────────────
  // Exporta TODAS las ordenes de plan.ordenes (sugeridas + aprobadas), con las
  // mismas columnas que la tabla del dashboard + una columna Estado que en la
  // UI se ve por color/badge. Formato Chile: separador ';', decimales con ','
  // y fechas dd-mm-yyyy. BOM UTF-8 para que Excel muestre bien los acentos.
  // Reutiliza exactamente la logica de la tabla (aprobadaMap, fechas de fallback).
  const descargarPlanCSV = () => {
    if (!plan?.ordenes?.length) return;

    // ISO (yyyy-mm-dd) -> dd-mm-yyyy. Deja intacto lo que no matchee.
    const fechaCL = (v) => {
      const s = String(v ?? '').slice(0, 10);
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? `${m[3]}-${m[2]}-${m[1]}` : (v ?? '');
    };
    // Numero -> string con separador decimal ',' (es-CL). Sin separador de miles
    // para no chocar con el ';' de columnas.
    const numCL = (n) => (n == null || isNaN(n)) ? '' : String(n).replace('.', ',');
    // Escapa un campo para CSV: envuelve en comillas si tiene ';', comillas o salto.
    const esc = (v) => {
      const str = String(v ?? '');
      return /[";\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };

    // Misma F. Entrada que la tabla: aprobada.fecha_entrada_real > o.fecha_entrada_real
    // > fallback lead-time desde semana_emision/necesidad.
    const fEntrada = (o, aprobada) => {
      if (aprobada?.fecha_entrada_real) return aprobada.fecha_entrada_real;
      if (o.fecha_entrada_real) return o.fecha_entrada_real;
      const ltD = Math.round((o.lead_time_sem ?? 1) * 7);
      const base = o.semana_emision || o.semana_necesidad;
      if (!base) return '';
      const d = new Date(base + 'T12:00:00');
      d.setDate(d.getDate() + ltD);
      return d.toISOString().slice(0, 10);
    };

    const cols = ['N° Orden','Estado','SKU','Descripción','Tipo','F. Entrada',
                  'F. Lanzamiento','Cajas (cj)','Línea','Alerta'];

    // Mismo orden que la tabla: por fecha_lanzamiento, desempate por SKU.
    const filas = (plan.ordenes || [])
      .slice()
      .sort((a, b) => {
        const fa = (a.fecha_lanzamiento || a.semana_emision || '').slice(0,10);
        const fb = (b.fecha_lanzamiento || b.semana_emision || '').slice(0,10);
        if (fa !== fb) return fa.localeCompare(fb);
        return (a.sku || '').localeCompare(b.sku || '');
      })
      .map((o) => {
        const aprobada = aprobadaMap[ordenKey(o)];
        const cantMostrar = aprobada ? aprobada.cantidad_real_cj : o.cantidad_cajas;
        return [
          aprobada ? (aprobada.numero_of || o.numero_of) : o.numero_of,
          aprobada ? 'Aprobada' : 'Sugerida',
          o.sku,
          o.descripcion,
          o.tipo,
          fechaCL(fEntrada(o, aprobada)),
          fechaCL(o.fecha_lanzamiento || o.semana_emision),
          numCL(cantMostrar),
          o.linea || '',
          o.alerta || '',
        ];
      });

    const lineas = [cols, ...filas].map(row => row.map(esc).join(';'));
    const csv = '\uFEFF' + lineas.join('\r\n');   // BOM UTF-8 para Excel
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plan_produccion_traverso_${todayStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div style={s.app}>
      {/* Topbar */}
      <div className="no-print" style={s.topbar}>
        <div>
          <div style={s.topTitle}>Traverso S.A. — Sistema de Planificación de Producción</div>
          <div style={s.topSub}>
            <span onClick={() => irAPantalla('novedades')} title="Ver las novedades de esta versión"
              style={{cursor:'pointer',textDecoration:'underline',textUnderlineOffset:2}}>
              Versión {VERSION} · {FECHA_VERSION}
            </span>
          </div>
        </div>
        <div style={{display:'flex',gap:10,alignItems:'center'}}>
          <span style={{fontSize:12,opacity:.9,whiteSpace:'nowrap'}} title="Fecha de hoy y semana ISO (lunes a domingo)">{fechaBarra(ahora)}</span>
          {/* Soporte: ayuda contextual de la pantalla actual */}
          <button onClick={() => setPanelAyuda(true)} title="Ayuda de esta pantalla" aria-label="Ayuda de esta pantalla"
            style={{width:28,height:28,borderRadius:'50%',border:'1.5px solid rgba(255,255,255,.85)',background:'transparent',
              color:'#fff',fontWeight:700,fontSize:14,cursor:'pointer',lineHeight:1}}>?</button>
          {/* v2.3.0: la pantalla muestra un plan que ya no es el vigente */}
          {planNuevo && (
            <span style={{...s.badge(C.dangerLt, '#A32D2D'), fontWeight: 600, cursor: 'pointer'}}
              onClick={() => cargarPlanVigente()}
              title="Se generó un plan nuevo después de abrir la página. Lo que ves está desactualizado. Clic para actualizar.">
              ⟳ Hay un plan más nuevo (#{planNuevo.plan_id}{planNuevo.created_at ? `, ${fmtGenerado(planNuevo.created_at)}` : ''}) · Actualizar
            </span>
          )}
          {/* V6.38: badge global de plan desactualizado (visible en todas las pestañas) */}
          {planStale && (
            <span style={{
              ...s.badge(C.amberLt, '#854F0B'),
              fontWeight: 600,
              cursor: 'pointer'
            }}
            onClick={() => { setActiveSection('planificacion'); setActiveTab('detalle'); }}
            title="Se modificaron OF después del plan vigente. Se incorporan en la próxima corrida automática del plan (06:00). Click para ir a Detalle Producción">
              ⚠ OF modificadas desde el último plan
            </span>
          )}
          {dbStatus && <span style={s.badge(dbStatus.db?.ok?C.tealLt:C.dangerLt, dbStatus.db?.ok?'#085041':'#A32D2D')}>{dbStatus.db?.ok ? '● SQL conectado' : '● Sin conexión SQL'}</span>}
        </div>
      </div>

      {/* Navegación — nivel 1: secciones */}
      <div className="no-print" style={{background:'#fff',borderBottom:`1px solid ${C.border}`,padding:'0 24px',display:'flex',gap:4}}>
        {NAV.map(sec => {
          const activa = activeSection === sec.key;
          return (
            <button key={sec.key} onClick={() => { setActiveSection(sec.key); setActiveTab(sec.tab ? sec.tab : sec.tabs[0][0]); }}
              style={{padding:'12px 20px',border:'none',cursor:'pointer',fontSize:13,fontWeight:600,background:'transparent',color:activa?C.teal:C.textMuted,borderBottom:activa?`2px solid ${C.teal}`:'2px solid transparent',transition:'all .15s'}}>
              {sec.label}
            </button>
          );
        })}
      </div>

      {/* Navegación — nivel 2: submenús de la sección activa */}
      {(() => {
        const sec = NAV.find(n => n.key === activeSection);
        if (!sec || !sec.tabs) return null;
        return (
          <div className="no-print" style={{background:C.grayLt,borderBottom:`1px solid ${C.border}`,padding:'0 24px',display:'flex',gap:4}}>
            {sec.tabs.map(([tab,label]) => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                style={{padding:'8px 16px',border:'none',cursor:'pointer',fontSize:12,fontWeight:activeTab===tab?700:500,background:activeTab===tab?'#fff':'transparent',color:activeTab===tab?C.teal:C.gray,borderBottom:activeTab===tab?`2px solid ${C.teal}`:'2px solid transparent',borderRadius:'6px 6px 0 0',transition:'all .15s'}}>
                {label}
              </button>
            ))}
          </div>
        );
      })()}

      <div style={{...s.main, maxWidth: TABS_ANCHAS.has(activeTab) ? MAIN_MAXW_ANCHO : s.main.maxWidth}}>
        {error && <div style={s.alert('error')}>{error}</div>}

        {activeTab === 'home' && <Landing onNavegar={(tab, section) => { setActiveSection(section); setActiveTab(tab); }} />}

        {/* ══ FORECAST TAB ══ */}
        {activeTab === 'forecast' && (
          <div>
            <div style={s.card}>
              <div style={s.row}>
                <span style={{fontSize:12,fontWeight:600,color:C.textMuted}}>SKU:</span>
                <SkuSearch skus={skus} value={selSku} onChange={(v) => { setSelSku(v); setResult(null); setError(''); }}/>
                <span style={{fontSize:12,fontWeight:600,color:C.textMuted}}>Semanas:</span>
                <select style={{...s.input,fontSize:13,padding:'6px 10px',cursor:'pointer'}} value={periods} onChange={e => setPeriods(e.target.value)}>
                  {[4,8,12,16,26,39,52].map(p => <option key={p} value={p}>{p} sem. (~{Math.round(p/4.3)} meses)</option>)}
                </select>
                <span style={{fontSize:12,fontWeight:600,color:C.textMuted}}>Canal:</span>
                <select style={{...s.input,fontSize:13,padding:'6px 10px',cursor:'pointer',minWidth:180}} value={canal}
                  onChange={e => { canalRef.current=e.target.value; setCanal(e.target.value); setResult(null); setError(''); }}>
                  <option value="">Todos los canales</option>
                  {canales.filter(c => c !== 'OFICINA').map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                {loading && <span style={{fontSize:12,color:C.textMuted}}>Calculando forecast…</span>}
              </div>
              {selectedSku && <div style={{fontSize:11,color:C.textMuted,marginTop:-6}}>
                <span style={{marginRight:16}}>Marca: <strong>{selectedSku.marca||'—'}</strong></span>
                <span style={{marginRight:16}}>Categoría: <strong>{selectedSku.categoria||'—'}</strong></span>
                <span style={{marginRight:16}}>Semanas con venta: <strong>{selectedSku.semanas_con_venta}</strong></span>
                <span style={{marginRight:16}}>Canales: <strong>{selectedSku.n_canales}</strong></span>
                <span>Zonas: <strong>{selectedSku.n_zonas}</strong></span>
              </div>}
            </div>

            {result && (
              <div style={s.grid4}>
                <div style={s.metric}><div style={s.mLabel}>MAPE</div><div style={{...s.mValue,color:mapeType==='ok'?C.teal:mapeType==='warn'?C.amber:C.danger}}>{mapeOk?`${metrics.mape}%`:'N/D'}</div><div style={s.mSub}>Error promedio</div></div>
                <div style={s.metric}><div style={s.mLabel}>MAE (unidades)</div><div style={s.mValue}>{mapeOk?Math.round(metrics.mae).toLocaleString('es-CL'):'N/D'}</div><div style={s.mSub}>Error absoluto medio</div></div>
                <div style={s.metric}><div style={s.mLabel}>Semanas entrenamiento</div><div style={s.mValue}>{metrics.n_train??'—'}</div><div style={s.mSub}>Historial usado</div></div>
                <div style={s.metric}><div style={s.mLabel}>Próxima semana</div><div style={s.mValue}>{Math.round(result.forecast?.find(f=>f.ds>=todayStr)?.yhat||0).toLocaleString('es-CL')}</div><div style={s.mSub}>unidades forecast</div></div>
              </div>
            )}

            {result && chartData.length > 0 && (
              <div style={s.card}>
                <div style={s.cardTitle}>
                  Demanda histórica y forecast semanal — {selSku} · {selectedSku?.descripcion}{canal?` · ${canal}`:'  · Todos los canales'}
                  {result.from_cache && <span style={{...s.badge(C.grayLt,C.textMuted),marginLeft:8}}>desde caché</span>}
                </div>
                {mapeOk && <div style={s.alert(mapeType)}>
                  {mapeType==='ok' ? `Precisión: MAPE ${metrics.mape}% — Excelente` : mapeType==='warn' ? `Precisión: MAPE ${metrics.mape}% — Aceptable. Mejorará con más historial.` : `Precisión: MAPE ${metrics.mape}% — Revisar parámetros.`}
                </div>}
                <div style={{display:'flex',gap:18,marginBottom:10,fontSize:12,color:C.textMuted}}>
                  {[['Venta real (sem.)',C.blue],['Forecast',C.teal],['Intervalo 90%',C.teal],['Tendencia',C.purple]].map(([label,color]) => (
                    <span key={label} style={{display:'flex',alignItems:'center',gap:5}}><span style={{...s.pill(color),opacity:label.includes('Intervalo')?.3:1}}/>{label}</span>
                  ))}
                </div>
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={chartData} margin={{top:4,right:16,left:0,bottom:4}}>
                    <CartesianGrid strokeDasharray="3 3" stroke={C.border}/>
                    <XAxis dataKey="fecha" tick={{fontSize:10,fill:C.textMuted}} tickFormatter={v=>v?.slice(0,10)} interval={Math.floor(chartData.length/12)}/>
                    <YAxis tick={{fontSize:11,fill:C.textMuted}} tickFormatter={v=>v>=1000?`${Math.round(v/1000)}k`:v}/>
                    <Tooltip content={<CustomTooltip/>}/>
                    <ReferenceLine x={todayStr} stroke={C.amber} strokeDasharray="4 4" label={{value:'Hoy',fill:C.amber,fontSize:10}}/>
                    <Area dataKey="upperBound" fill={C.teal} stroke="none" fillOpacity={.12} name="Límite superior"/>
                    <Area dataKey="lowerBound" fill="#fff" stroke="none" fillOpacity={1} name="Límite inferior"/>
                    <Bar dataKey="real" fill={C.blueLt} stroke={C.blue} strokeWidth={1} name="Venta real (sem.)" barSize={10}/>
                    <Line dataKey="forecast" stroke={C.teal} strokeWidth={2.5} dot={false} name="Forecast"/>
                    <Line dataKey="trend" stroke={C.purple} strokeWidth={1} dot={false} strokeDasharray="4 3" name="Tendencia"/>
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}

              <div style={s.card}>
                <div style={s.cardTitle}>Forecast semanal detallado</div>
                <div style={{overflowY:'auto',maxHeight:280}}>
                  <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
                    <thead><tr style={{background:C.grayLt}}>
                      {['Semana','Forecast','Mín (90%)','Máx (90%)'].map(h => <th key={h} style={{padding:'6px 10px',textAlign:'left',color:C.textMuted,borderBottom:`0.5px solid ${C.border}`,fontWeight:600,fontSize:11}}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {(result?.forecast||[]).filter(f=>f.ds>=todayStr).map((f,i) => (
                        <tr key={i} style={{background:i%2===0?'#fff':C.grayLt}}>
                          <td style={{padding:'5px 10px',color:C.textMuted}}>{f.ds?.slice(0,10)}</td>
                          <td style={{padding:'5px 10px',fontWeight:700,color:C.teal}}>{Math.round(f.yhat).toLocaleString('es-CL')}</td>
                          <td style={{padding:'5px 10px',color:C.textMuted}}>{Math.round(f.yhat_lower).toLocaleString('es-CL')}</td>
                          <td style={{padding:'5px 10px',color:C.textMuted}}>{Math.round(f.yhat_upper).toLocaleString('es-CL')}</td>
                        </tr>
                      ))}
                      {!result && <tr><td colSpan={4} style={{padding:'20px 10px',color:C.textMuted,textAlign:'center'}}>Selecciona un SKU para ver su forecast</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>

            {skus.length > 0 && (
              <div style={s.card}>
                <div style={s.cardTitle}>SKUs disponibles — Segmento Comercial ({skus.length.toLocaleString('es-CL')} productos)</div>
                <div style={{overflowX:'auto'}}>
                  <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
                    <thead><tr style={{background:C.grayLt}}>
                      {['Código','Descripción','Marca','Categoría','Vol. total','Semanas','Canales','Zonas'].map(h => <th key={h} style={{padding:'6px 10px',textAlign:'left',color:C.textMuted,borderBottom:`0.5px solid ${C.border}`,fontWeight:600,fontSize:11}}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {skus.slice(0,30).map((sk,i) => (
                        <tr key={i} style={{background:sk.sku===selSku?C.tealLt:i%2===0?'#fff':C.grayLt,cursor:'pointer'}} onClick={() => setSelSku(sk.sku)}>
                          <td style={{padding:'5px 10px',fontWeight:700,color:C.teal}}>{sk.sku}</td>
                          <td style={{padding:'5px 10px'}}>{sk.descripcion}</td>
                          <td style={{padding:'5px 10px',color:C.textMuted}}>{sk.marca}</td>
                          <td style={{padding:'5px 10px',color:C.textMuted}}>{sk.categoria}</td>
                          <td style={{padding:'5px 10px'}}>{Math.round(sk.volumen_total||0).toLocaleString('es-CL')}</td>
                          <td style={{padding:'5px 10px'}}>{sk.semanas_con_venta}</td>
                          <td style={{padding:'5px 10px'}}>{sk.n_canales}</td>
                          <td style={{padding:'5px 10px'}}>{sk.n_zonas}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {skus.length > 30 && <div style={{fontSize:11,color:C.textMuted,padding:'8px 10px'}}>Mostrando 30 de {skus.length.toLocaleString('es-CL')} SKUs.</div>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ PLAN DE PRODUCCIÓN TAB ══ */}
        {activeTab === 'plan' && (
          <div>
            {/* Panel de stock */}
            <div style={s.card}>
              <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:stockInfo?.disponible?10:0}}>
                <div style={{fontSize:13,fontWeight:700,color:C.text}}>Stock actual</div>
                <button style={s.btnPrimary} onClick={refreshStock} disabled={stockRefreshing}>
                  {stockRefreshing ? '⟳ Actualizando...' : '⟳ Actualizar stock'}
                </button>
              </div>
              {stockInfo?.disponible ? (
                <div style={{display:'flex',gap:24,flexWrap:'wrap',fontSize:12}}>
                  <span style={{color:C.textMuted}}>SKUs: <strong style={{color:C.text}}>{stockInfo.n_skus?.toLocaleString('es-CL')}</strong></span>
                  <span style={{color:C.textMuted}}>Bodegas: <strong style={{color:C.text}}>{stockInfo.n_bodegas}</strong></span>
                  <span style={{color:C.textMuted}}>Total cajas: <strong style={{color:C.text}}>{Math.round((stockInfo.total_cajas||stockInfo.total_unidades||0)).toLocaleString('es-CL')}</strong></span>
                  <span style={{color:C.textMuted,marginLeft:'auto',fontSize:11}}>Descarga info: {stockInfo.fecha_descarga_info||'—'}</span>
                </div>
              ) : (
                <div style={{fontSize:12,color:C.amber}}>⚠ Sin stock cargado — haz clic en "Actualizar stock" antes de generar el plan</div>
              )}
            </div>

            {/* Controles del plan */}
            <div style={s.card}>
              <div style={s.row}>
                <span style={{fontSize:12,fontWeight:600,color:C.textMuted}}>Horizonte:</span>
                <select style={{...s.input,fontSize:13,padding:'6px 10px',cursor:'pointer'}} value={planHorizonte} onChange={e => setPlanHorizonte(e.target.value)}>
                  {[4,8,13,17,26].map(p => <option key={p} value={p}>{p} sem. (~{Math.round(p/4.3)} meses)</option>)}
                </select>
                {/* Selector de canal OCULTO (no se usa actualmente). No borrar: recuperable si se decide volver a filtrar el plan por canal.
                <span style={{fontSize:12,fontWeight:600,color:C.textMuted}}>Canal:</span>
                <select style={{...s.input,fontSize:13,padding:'6px 10px',cursor:'pointer',minWidth:180}} value={canal}
                  onChange={e => { canalRef.current=e.target.value; setCanal(e.target.value); }}>
                  <option value="">Todos los canales</option>
                  {canales.filter(c => c !== 'OFICINA').map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                */}
                {/* Filtro VISUAL por línea (client-side): filtra solo la tabla de órdenes, no los KPIs ni el resumen. Opciones = líneas presentes en el plan. */}
                {plan?.ordenes?.length > 0 && (() => {
                  const conteoLinea = {};
                  (plan.ordenes || []).forEach(o => { const l = o.linea || '(sin línea)'; conteoLinea[l] = (conteoLinea[l] || 0) + 1; });
                  const lineasPlan = Object.keys(conteoLinea).sort((a, b) => a.localeCompare(b));
                  return (
                    <>
                      <span style={{fontSize:12,fontWeight:600,color:C.textMuted}}>Línea:</span>
                      <select style={{...s.input,fontSize:13,padding:'6px 10px',cursor:'pointer',minWidth:180}}
                        value={filtroLinea} onChange={e => setFiltroLinea(e.target.value)}>
                        <option value="">Todas las líneas ({plan.ordenes.length})</option>
                        {lineasPlan.map(l => <option key={l} value={l}>{l} ({conteoLinea[l]})</option>)}
                      </select>
                    </>
                  );
                })()}
                <button style={{...s.btnPrimary, opacity:0.5, cursor:'not-allowed'}} onClick={runPlan} disabled={true} title="Deshabilitado: el plan lo genera el proceso diario (cron). Regenerar on-demand con warm start: proximamente.">
                  {'▶ Generar plan (auto 6 AM)'}
                </button>
                <label style={{display:'flex',alignItems:'center',gap:6,
                  cursor:planLoading?'not-allowed':'pointer',
                  opacity:planLoading?0.55:1,
                  fontSize:12,color:planOptimizar?'#1D9E75':'#6B6A66',fontWeight:planOptimizar?'bold':'normal',
                  background:planOptimizar?'#E1F5EE':'#F1EFE8',borderRadius:7,padding:'6px 12px',
                  border:`1px solid ${planOptimizar?'#1D9E75':'#D3D1C7'}`,userSelect:'none'}}
                  title={planLoading?'Espera a que termine de generar para cambiar el modo':''}>
                  <input type='checkbox' checked={planOptimizar}
                    disabled={planLoading}
                    onChange={e=>setPlanOptimizar(e.target.checked)}
                    style={{accentColor:'#1D9E75',width:14,height:14,
                            cursor:planLoading?'not-allowed':'pointer'}}/>
                  ⚙ OR-Tools
                </label>
                {/* Descarga del plan completo (sugeridas + aprobadas) a CSV formato Chile */}
                {plan?.ordenes?.length > 0 && (
                  <button style={s.btn} onClick={descargarPlanCSV}
                    title="Descargar todo el plan (sugerido y aprobado) en CSV para Excel">
                    ⬇ Descargar plan (CSV)
                  </button>
                )}
                {/* Timestamp del último plan generado (V6.36) + indicador stale (V6.38) */}
                {lastPlanTimestamp && (
                  <span style={{
                    marginLeft:'auto',
                    fontSize:11,
                    color: planStale ? C.amber : (() => {
                      const diffH = (Date.now() - new Date(lastPlanTimestamp).getTime()) / 3600000;
                      if (diffH >= 168) return C.danger;   // > 7 dias: rojo
                      if (diffH >= 24)  return C.amber;    // > 24h: amarillo
                      return C.textMuted;                  // normal
                    })(),
                    fontStyle: planStale ? 'normal' : 'italic',
                    fontWeight: planStale ? 600 : 'normal'
                  }}>
                    {planStale
                      ? '⚠ Plan desactualizado — Regenerar'
                      : `Plan generado ${formatTimestampRelativo(lastPlanTimestamp)}`}
                  </span>
                )}
              </div>
            </div>

            {/* Alerta si el plan usó stock=0 */}
            {plan?.stock_info && !plan.stock_info.usa_stock_real && (
              <div style={s.alert('warn')}>{plan.stock_info.advertencia}</div>
            )}

            {/* KPIs del plan */}
            {plan && (
              <div style={s.grid4}>
                <div style={s.metric}><div style={s.mLabel}>SKUs planificados</div><div style={s.mValue}>{plan.n_skus}</div></div>
                <div style={s.metric}><div style={s.mLabel}>Órdenes sugeridas</div><div style={s.mValue}>{plan.n_ordenes}</div></div>
                <div style={s.metric}><div style={s.mLabel}>Órdenes aprobadas</div><div style={{...s.mValue,color:C.teal}}>{ordenesAprobadas.length}</div></div>
                <div style={s.metric}><div style={s.mLabel}>Con alertas</div><div style={{...s.mValue,color:plan.n_alertas>0?C.danger:C.teal}}>{plan.n_alertas}</div></div>
                <div style={s.metric}><div style={s.mLabel}>Horizonte</div><div style={s.mValue}>{planHorizonte} sem.</div></div>
              </div>
            )}

            {/* Tabla de órdenes */}
            {plan && (
              <div style={s.card}>
                <div style={s.cardTitle}>Órdenes de producción / abastecimiento sugeridas</div>
                <div style={{overflowX:'auto'}}>
                  <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
                    <thead>
                      <tr style={{background:C.grayLt}}>
                        {['N° Orden','SKU','Descripción','Tipo','F. Entrada','F. Lanzamiento','Cajas (cj)','Línea','Alerta',''].map((h,hi) => (
                          <th key={h} style={{padding:'6px 8px',textAlign:'left',color:C.textMuted,
                    borderBottom:`0.5px solid ${C.border}`,fontWeight:600,fontSize:11,
                    width:colWidths[hi],minWidth:40,position:'relative',
                    userSelect:'none',whiteSpace:'nowrap',overflow:'hidden'}}>
              {h}
              <span onMouseDown={onColDrag(hi)}
                style={{position:'absolute',right:-3,top:0,bottom:0,width:8,
                        cursor:'col-resize',zIndex:10,
                        background:'transparent',
                        borderRight:`2.5px solid ${C.teal}`}}
                onMouseEnter={e=>e.target.style.borderRightColor=C.teal}/>
            </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(plan.ordenes||[])
                        .filter(o => !filtroLinea || (o.linea || '(sin línea)') === filtroLinea)
                        .slice()
                        .sort((a, b) => {
                          // F3: ordenar por fecha_lanzamiento. Empate: por SKU para estabilidad.
                          const fa = (a.fecha_lanzamiento || a.semana_emision || '').slice(0,10);
                          const fb = (b.fecha_lanzamiento || b.semana_emision || '').slice(0,10);
                          if (fa !== fb) return fa.localeCompare(fb);
                          return (a.sku || '').localeCompare(b.sku || '');
                        })
                        .map((o,i) => {
                        const tc = tipoColor(o.tipo);
                        const key = ordenKey(o);
                        const aprobada = aprobadaMap[key];
                        const cantMostrar = aprobada ? aprobada.cantidad_real_cj : o.cantidad_cajas;
                        const modificada = aprobada && aprobada.cantidad_real_cj !== o.cantidad_cajas;
                        return (
                          <tr key={o.numero_of} style={{background:aprobada?'#F0FAF5':o.tiene_alerta?'#FFF5F5':i%2===0?'#fff':C.grayLt}}>
                            <td style={{padding:'5px 10px',whiteSpace:'nowrap'}}>
                              {aprobada ? (
                                <a href={`${BACKEND_URL}/ordenes/${aprobada.numero_of}/pdf`}
                                   target="_blank" rel="noreferrer"
                                   title="Ver PDF de orden de fabricación"
                                   style={{fontSize:10,fontWeight:700,color:C.tealMid,textDecoration:'none',
                                           padding:'2px 6px',background:C.tealLt,borderRadius:4,
                                           border:`0.5px solid ${C.teal}`,whiteSpace:'nowrap'}}>
                                  📄 {aprobada.numero_of || o.numero_of}
                                </a>
                              ) : (
                                <span style={{fontSize:10,color:C.textMuted,fontStyle:'italic'}}
                                  title="Número tentativo — aprueba la orden para asignar número definitivo">
                                  {o.numero_of}
                                </span>
                              )}
                            </td>
                            <td style={{padding:'5px 10px'}}>
                              <button onClick={() => irAStock(o.sku)}
                                title={`Ver proyección de stock para ${o.sku}`}
                                style={{fontSize:12,fontWeight:700,color:C.teal,background:'none',
                                        border:'none',cursor:'pointer',padding:0,
                                        textDecoration:'underline',textDecorationStyle:'dotted'}}>
                                {o.sku}
                              </button>
                            </td>
                            <td style={{padding:'5px 10px',wordBreak:'break-word',whiteSpace:'normal',lineHeight:1.3}}>{o.descripcion}</td>
                            <td style={{padding:'5px 10px'}}><span style={{fontSize:10,fontWeight:700,padding:'2px 6px',borderRadius:4,background:tc.bg,color:tc.color}}>{o.tipo==='PRODUCCION'?'PROD':o.tipo==='IMPORTACION'?'IMP':'MAQ'}</span></td>
                            <td style={{padding:'5px 10px',color:C.textMuted}}>
                              {(()=>{
                                if(aprobada?.fecha_entrada_real) return <>{aprobada.fecha_entrada_real}{aprobada.fecha_entrada_real!==o.fecha_entrada_real&&<span style={{fontSize:9,color:C.amber,marginLeft:3}} title={'MRP: '+(o.fecha_entrada_real||o.semana_necesidad)}>📅</span>}</>;
                                // Backend ya entrega fecha_entrada_real (día exacto) en v1.2
                                if(o.fecha_entrada_real) return o.fecha_entrada_real;
                                // Fallback: lead-time desde semana_emision (compat con respuestas viejas)
                                const ltD=Math.round((o.lead_time_sem??1)*7);
                                const d=new Date((o.semana_emision||o.semana_necesidad)+'T12:00:00');
                                d.setDate(d.getDate()+ltD);
                                return d.toISOString().slice(0,10);
                              })()}
                            </td>
                            <td style={{padding:'5px 10px',fontWeight:o.tiene_alerta?700:400,color:o.tiene_alerta?C.danger:C.text}}>
                              {o.tiene_alerta?'🔴 ':''}
                              {/* v1.2: backend entrega fecha_lanzamiento al día exacto.
                                  semana_emision es solo el agrupador semanal (domingo). */}
                              {o.fecha_lanzamiento || o.semana_emision}
                            </td>
                            <td style={{padding:'5px 10px',fontWeight:700,color:aprobada?C.tealMid:C.teal}}
                              title={modificada ? `MRP sugería ${o.cantidad_cajas.toLocaleString('es-CL')} cj` : ''}>
                              {cantMostrar.toLocaleString('es-CL')}
                              {modificada && <span style={{fontSize:9,color:C.amber,marginLeft:4}}>⚡</span>}
                            </td>
                            <td style={{padding:'5px 10px',color:C.textMuted}}>{o.linea||'—'}</td>
                            <td style={{padding:'5px 10px',fontSize:11,color:C.danger,wordBreak:'break-word',whiteSpace:'normal',lineHeight:1.3}}>{o.alerta||''}</td>
                            <td style={{padding:'5px 10px'}}>
                              {aprobada ? (
                                <div style={{display:'flex',alignItems:'center',gap:6}}>
                                  <span style={{fontSize:10,fontWeight:700,padding:'2px 8px',borderRadius:10,background:C.tealLt,color:C.tealMid}}>✓ Aprobada</span>
                                  <button onClick={() => abrirModal(o)}
                                    title="Editar aprobación"
                                  style={{fontSize:11,padding:'2px 5px',borderRadius:6,border:`0.5px solid ${C.border}`,background:'#fff',color:C.textMuted,cursor:'pointer'}}>
                                    ✏️
                                  </button>
                                </div>
                              ) : (
                                <button onClick={() => abrirModal(o)}
                                  title="Aprobar orden"
                                  style={{fontSize:10,padding:'3px 8px',borderRadius:6,border:`0.5px solid ${C.teal}`,background:C.tealLt,color:C.teal,cursor:'pointer',fontWeight:600,whiteSpace:'nowrap'}}>
                                  ✓
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Resumen semanal */}
            {plan?.resumen_semanal?.length > 0 && (
              <div style={s.card}>
                <div style={s.cardTitle}>Resumen semanal de emisión</div>
                <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
                  <thead><tr style={{background:C.grayLt}}>
                    {['Semana emisión','N° órdenes','Con alertas'].map(h => <th key={h} style={{padding:'6px 10px',textAlign:'left',color:C.textMuted,borderBottom:`0.5px solid ${C.border}`,fontWeight:600,fontSize:11}}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {plan.resumen_semanal.map((r,i) => (
                      <tr key={i} style={{background:r.n_alertas>0?'#FFF5F5':i%2===0?'#fff':C.grayLt}}>
                        <td style={{padding:'5px 10px',fontWeight:700}}>{r.semana_emision}</td>
                        <td style={{padding:'5px 10px'}}>{r.n_ordenes}</td>
                        <td style={{padding:'5px 10px',color:r.n_alertas>0?C.danger:C.teal,fontWeight:r.n_alertas>0?700:400}}>{r.n_alertas>0?`🔴 ${r.n_alertas}`:'✓ 0'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {!plan && !planLoading && (
              <div style={{...s.card,textAlign:'center',color:C.textMuted,padding:40}}>
                Selecciona el horizonte y haz clic en "Generar plan" para ver las órdenes sugeridas
              </div>
            )}
          </div>
        )}
        {/* ══ MODAL APROBACIÓN ══ */}
        {modalOrden && (
          <div style={{position:'fixed',top:0,left:0,right:0,bottom:0,background:'rgba(0,0,0,.45)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center'}}>
            <div style={{background:'#fff',borderRadius:12,padding:'24px 28px',width:640,maxWidth:'95vw',maxHeight:'92vh',overflowY:'auto',boxShadow:'0 8px 32px rgba(0,0,0,.18)'}}>
              <div style={{fontWeight:700,fontSize:15,color:C.text,marginBottom:4}}>Aprobar orden de producción</div>
              <div style={{fontSize:12,color:C.textMuted,marginBottom:12}}>
                {modalOrden.sku} — {modalOrden.descripcion}
              </div>
              {/* (04-08) Stock a la vista al aprobar: la cantidad y la fecha se
                  deciden mirando la curva, sin cambiar de pantalla. La linea
                  vertical sigue el campo "Fecha entrada stock real", que es
                  cuando la produccion entra al stock (no la de lanzamiento). */}
              <MiniStock sku={modalOrden.sku}
                         fechaFoco={aprobForm.fecha_entrada_real || modalOrden.fecha_entrada_real || modalOrden.semana_necesidad}
                         labelFoco="entrada"
                         simular={{
                           fecha:aprobForm.fecha_entrada_real,
                           cantidadCj:Number(aprobForm.cantidad_real_cj)||0,
                           // La OFT propuesta ya viene incluida en la curva del
                           // backend con su cantidad sugerida: aprobar la
                           // REEMPLAZA, no la suma.
                           fechaOriginal:String(modalOrden.fecha_entrada_real||modalOrden.semana_necesidad||"").slice(0,10),
                           reemplazaCj:Number(modalOrden.cantidad_cajas)||0,
                         }}/>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:12,padding:'10px 14px',background:C.grayLt,borderRadius:8,fontSize:12}}>
                <span style={{color:C.textMuted}}>Tipo: <strong style={{color:C.text}}>{modalOrden.tipo}</strong></span>
                <span style={{color:C.textMuted}}>Línea: <strong style={{color:C.text}}>{modalOrden.linea||'—'}</strong></span>
                <span style={{color:C.textMuted}}>Fecha lanzamiento: <strong style={{color:C.text}}>{modalOrden.fecha_lanzamiento || modalOrden.semana_emision}</strong></span>
                <span style={{color:C.textMuted}}>Fecha entrada stock: <strong style={{color:C.text}}>{modalOrden.fecha_entrada_real || modalOrden.semana_necesidad}</strong></span>
                <span style={{color:C.textMuted}}>Sugerido MRP: <strong style={{color:C.teal}}>{modalOrden.cantidad_cajas?.toLocaleString('es-CL')} cj</strong></span>
                <span style={{color:C.textMuted}}>({modalOrden.cantidad_unidades?.toLocaleString('es-CL')} u.)</span>
              </div>
              <div style={{marginBottom:10}}>
                <label style={{fontSize:12,fontWeight:600,color:C.text,display:'block',marginBottom:4}}>
                  Cantidad real a producir (cajas) *
                </label>
                <input type="number" min="1"
                  value={aprobForm.cantidad_real_cj}
                  onChange={e => setAprobForm({...aprobForm, cantidad_real_cj: e.target.value})}
                  style={{width:'100%',fontSize:14,padding:'7px 10px',borderRadius:7,border:`1.5px solid ${C.teal}`,fontWeight:700,color:C.teal,outline:'none'}}
                />
                {aprobForm.cantidad_real_cj != modalOrden.cantidad_cajas && (
                  <div style={{fontSize:11,color:C.amber,marginTop:3}}>
                    ⚡ Modificado — MRP sugería {modalOrden.cantidad_cajas?.toLocaleString('es-CL')} cj
                  </div>
                )}
              </div>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:10}}>
                <div>
                  <label style={{fontSize:12,fontWeight:600,color:C.text,display:'block',marginBottom:4}}>
                    Fecha lanzamiento real *
                  </label>
                  <input type="date"
                    value={aprobForm.fecha_lanzamiento_real}
                    onChange={e => {
                      // Al mover el lanzamiento, recalcular la entrada = lanz + lead_time.
                      // lead_time_sem (semanas) -> días; fallback 1 día. Aritmética LOCAL
                      // (sin toISOString, que corre días por zona horaria).
                      const lanz = e.target.value;
                      const leadDias = Math.max(1, Math.round((modalOrden.lead_time_sem ?? (1/7)) * 7));
                      let entrada = aprobForm.fecha_entrada_real;
                      if (lanz) {
                        const [y,m,d] = lanz.split("-").map(Number);
                        const dt = new Date(y, m-1, d);
                        dt.setDate(dt.getDate() + leadDias);
                        const p = n => String(n).padStart(2,"0");
                        entrada = `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`;
                      }
                      setAprobForm({...aprobForm, fecha_lanzamiento_real: lanz, fecha_entrada_real: entrada});
                    }}
                    style={{width:'100%',fontSize:13,padding:'6px 10px',borderRadius:7,border:`0.5px solid ${C.border}`,outline:'none'}}
                  />
                  {aprobForm.fecha_lanzamiento_real !== (modalOrden.fecha_lanzamiento || modalOrden.semana_emision) && (
                    <div style={{fontSize:10,color:C.amber,marginTop:2}}>Sugerido: {modalOrden.fecha_lanzamiento || modalOrden.semana_emision}</div>
                  )}
                </div>
                <div>
                  <label style={{fontSize:12,fontWeight:600,color:C.text,display:'block',marginBottom:4}}>
                    Fecha entrada stock real *
                  </label>
                  <input type="date"
                    value={aprobForm.fecha_entrada_real}
                    onChange={e => setAprobForm({...aprobForm, fecha_entrada_real: e.target.value})}
                    style={{width:'100%',fontSize:13,padding:'6px 10px',borderRadius:7,border:`1.5px solid ${C.teal}`,fontWeight:700,outline:'none'}}
                  />
                  {aprobForm.fecha_entrada_real !== (modalOrden.fecha_entrada_real || modalOrden.semana_necesidad) && (
                    <div style={{fontSize:10,color:C.amber,marginTop:2}}>Sugerido: {modalOrden.fecha_entrada_real || modalOrden.semana_necesidad}</div>
                  )}
                </div>
              </div>
              <div style={{marginBottom:10}}>
                <label style={{fontSize:12,fontWeight:600,color:C.text,display:'block',marginBottom:4}}>Responsable *</label>
                <input type="text" placeholder="Nombre del jefe de producción"
                  value={aprobForm.responsable}
                  onChange={e => setAprobForm({...aprobForm, responsable: e.target.value})}
                  style={{width:'100%',fontSize:13,padding:'6px 10px',borderRadius:7,border:`0.5px solid ${C.border}`,outline:'none'}}
                />
              </div>
              <div style={{marginBottom:16}}>
                <label style={{fontSize:12,fontWeight:600,color:C.text,display:'block',marginBottom:4}}>Comentario</label>
                <textarea placeholder="Observaciones opcionales..."
                  value={aprobForm.comentario}
                  onChange={e => setAprobForm({...aprobForm, comentario: e.target.value})}
                  style={{width:'100%',fontSize:12,padding:'6px 10px',borderRadius:7,border:`0.5px solid ${C.border}`,resize:'vertical',minHeight:60,outline:'none'}}
                />
              </div>
              <div style={{display:'flex',gap:10,justifyContent:'flex-end'}}>
                <button onClick={cerrarModal}
                  style={{fontSize:13,padding:'8px 18px',borderRadius:7,border:`0.5px solid ${C.border}`,background:'#fff',color:C.text,cursor:'pointer'}}>
                  Cancelar
                </button>
                <button onClick={submitAprobacion} disabled={aprobando}
                  style={{fontSize:13,padding:'8px 18px',borderRadius:7,border:'none',background:C.teal,color:'#fff',cursor:'pointer',fontWeight:700}}>
                  {aprobando ? 'Guardando...' : '✓ Confirmar aprobación'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══ STOCK PROYECCIÓN TAB ══ */}
        {activeTab === 'stock' && <StockProyeccion
          key={`stock-${stockSku}-${stockNav}`}
          initialSku={stockSku}
          planExterno={plan}
          planLoading={planLoading}
          onSolicitarPlan={() => runPlan()}
        />}
        {activeTab === 'stockdiario' && <StockDiario
          key={`stockdiario-${stockSku}-${stockNav}`}
          initialSku={stockSku}
          ordenesAprobadas={ordenesAprobadas}
        />}
        {activeTab === 'quiebres' && <MapaQuiebres onOpenSku={irAStock} />}
        {/* Acciones que estaban en la pestaña Plan de Producción (oculta del menú el 12-11-2026).
            Sin "Actualizar stock": el datalake se actualiza una vez al día y el cron lo descarga; el
            botón daba la falsa impresión de stock al minuto. Se muestra la fecha del stock en uso. */}
        {activeTab === 'detalle' && (
          <div style={{display:'flex',gap:10,alignItems:'center',justifyContent:'flex-end',flexWrap:'wrap',marginBottom:10}}>
            {plan?.plan_id && <span style={{fontSize:11,color:C.textMuted}} title="Plan que muestra esta pantalla">Plan #{plan.plan_id}{planFrescura?.createdAt ? ` · generado ${fmtGenerado(planFrescura.createdAt)}` : ''}</span>}
            {stockInfo?.disponible && <span style={{fontSize:11,color:C.textMuted}}>Stock del datalake: {stockInfo.fecha_descarga_info||'—'}</span>}
            {plan?.ordenes?.length > 0 && (
              <button style={s.btn} onClick={descargarPlanCSV}
                title="Descargar todo el plan (sugerido y aprobado) en CSV para Excel">
                ⬇ Descargar plan (CSV)
              </button>
            )}
          </div>
        )}
        {activeTab === 'detalle' && <DetalleProduccion
          ordenesPlan={plan?.ordenes ?? []}
          ordenesAprobadas={ordenesAprobadas}
          onAprobar={(o) => abrirModal(o)}
          onPlanChanged={() => marcarPlanStale()}
          /* V6.44: reflejo local sin esperar refresh */
          onAprobacionEditada={(aprobUpdated) => {
            setOrdenesAprobadas(prev =>
              prev.map(a => a.numero_of === aprobUpdated.numero_of ? aprobUpdated : a)
            );
          }}
          onAprobacionRetirada={(numero_of) => {
            // Quitar de la lista de aprobadas. La OF vuelve a ser pendiente (OFT)
            // en el plan automaticamente porque el grid filtra por aprobMap.
            setOrdenesAprobadas(prev => prev.filter(a => a.numero_of !== numero_of));
            // En el plan en memoria: la OF vuelve a aparecer como pendiente.
            // Si la OF era una OFT del optimizer (no manual), su entrada en
            // plan.ordenes sigue ahi; solo cambiamos aprobada=false.
            setPlan(prev => {
              if (!prev?.ordenes) return prev;
              return {
                ...prev,
                ordenes: prev.ordenes.map(o =>
                  o.numero_of === numero_of ? { ...o, aprobada: false } : o
                ),
              };
            });
          }}
          onOFMCreada={async () => {
            // OFM creada/reactivada: refetch autoritativo de aprobadas para que
            // la OFM entre a ordenesAprobadas (unica fuente de verdad). Asi persiste
            // al cambiar de pestana y Stock Diario reacciona (aprobFirma cambia).
            try {
              const aps = await axios.get(`${API}/ordenes/aprobadas`);
              setOrdenesAprobadas(aps.data || []);
            } catch (e) { console.warn('No se pudieron refetchear aprobadas (OFM):', e); }
            marcarPlanStale();
          }}
          planLoading={planLoading}
          onIrAStock={irAStock}
          onSolicitarPlan={() => runPlan()}
        />}
        {activeTab === 'programacion' && <ProgramacionDiaria
          ordenesAprobadas={ordenesAprobadas}
        />}
        {activeTab === 'faltantes' && <Faltantes />}
        {activeTab === 'conciliacion' && <ConciliacionOF />}
        {activeTab === 'resumen30' && <FaltantesResumen />}
        {activeTab === 'monitor' && <MonitorDatalake />}
        {activeTab === 'exclusiones' && <ExclusionesFaltantes />}
        {activeTab === 'bitacora' && <BitacoraEventos />}
        {activeTab === 'rendimiento' && <DashboardOperacion />}
        {activeTab === 'informeia' && <InformesOperacion />}
        {activeTab === 'analisislinea' && <AnalisisLinea />}
        {activeTab === 'aprendido' && <LoAprendido />}
        {activeTab === 'campanas' && <Campanas />}
        {activeTab === 'eventos' && <Eventos skus={skus} />}
        {activeTab === 'parametros' && <ParametrosDiagnostico />}
        {activeTab === 'precision' && <PrecisionForecast />}
        {activeTab === 'ayuda' && <Ayuda destino={ayudaDestino} onIrPantalla={irAPantalla}
          pantallasNavegables={new Set(NAV.flatMap(n => n.tab ? [n.tab] : n.tabs.map(([t]) => t)))} />}
        {activeTab === 'novedades' && <Ayuda destino={destinoNovedades} onIrPantalla={irAPantalla}
          pantallasNavegables={new Set(NAV.flatMap(n => n.tab ? [n.tab] : n.tabs.map(([t]) => t)))} />}
        {activeTab === 'academia' && <Academia onAbrirEnAyuda={abrirEnAyuda} />}
        {activeTab === 'mostacin' && <div style={{height:'calc(100vh - 190px)',minHeight:420,border:`1px solid ${C.border}`,borderRadius:12,overflow:'hidden'}}>
          <MostacinChat pantalla="mostacin" ancho onIrPantalla={irAPantalla} onAbrirEnAyuda={abrirEnAyuda} /></div>}
      </div>
      {panelAyuda && <PanelAyuda pantalla={activeTab} onClose={() => setPanelAyuda(false)} onAbrirEnAyuda={abrirEnAyuda} />}
      {activeTab !== 'mostacin' && <MostacinFlotante pantalla={activeTab} onIrPantalla={irAPantalla} onAbrirEnAyuda={abrirEnAyuda} />}
    </div>
  );
}

// Export default: AppInner envuelto en el ErrorBoundary. Asi un error de
// render de AppInner (p.ej. una lista que llego como string) muestra el
// mensaje de fallback en vez de dejar la pantalla en blanco.
export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
