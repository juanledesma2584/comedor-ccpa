import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Plus,
  Trash2,
  Check,
  X,
  CakeSlice,
  Users,
  CalendarDays,
  ClipboardList,
  Loader2,
  Wallet,
  ChevronLeft,
  ChevronRight,
  PartyPopper,
  Sparkles,
  MessageCircle,
  Pencil,
  Contact,
  ChevronUp,
  ChevronDown,
  Download,
} from "lucide-react";

const DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes"];
const DIA_LABEL = { lunes: "Lunes", martes: "Martes", miercoles: "Miércoles", jueves: "Jueves", viernes: "Viernes" };
const TIPOS_TRABAJO = { pinzas: "Pizza napolitana", eventos: "Decoración de evento" };
const TIPO_CARGO_LABEL = { pinzas: "Pizza napolitana", eventos: "Decoración de evento", tortas: "Torta", ocasional: "Comida ocasional" };

const PLANTILLA_DEFAULT = {
  lunes: [
    { nombre: "Romanitas de pollo con arroz", precio: 0 },
    { nombre: "Tiritas de pechuga a la plancha con fideos a la manteca", precio: 0 },
  ],
  martes: [
    { nombre: "Guisito de carne con fideos", precio: 0 },
    { nombre: "Pollo al horno con arroz y queso", precio: 0 },
  ],
  miercoles: [
    { nombre: "Milanesa de pollo con fideos a la crema", precio: 0 },
    { nombre: "Pollo a la crema con arroz", precio: 0 },
  ],
  jueves: [
    { nombre: "Salsa boloñesa con spaghetti", precio: 0 },
    { nombre: "Lomo de cerdo al horno con arroz", precio: 0 },
  ],
  viernes: [
    { nombre: "Nuggets con papas fritas", precio: 0 },
    { nombre: "Hamburguesa con queso y papas fritas", precio: 0 },
    { nombre: "Salteado de pollo con vegetales y arroz", precio: 0 },
  ],
};

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}
function diaKeyFromISO(iso) {
  const d = new Date(iso + "T12:00:00");
  const idx = d.getDay();
  return ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"][idx];
}
function fmtFecha(iso) {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
}
function fmtFechaCorta(iso) {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });
}
function nuevoToken() {
  const a = new Uint8Array(8);
  (window.crypto || { getRandomValues: (x) => x.forEach((_, i) => (x[i] = Math.floor(Math.random() * 256))) }).getRandomValues(a);
  return Array.from(a).map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
}
function uid() {
  return Math.random().toString(36).slice(2, 10);
}
function toISO(d) {
  return d.toISOString().slice(0, 10);
}
function addDays(iso, n) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return toISO(d);
}
function getWeekRange(iso) {
  const d = new Date(iso + "T12:00:00");
  const dow = d.getDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  return { start: toISO(monday), end: toISO(friday) };
}
function shiftWeek(iso, delta) {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + delta * 7);
  return toISO(d);
}
function getMonthRange(iso) {
  const d = new Date(iso + "T12:00:00");
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start: toISO(first), end: toISO(last) };
}
function shiftMonth(iso, delta) {
  const d = new Date(iso + "T12:00:00");
  d.setMonth(d.getMonth() + delta);
  return toISO(d);
}
function fmtMoneda(n) {
  return `Gs. ${(Number(n) || 0).toLocaleString("es-PY", { maximumFractionDigits: 0 })}`;
}
function fmtRango(start, end) {
  const s = new Date(start + "T12:00:00");
  const e = new Date(end + "T12:00:00");
  const opts = { day: "numeric", month: "short" };
  return `${s.toLocaleDateString("es-AR", opts)} – ${e.toLocaleDateString("es-AR", opts)}`;
}
function normalizeOpcion(op) {
  return typeof op === "string" ? { nombre: op, precio: 0 } : { nombre: op.nombre || "", precio: Number(op.precio) || 0 };
}
function normalizePlantilla(p) {
  const next = {};
  DIAS.forEach((dia) => {
    next[dia] = (p[dia] || []).map(normalizeOpcion);
  });
  return next;
}
// Resuelve el menú vigente para la semana (clave = lunes ISO de esa semana):
// si esa semana tiene su propio menú guardado, lo usa; si no, hereda el de la
// semana definida más reciente hacia atrás (así los precios "quedan" hasta que
// se cambien de nuevo, sin necesidad de recargar cada semana a mano).
function menuVacio() {
  const vacio = {};
  DIAS.forEach((dia) => { vacio[dia] = []; });
  return vacio;
}
// Resuelve el menú de una semana: si tiene su propio menú guardado lo usa; si no,
// la deja vacía (sin platos ni precios) en vez de heredar de otra semana. Así una
// semana sin movimiento (vacaciones, receso) no arrastra precios viejos ni genera
// cargos de comedor por accidente — queda lista para cargar cuando corresponda.
function menuParaSemana(menus, weekStartISO) {
  if (menus[weekStartISO]) return normalizePlantilla(menus[weekStartISO]);
  return menuVacio();
}
function semanaPorDefectoEnvio() {
  const hoy = todayISO();
  const dow = new Date(hoy + "T12:00:00").getDay();
  if (dow === 6) return addDays(hoy, 2);
  if (dow === 0) return addDays(hoy, 1);
  return hoy;
}
function construirMensajeMenu(plantilla, rango) {
  let msg = `🍽️ *Menú semanal CCPA*\n${fmtRango(rango.start, rango.end)}\n\n`;
  DIAS.forEach((dia) => {
    msg += `*${DIA_LABEL[dia]}*\n`;
    (plantilla[dia] || []).forEach((op) => {
      msg += `• ${op.nombre}${op.precio ? ` — ${fmtMoneda(op.precio)}` : ""}\n`;
    });
    msg += `\n`;
  });
  msg += `Avisame qué elige tu hijo/a para cada día 🙂`;
  return msg.trim();
}
function nombreMes(iso) {
  const s = new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
// Etiqueta del período a partir del rango real de fechas de las comidas: si caen
// todas en el mismo mes, muestra solo ese mes; si abarca varios, "Marzo a Julio".
function etiquetaPeriodoComidas(fechaInicio, fechaFin) {
  const mesIni = nombreMes(fechaInicio);
  const mesFin = nombreMes(fechaFin);
  return mesIni === mesFin ? mesIni : `${mesIni} a ${mesFin}`;
}
function construirMensajeExtractoAlumno(nombre, etiquetaPeriodo, comidas, pagoTotal, saldoTotal) {
  let msg = `📋 *Extracto — ${nombre}*\nPeríodo (${etiquetaPeriodo}): ${comidas} comida${comidas === 1 ? "" : "s"}\n\n`;
  msg += saldoTotal > 0
    ? `Total: *${fmtMoneda(saldoTotal)}*`
    : saldoTotal < 0
    ? `A favor: ${fmtMoneda(-saldoTotal)}`
    : `Cuenta al día`;
  return msg;
}
function construirMensajeExtractoCliente(nombre, cantidadTrabajos, pagoTotal, saldoTotal) {
  let msg = `📋 *Extracto — ${nombre}*\n${cantidadTrabajos} trabajo${cantidadTrabajos === 1 ? "" : "s"}\n\n`;
  msg += `Pagado: ${fmtMoneda(pagoTotal)}\n`;
  msg += saldoTotal > 0
    ? `Total: *${fmtMoneda(saldoTotal)}*`
    : saldoTotal < 0
    ? `A favor: ${fmtMoneda(-saldoTotal)}`
    : `Cuenta al día`;
  return msg;
}
// Extracto mensual detallado: comidas agrupadas por opción, pagos del mes,
// saldo anterior y total a pagar al cierre del mes.
function construirMensajeMensualAlumno(nombre, mes, grupos, cargoMes, pagosMes, saldoAnterior, saldoCierre) {
  const totalComidas = grupos.reduce((s, g) => s + g.cantidad, 0);
  let msg = `📋 *Extracto de ${mes} — ${nombre}*\n\n`;
  msg += `🍽️ ${totalComidas} comida${totalComidas === 1 ? "" : "s"}\n`;
  grupos.forEach((g) => {
    const nom = g.nombre.length > 32 ? g.nombre.slice(0, 30) + "…" : g.nombre;
    msg += `• ${g.cantidad} × ${nom} — ${fmtMoneda(g.subtotal)}\n`;
  });
  msg += `\nConsumo del mes: ${fmtMoneda(cargoMes)}\n`;
  if (saldoAnterior !== 0) {
    msg += saldoAnterior > 0 ? `Saldo anterior: ${fmtMoneda(saldoAnterior)}\n` : `Saldo a favor anterior: ${fmtMoneda(-saldoAnterior)}\n`;
  }
  if (pagosMes.length > 0) {
    msg += `\nPagos del mes:\n`;
    pagosMes.forEach((p) => {
      msg += `• ${fmtFechaCorta(p.fecha)} — ${fmtMoneda(p.monto)}\n`;
    });
  }
  msg += saldoCierre > 0
    ? `\nTotal a pagar: *${fmtMoneda(saldoCierre)}*`
    : saldoCierre < 0
    ? `\nA favor: ${fmtMoneda(-saldoCierre)}`
    : `\nCuenta al día ✅`;
  return msg;
}
function construirMensajeRecibo(nombre, pago, saldoTotal) {
  let msg = `🧾 *Recibo de pago — ${nombre}*\nFecha: ${fmtFecha(pago.fecha)}\nMonto: *${fmtMoneda(pago.monto)}*\n`;
  if (pago.nota) msg += `Detalle: ${pago.nota}\n`;
  msg += saldoTotal > 0 ? `\nSaldo pendiente: ${fmtMoneda(saldoTotal)}` : saldoTotal < 0 ? `\nSaldo a favor: ${fmtMoneda(-saldoTotal)}` : `\nCuenta al día ✅`;
  return msg;
}
// Ejecuta fn() y, si algo falla (por ejemplo una fecha con un formato inesperado),
// devuelve un mensaje mínimo en vez de dejar el botón sin reaccionar en silencio.
function intentar(fn, fallback) {
  try {
    return fn();
  } catch (e) {
    return fallback;
  }
}
// WhatsApp necesita el número en formato internacional (código de país + número,
// sin el "0" inicial que se usa localmente). Si alguien anotó el número como se
// escribe normalmente acá ("0981 123 456"), esto lo corrige a "595981123456"
// para que el link realmente abra el chat en vez de no hacer nada.
function normalizarTelefono(telefono) {
  if (!telefono) return "";
  let n = telefono.replace(/\D/g, "");
  if (!n) return "";
  if (n.startsWith("595")) return n;
  if (n.startsWith("0")) return "595" + n.slice(1);
  return "595" + n;
}
function waLink(telefono, mensaje) {
  const numero = normalizarTelefono(telefono);
  let texto = mensaje;
  // Límite de seguridad: si el mensaje codificado queda demasiado largo, algunos
  // navegadores/WhatsApp simplemente no abren el link (sin mostrar ningún error).
  // Si pasa, recortamos y avisamos que hay más detalle disponible en la app.
  if (encodeURIComponent(texto).length > 1800) {
    texto = texto.slice(0, 1200) + "\n\n(Extracto recortado por ser muy largo — pedí el detalle completo si lo necesitás.)";
  }
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

function useGoogleFonts() {
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Work+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap";
    document.head.appendChild(link);
    return () => document.head.removeChild(link);
  }, []);
}

async function loadJSON(key, fallback) {
  try {
    const res = await window.storage.get(key, false);
    if (!res) return fallback;
    return JSON.parse(res.value);
  } catch (e) {
    return fallback;
  }
}
async function saveJSON(key, value) {
  try {
    await window.storage.set(key, JSON.stringify(value), false);
    return true;
  } catch (e) {
    return false;
  }
}

const TABS = [
  { id: "hoy", label: "Comidas", icon: CalendarDays },
  { id: "alumnos", label: "Alumnos", icon: Users },
  { id: "menu", label: "Menú", icon: ClipboardList },
  { id: "tortas", label: "Tortas", icon: CakeSlice },
  { id: "eventos", label: "Eventos", icon: PartyPopper },
  { id: "clientes", label: "Clientes", icon: Contact },
  { id: "cuentas", label: "Cuentas", icon: Wallet },
];

export default function ComedorApp() {
  useGoogleFonts();
  const [tab, setTab] = useState("hoy");
  const [vistaComidas, setVistaComidas] = useState("dia");
  const [loading, setLoading] = useState(true);
  const [menus, setMenus] = useState({});
  const [alumnos, setAlumnos] = useState([]);
  const [tortas, setTortas] = useState([]);
  const [trabajos, setTrabajos] = useState([]);
  const [fecha, setFecha] = useState(todayISO());
  const [pedidosCache, setPedidosCache] = useState({}); // fecha -> { elecciones, ocasionales } (solo para render)
  const pedidosRef = useRef({}); // espejo sincrónico: siempre tiene el valor real más reciente, sin demoras de React
  const [saveFlash, setSaveFlash] = useState(false);
  const [cargos, setCargos] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [semanaRef, setSemanaRef] = useState(todayISO());
  const [clientesExtra, setClientesExtra] = useState({}); // datos de la libreta de clientes (teléfono, cumples, notas)
  const [catalogoTortas, setCatalogoTortas] = useState(null); // masas, rellenos, colores, precios y agenda de tortas
  const [catalogoPizza, setCatalogoPizza] = useState(null); // sabores, precios, capacidad y fechas bloqueadas (se publica para el link)
  const [solicitudes, setSolicitudes] = useState([]); // solicitudes de pizza que llegan por el link
  const [pedidosWeb, setPedidosWeb] = useState([]); // pedidos que mandaron las familias desde el link
  const [ultimoPago, setUltimoPago] = useState(null); // { id, monto } para el aviso "Deshacer"
  const ultimoPagoTimer = useRef(null);

  useEffect(() => {
    (async () => {
      const [m, pOld, a, t, tr, c, pg, cx, cp, ct] = await Promise.all([
        loadJSON("menus-semanales", null),
        loadJSON("plantilla-semanal", null),
        loadJSON("alumnos", []),
        loadJSON("tortas", []),
        loadJSON("trabajos", []),
        loadJSON("cargos", []),
        loadJSON("pagos", []),
        loadJSON("clientes-extra", {}),
        loadJSON("catalogo-pizza", null),
        loadJSON("catalogo-tortas", null),
      ]);
      let menusIniciales;
      if (m) {
        menusIniciales = m;
      } else {
        // Migración: si ya existía un único menú (versión anterior de la app), lo dejamos
        // como base histórica desde siempre, para no perder los precios ya cargados.
        menusIniciales = { "2000-01-03": normalizePlantilla(pOld || PLANTILLA_DEFAULT) };
        await saveJSON("menus-semanales", menusIniciales);
      }
      setMenus(menusIniciales);
      // Cada alumno tiene un token privado para su link de pedido. Si falta, se genera y se guarda.
      const alumnosConToken = a.map((x) => (x.token ? x : { ...x, token: nuevoToken() }));
      if (a.some((x) => !x.token)) await saveJSON("alumnos", alumnosConToken);
      setAlumnos(alumnosConToken);
      setTortas(t);
      setTrabajos(tr);
      setCargos(c);
      setPagos(pg);
      setClientesExtra(cx || {});
      setCatalogoPizza(cp);
      setCatalogoTortas(ct);
      setLoading(false);
    })();
  }, []);

  // Devuelve el pedido REAL de una fecha, esperando el fetch a storage si todavía no llegó.
  // Usa pedidosRef (sincrónico) para que dos llamadas simultáneas nunca pisen el fetch una de la otra.
  const obtenerPedidoFecha = async (fechaStr) => {
    if (pedidosRef.current[fechaStr]) return pedidosRef.current[fechaStr];
    const data = await loadJSON(`pedidos:${fechaStr}`, { elecciones: {}, ocasionales: [] });
    if (!pedidosRef.current[fechaStr]) {
      pedidosRef.current = { ...pedidosRef.current, [fechaStr]: data };
      setPedidosCache((prev) => (prev[fechaStr] ? prev : { ...prev, [fechaStr]: data }));
    }
    return pedidosRef.current[fechaStr];
  };

  const cargarFechaSiFalta = useCallback((fechaStr) => {
    obtenerPedidoFecha(fechaStr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    cargarFechaSiFalta(fecha);
  }, [fecha, cargarFechaSiFalta]);

  useEffect(() => {
    if (vistaComidas !== "semana") return;
    const rango = getWeekRange(semanaRef);
    DIAS.forEach((_, i) => cargarFechaSiFalta(addDays(rango.start, i)));
  }, [vistaComidas, semanaRef, cargarFechaSiFalta]);

  useEffect(() => {
    const fechas = [...new Set(cargos.filter((c) => c.tipo === "comedor").map((c) => c.fecha))];
    fechas.forEach((f) => cargarFechaSiFalta(f));
  }, [cargos, cargarFechaSiFalta]);

  const flash = useCallback(() => {
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 900);
  }, []);

  const diaKey = diaKeyFromISO(fecha);
  const esFinde = diaKey === "domingo" || diaKey === "sabado";
  const opcionesHoy = esFinde ? [] : menuParaSemana(menus, getWeekRange(fecha).start)[diaKey] || [];
  const pedidoDia = pedidosCache[fecha] || { elecciones: {}, ocasionales: [] };

  // Actualiza la elección de UN alumno para una fecha. Primero espera el dato real
  // guardado (obtenerPedidoFecha) y recién ahí aplica el cambio, así nunca se pisa
  // lo que ya eligieron otros alumnos en esa misma fecha.
  const actualizarEleccionFecha = async (fechaStr, alumnoId, valor) => {
    const current = await obtenerPedidoFecha(fechaStr);
    const elecciones = { ...current.elecciones };
    if (valor === undefined) delete elecciones[alumnoId];
    else elecciones[alumnoId] = valor;
    const next = { ...current, elecciones };
    pedidosRef.current = { ...pedidosRef.current, [fechaStr]: next };
    setPedidosCache((prev) => ({ ...prev, [fechaStr]: next }));
    saveJSON(`pedidos:${fechaStr}`, next);

    setCargos((prevCargos) => {
      const diaK = diaKeyFromISO(fechaStr);
      const opciones = menuParaSemana(menus, getWeekRange(fechaStr).start)[diaK] || [];
      const filtrados = prevCargos.filter((c) => !(c.tipo === "comedor" && c.alumnoId === alumnoId && c.fecha === fechaStr));
      let nextCargos = filtrados;
      if (typeof valor === "number") {
        const monto = Number(opciones[valor]?.precio) || 0;
        nextCargos = [...filtrados, { id: uid(), tipo: "comedor", alumnoId, fecha: fechaStr, monto }];
      }
      saveJSON("cargos", nextCargos);
      return nextCargos;
    });

    flash();
  };

  const elegirOpcion = (alumnoId, opcionIdx) => actualizarEleccionFecha(fecha, alumnoId, opcionIdx);
  const marcarAusente = (alumnoId) => actualizarEleccionFecha(fecha, alumnoId, "ausente");
  const quitarEleccion = (alumnoId) => actualizarEleccionFecha(fecha, alumnoId, undefined);

  const actualizarOcasionales = async (fechaStr, updater) => {
    const current = await obtenerPedidoFecha(fechaStr);
    const next = { ...current, ocasionales: updater(current.ocasionales) };
    pedidosRef.current = { ...pedidosRef.current, [fechaStr]: next };
    setPedidosCache((prev) => ({ ...prev, [fechaStr]: next }));
    saveJSON(`pedidos:${fechaStr}`, next);
    flash();
  };
  const agregarOcasionalFecha = (fechaOc, nombre, opcionIdx) => {
    if (!nombre.trim()) return;
    const ocasionalId = uid();
    actualizarOcasionales(fechaOc, (ocasionales) => [...ocasionales, { id: ocasionalId, nombre: nombre.trim(), opcionIdx }]);
    const diaK = diaKeyFromISO(fechaOc);
    const monto = Number(menuParaSemana(menus, getWeekRange(fechaOc).start)[diaK]?.[opcionIdx]?.precio) || 0;
    setCargos((prevCargos) => {
      const nextCargos = [
        ...prevCargos,
        { id: uid(), tipo: "ocasional", cliente: nombre.trim(), fecha: fechaOc, monto, detalle: "Comida ocasional", trabajoId: ocasionalId },
      ];
      saveJSON("cargos", nextCargos);
      return nextCargos;
    });
    flash();
  };
  const agregarOcasional = (nombre, opcionIdx) => agregarOcasionalFecha(fecha, nombre, opcionIdx);
  const quitarOcasionalFecha = (fechaOc, id) => {
    actualizarOcasionales(fechaOc, (ocasionales) => ocasionales.filter((o) => o.id !== id));
    setCargos((prevCargos) => {
      const nextCargos = prevCargos.filter((c) => c.trabajoId !== id);
      saveJSON("cargos", nextCargos);
      return nextCargos;
    });
    flash();
  };
  const cambiarOcasionalFecha = (fechaOc, id, opcionIdx) => {
    actualizarOcasionales(fechaOc, (ocasionales) => ocasionales.map((o) => (o.id === id ? { ...o, opcionIdx } : o)));
    const diaK = diaKeyFromISO(fechaOc);
    const monto = Number(menuParaSemana(menus, getWeekRange(fechaOc).start)[diaK]?.[opcionIdx]?.precio) || 0;
    setCargos((prevCargos) => {
      const nextCargos = prevCargos.map((c) => (c.trabajoId === id && c.tipo === "ocasional" ? { ...c, monto } : c));
      saveJSON("cargos", nextCargos);
      return nextCargos;
    });
    flash();
  };
  const quitarOcasional = (id) => {
    actualizarOcasionales(fecha, (ocasionales) => ocasionales.filter((o) => o.id !== id));
    setCargos((prevCargos) => {
      const nextCargos = prevCargos.filter((c) => c.trabajoId !== id);
      saveJSON("cargos", nextCargos);
      return nextCargos;
    });
    flash();
  };

  const agregarAlumno = async (nombre, curso, telefono) => {
    if (!nombre.trim()) return;
    const next = [...alumnos, { id: uid(), nombre: nombre.trim(), curso: curso.trim(), telefono: telefono.trim(), token: nuevoToken() }];
    setAlumnos(next);
    await saveJSON("alumnos", next);
    flash();
  };
  const quitarAlumno = async (id) => {
    const next = alumnos.filter((a) => a.id !== id);
    setAlumnos(next);
    await saveJSON("alumnos", next);
    flash();
  };
  const editarAlumno = async (id, nombre, curso, telefono) => {
    if (!nombre.trim()) return;
    const next = alumnos.map((a) => (a.id === id ? { ...a, nombre: nombre.trim(), curso: curso.trim(), telefono: telefono.trim() } : a));
    setAlumnos(next);
    await saveJSON("alumnos", next);
    flash();
  };

  // Orden de la lista de alumnos (el orden del arreglo es el que se ve en las grillas).
  const guardarOrdenAlumnos = async (next) => {
    setAlumnos(next);
    await saveJSON("alumnos", next);
    flash();
  };
  const moverAlumno = (id, delta) => {
    const i = alumnos.findIndex((a) => a.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= alumnos.length) return;
    const next = alumnos.slice();
    [next[i], next[j]] = [next[j], next[i]];
    guardarOrdenAlumnos(next);
  };
  const ubicarAlumnoDebajo = (id, destinoId) => {
    if (!destinoId || id === destinoId) return;
    const mover = alumnos.find((a) => a.id === id);
    if (!mover) return;
    const sin = alumnos.filter((a) => a.id !== id);
    const k = sin.findIndex((a) => a.id === destinoId);
    if (k < 0) return;
    guardarOrdenAlumnos([...sin.slice(0, k + 1), mover, ...sin.slice(k + 1)]);
  };
  const ordenarAlumnosAZ = () => guardarOrdenAlumnos(alumnos.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" })));

  // Edita el menú de UNA semana puntual. Si esa semana todavía no tiene su propio
  // menú guardado (está heredando de una anterior), primero lo "hace propio" copiando
  // el vigente, y recién ahí aplica el cambio — así nunca se altera otra semana.
  const actualizarMenuSemana = (weekStartISO, mutator) => {
    setMenus((prev) => {
      const base = prev[weekStartISO] ? normalizePlantilla(prev[weekStartISO]) : menuParaSemana(prev, weekStartISO);
      const nextMenus = { ...prev, [weekStartISO]: mutator(base) };
      saveJSON("menus-semanales", nextMenus);
      return nextMenus;
    });
    flash();
  };
  const actualizarPlantilla = (weekStartISO, dia, idx, campo, valor) => {
    actualizarMenuSemana(weekStartISO, (base) => ({
      ...base,
      [dia]: base[dia].map((o, i) => (i === idx ? { ...o, [campo]: campo === "precio" ? Number(valor) || 0 : valor } : o)),
    }));
  };
  const agregarOpcion = (weekStartISO, dia) => {
    actualizarMenuSemana(weekStartISO, (base) => ({ ...base, [dia]: [...base[dia], { nombre: "Nueva opción", precio: 0 }] }));
  };
  const quitarOpcion = (weekStartISO, dia, idx) => {
    actualizarMenuSemana(weekStartISO, (base) => ({ ...base, [dia]: base[dia].filter((_, i) => i !== idx) }));
  };
  // Copia el menú vigente de una semana a las N semanas siguientes, para dejarlas
  // definidas de antemano (por ejemplo, para calcular compras con anticipación).
  const proyectarMenu = (weekStartISO, semanas) => {
    setMenus((prev) => {
      const base = prev[weekStartISO] ? normalizePlantilla(prev[weekStartISO]) : menuParaSemana(prev, weekStartISO);
      const nextMenus = { ...prev };
      for (let i = 1; i <= semanas; i++) {
        nextMenus[shiftWeek(weekStartISO, i)] = base;
      }
      saveJSON("menus-semanales", nextMenus);
      return nextMenus;
    });
    flash();
  };

  // ---- Libreta de clientes ----
  const guardarClienteExtra = async (key, patch) => {
    const next = { ...clientesExtra, [key]: { ...(clientesExtra[key] || {}), ...patch } };
    setClientesExtra(next);
    await saveJSON("clientes-extra", next);
    flash();
  };
  const quitarClienteExtra = async (key) => {
    const { [key]: _x, ...resto } = clientesExtra;
    setClientesExtra(resto);
    await saveJSON("clientes-extra", resto);
    flash();
  };

  // ---- Catálogo de pizzas, agenda pública y solicitudes ----
  const guardarCatalogo = async (nuevo) => {
    setCatalogoPizza(nuevo);
    await saveJSON("catalogo-pizza", nuevo);
    flash();
  };
  // Publica SOLO las fechas ocupadas (sin nombres ni datos de clientes) para que el link muestre la agenda.
  const ultimaDisp = useRef("");
  useEffect(() => {
    if (loading || !catalogoPizza) return;
    const ocupadas = calcularOcupadas(trabajos, catalogoPizza).filter((f) => f >= todayISO());
    const firma = JSON.stringify(ocupadas);
    if (firma === ultimaDisp.current) return;
    ultimaDisp.current = firma;
    saveJSON("disponibilidad-pizza", { ocupadas, actualizado: new Date().toISOString() });
  }, [loading, trabajos, catalogoPizza]);

  const guardarCatalogoTortas = async (nuevo) => {
    setCatalogoTortas(nuevo);
    await saveJSON("catalogo-tortas", nuevo);
    flash();
  };
  const ultimaDispT = useRef("");
  useEffect(() => {
    if (loading || !catalogoTortas) return;
    const ocupadas = calcularOcupadas(tortas.filter((t) => !t.entregado || t.fecha >= todayISO()), catalogoTortas).filter((f) => f >= todayISO());
    const firma = JSON.stringify(ocupadas);
    if (firma === ultimaDispT.current) return;
    ultimaDispT.current = firma;
    saveJSON("disponibilidad-tortas", { ocupadas, actualizado: new Date().toISOString() });
  }, [loading, tortas, catalogoTortas]);

  const cargarSolicitudes = useCallback(async () => {
    try {
      const res = await window.storage.list("solicitud:", false);
      const keys = (res && res.keys) || [];
      const items = await Promise.all(keys.map(async (k) => {
        const v = await loadJSON(k, null);
        return v ? { ...v, key: k } : null;
      }));
      setSolicitudes(items.filter(Boolean));
    } catch (e) {
      // sin conexión: se deja lo que había
    }
  }, []);
  useEffect(() => {
    cargarSolicitudes();
    const t = setInterval(cargarSolicitudes, 60000);
    return () => clearInterval(t);
  }, [cargarSolicitudes]);
  const marcarSolicitud = async (key, estado) => {
    const actual = solicitudes.find((x) => x.key === key);
    if (!actual) return;
    const { key: _k, ...resto } = actual;
    await saveJSON(key, { ...resto, estado });
    await cargarSolicitudes();
  };
  const aceptarSolicitud = async (sol) => {
    const sabores = (sol.items || []).map((i) => `${i.cantidad} ${i.nombre}`).join(", ");
    await agregarTrabajo({
      tipo: "pinzas", cliente: sol.nombre, fecha: sol.fecha, detalle: sol.nota || "",
      precio: sol.total || 0, precioUnidad: 0, cantidad: sol.totalPizzas || 0, sabores, adelanto: 0,
    });
    const k = claveCliente(sol.nombre);
    if (sol.telefono && !(clientesExtra[k] && clientesExtra[k].telefono)) {
      await guardarClienteExtra(k, { telefono: sol.telefono });
    }
    await marcarSolicitud(sol.key, "aceptada");
  };

  const aceptarSolicitudTorta = async (sol) => {
    const sabor = [sol.masa, sol.relleno].filter(Boolean).join(" / ") || "Torta";
    await agregarTorta({
      fecha: sol.fecha, cliente: sol.nombre, sabor, pesoKg: sol.pesoKg, precioKg: sol.precioKg,
      tupper: false, precioTupper: 0,
      nota: [sol.color ? `Decorado: ${sol.color}` : "", sol.nota || ""].filter(Boolean).join(" — "), adelanto: 0,
    });
    const k = claveCliente(sol.nombre);
    if (sol.telefono && !(clientesExtra[k] && clientesExtra[k].telefono)) {
      await guardarClienteExtra(k, { telefono: sol.telefono });
    }
    await marcarSolicitud(sol.key, "aceptada");
  };

  // ---- Pedidos que llegan desde el link que reciben las familias ----
  const cargarPedidosWeb = useCallback(async () => {
    try {
      const res = await window.storage.list("pedidoweb:", false);
      const keys = (res && res.keys) || [];
      const items = await Promise.all(
        keys.map(async (k) => {
          const v = await loadJSON(k, null);
          return v ? { ...v, key: k } : null;
        })
      );
      setPedidosWeb(items.filter(Boolean));
    } catch (e) {
      // sin conexión: se deja lo que había
    }
  }, []);
  useEffect(() => {
    cargarPedidosWeb();
    const t = setInterval(cargarPedidosWeb, 60000);
    return () => clearInterval(t);
  }, [cargarPedidosWeb]);
  const marcarPedidoWeb = async (key, estado) => {
    const actual = pedidosWeb.find((p) => p.key === key);
    if (!actual) return;
    const { key: _k, ...resto } = actual;
    await saveJSON(key, { ...resto, estado });
    await cargarPedidosWeb();
  };

  // Un adelanto (seña) se guarda como un pago normal vinculado al trabajo (trabajoId),
  // así aparece en el historial de pagos y en el saldo del cliente.
  const crearPagoAdelanto = (cliente, monto, fecha, nota, trabajoId) => ({
    id: uid(), alumnoId: null, cliente: cliente.trim(), monto: Number(monto), fecha, nota, trabajoId,
  });

  const agregarTorta = async (pedido) => {
    const tortaId = uid();
    const { adelanto, ...datos } = pedido;
    const total = (Number(datos.pesoKg) || 0) * (Number(datos.precioKg) || 0) + (datos.tupper ? Number(datos.precioTupper) || 0 : 0);
    const next = [...tortas, { id: tortaId, ...datos, entregado: false }];
    setTortas(next);
    await saveJSON("tortas", next);
    const detalle = `${datos.sabor} — ${datos.pesoKg || 0}kg × ${fmtMoneda(datos.precioKg)}${
      datos.tupper ? ` + tupper ${fmtMoneda(datos.precioTupper)}` : ""
    }`;
    const nextCargos = [
      ...cargos,
      { id: uid(), tipo: "tortas", cliente: datos.cliente.trim(), fecha: datos.fecha, monto: total, detalle, trabajoId: tortaId },
    ];
    setCargos(nextCargos);
    await saveJSON("cargos", nextCargos);
    if (Number(adelanto) > 0) {
      const nextPagos = [...pagos, crearPagoAdelanto(datos.cliente, adelanto, todayISO(), "Adelanto torta", tortaId)];
      setPagos(nextPagos);
      await saveJSON("pagos", nextPagos);
    }
    flash();
  };
  const editarTorta = async (id, d) => {
    if (!tortas.some((x) => x.id === id) || !(d.cliente || "").trim()) return;
    const cliente = d.cliente.trim();
    const datos = {
      cliente, fecha: d.fecha, sabor: (d.sabor || "").trim(), pesoKg: d.pesoKg, precioKg: d.precioKg,
      tupper: !!d.tupper, precioTupper: d.tupper ? d.precioTupper : 0, nota: (d.nota || "").trim(),
    };
    const total = (Number(datos.pesoKg) || 0) * (Number(datos.precioKg) || 0) + (datos.tupper ? Number(datos.precioTupper) || 0 : 0);
    const detalle = `${datos.sabor} — ${datos.pesoKg || 0}kg × ${fmtMoneda(datos.precioKg)}${datos.tupper ? ` + tupper ${fmtMoneda(datos.precioTupper)}` : ""}`;
    const next = tortas.map((x) => (x.id === id ? { ...x, ...datos } : x));
    setTortas(next);
    await saveJSON("tortas", next);
    const nextCargos = cargos.map((c) => (c.trabajoId === id ? { ...c, cliente, fecha: datos.fecha, monto: total, detalle } : c));
    setCargos(nextCargos);
    await saveJSON("cargos", nextCargos);
    if (pagos.some((p) => p.trabajoId === id)) {
      const nextPagos = pagos.map((p) => (p.trabajoId === id ? { ...p, cliente } : p));
      setPagos(nextPagos);
      await saveJSON("pagos", nextPagos);
    }
    flash();
  };
  const toggleEntregado = async (id) => {
    const next = tortas.map((t) => (t.id === id ? { ...t, entregado: !t.entregado } : t));
    setTortas(next);
    await saveJSON("tortas", next);
  };
  const quitarTorta = async (id) => {
    const next = tortas.filter((t) => t.id !== id);
    setTortas(next);
    await saveJSON("tortas", next);
    const nextCargos = cargos.filter((c) => c.trabajoId !== id);
    setCargos(nextCargos);
    await saveJSON("cargos", nextCargos);
    if (pagos.some((p) => p.trabajoId === id)) {
      const nextPagos = pagos.filter((p) => p.trabajoId !== id);
      setPagos(nextPagos);
      await saveJSON("pagos", nextPagos);
    }
    flash();
  };

  // t = { tipo, cliente, fecha, detalle, precio, precioUnidad, cantidad, sabores, adelanto }
  const agregarTrabajo = async (t) => {
    if (!t.cliente.trim()) return;
    const trabajoId = uid();
    const esPizza = t.tipo === "pinzas";
    const cantidad = Number(t.cantidad) || 0;
    const precioUnidad = Number(t.precioUnidad) || 0;
    const precioFinal = esPizza && precioUnidad > 0 && cantidad > 0 ? cantidad * precioUnidad : Number(t.precio) || 0;
    const detalleBase = (t.detalle || "").trim();
    const detalleCargo = esPizza
      ? [cantidad ? `${cantidad} pizzas${precioUnidad ? ` × ${fmtMoneda(precioUnidad)}` : ""}` : "", (t.sabores || "").trim(), detalleBase].filter(Boolean).join(" — ")
      : detalleBase;
    const nextTrabajos = [
      ...trabajos,
      {
        id: trabajoId, tipo: t.tipo, cliente: t.cliente.trim(), fecha: t.fecha, detalle: detalleBase, precio: precioFinal, realizado: false,
        ...(esPizza ? { precioUnidad, cantidad, sabores: (t.sabores || "").trim() } : {}),
      },
    ];
    setTrabajos(nextTrabajos);
    await saveJSON("trabajos", nextTrabajos);
    const nextCargos = [
      ...cargos,
      { id: uid(), tipo: t.tipo, cliente: t.cliente.trim(), fecha: t.fecha, monto: precioFinal, detalle: detalleCargo, trabajoId },
    ];
    setCargos(nextCargos);
    await saveJSON("cargos", nextCargos);
    if (Number(t.adelanto) > 0) {
      const nextPagos = [...pagos, crearPagoAdelanto(t.cliente, t.adelanto, todayISO(), `Adelanto ${TIPOS_TRABAJO[t.tipo] || ""}`.trim(), trabajoId)];
      setPagos(nextPagos);
      await saveJSON("pagos", nextPagos);
    }
    flash();
  };
  const editarTrabajo = async (id, t) => {
    const actual = trabajos.find((x) => x.id === id);
    if (!actual || !(t.cliente || "").trim()) return;
    const esPizza = actual.tipo === "pinzas";
    const cantidad = Number(t.cantidad) || 0;
    const precioUnidad = Number(t.precioUnidad) || 0;
    const precioFinal = esPizza && precioUnidad > 0 && cantidad > 0 ? cantidad * precioUnidad : Number(t.precio) || 0;
    const detalleBase = (t.detalle || "").trim();
    const sabores = (t.sabores || "").trim();
    const cliente = t.cliente.trim();
    const detalleCargo = esPizza
      ? [cantidad ? `${cantidad} pizzas${precioUnidad ? ` × ${fmtMoneda(precioUnidad)}` : ""}` : "", sabores, detalleBase].filter(Boolean).join(" — ")
      : detalleBase;
    const nextTrabajos = trabajos.map((x) =>
      x.id === id ? { ...x, cliente, fecha: t.fecha, detalle: detalleBase, precio: precioFinal, ...(esPizza ? { precioUnidad, cantidad, sabores } : {}) } : x
    );
    setTrabajos(nextTrabajos);
    await saveJSON("trabajos", nextTrabajos);
    const nextCargos = cargos.map((c) => (c.trabajoId === id ? { ...c, cliente, fecha: t.fecha, monto: precioFinal, detalle: detalleCargo } : c));
    setCargos(nextCargos);
    await saveJSON("cargos", nextCargos);
    if (pagos.some((p) => p.trabajoId === id)) {
      const nextPagos = pagos.map((p) => (p.trabajoId === id ? { ...p, cliente } : p));
      setPagos(nextPagos);
      await saveJSON("pagos", nextPagos);
    }
    flash();
  };
  const toggleRealizado = async (id) => {
    const next = trabajos.map((t) => (t.id === id ? { ...t, realizado: !t.realizado } : t));
    setTrabajos(next);
    await saveJSON("trabajos", next);
  };
  const quitarTrabajo = async (id) => {
    const nextTrabajos = trabajos.filter((t) => t.id !== id);
    setTrabajos(nextTrabajos);
    await saveJSON("trabajos", nextTrabajos);
    const nextCargos = cargos.filter((c) => c.trabajoId !== id);
    setCargos(nextCargos);
    await saveJSON("cargos", nextCargos);
    if (pagos.some((p) => p.trabajoId === id)) {
      const nextPagos = pagos.filter((p) => p.trabajoId !== id);
      setPagos(nextPagos);
      await saveJSON("pagos", nextPagos);
    }
    flash();
  };

  const registrarPago = async ({ alumnoId, cliente, monto, fecha: fechaPago, nota }) => {
    if (!monto || Number(monto) <= 0) return;
    const nuevo = { id: uid(), alumnoId: alumnoId || null, cliente: cliente ? cliente.trim() : null, monto: Number(monto), fecha: fechaPago, nota: nota || "" };
    const next = [...pagos, nuevo];
    setPagos(next);
    await saveJSON("pagos", next);
    flash();
    // Aviso con botón "Deshacer" durante 10 segundos
    setUltimoPago({ id: nuevo.id, monto: nuevo.monto });
    if (ultimoPagoTimer.current) clearTimeout(ultimoPagoTimer.current);
    ultimoPagoTimer.current = setTimeout(() => setUltimoPago(null), 10000);
  };

  const quitarPago = async (id) => {
    const next = pagos.filter((p) => p.id !== id);
    setPagos(next);
    await saveJSON("pagos", next);
    setUltimoPago(null);
    flash();
  };

  const editarPago = async (id, { monto, fecha: fechaPago, nota }) => {
    if (!monto || Number(monto) <= 0) return;
    const next = pagos.map((p) => (p.id === id ? { ...p, monto: Number(monto), fecha: fechaPago || p.fecha, nota: nota || "" } : p));
    setPagos(next);
    await saveJSON("pagos", next);
    flash();
  };

  const resumenHoy = useMemo(() => {
    const counts = opcionesHoy.map(() => 0);
    let ausentes = 0;
    alumnos.forEach((a) => {
      const v = pedidoDia.elecciones[a.id];
      if (v === "ausente") ausentes++;
      else if (typeof v === "number" && counts[v] !== undefined) counts[v]++;
    });
    pedidoDia.ocasionales.forEach((o) => {
      if (counts[o.opcionIdx] !== undefined) counts[o.opcionIdx]++;
    });
    const total = counts.reduce((a, b) => a + b, 0);
    return { counts, ausentes, total };
  }, [alumnos, pedidoDia, opcionesHoy]);

  if (loading) {
    return (
      <div style={{ background: PALETTE.bg, color: PALETTE.chalk, fontFamily: "'Work Sans', sans-serif" }} className="min-h-screen flex items-center justify-center">
        <Loader2 className="animate-spin" size={28} />
      </div>
    );
  }

  return (
    <div style={{ background: PALETTE.bg, fontFamily: "'Work Sans', sans-serif" }} className="min-h-screen pb-24">
      <Header saveFlash={saveFlash} />
      <div className="max-w-3xl mx-auto px-4">
        {tab === "hoy" && (
          <>
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setVistaComidas("dia")}
                className="flex-1 text-xs py-2 rounded-lg font-medium"
                style={{ background: vistaComidas === "dia" ? PALETTE.vino : PALETTE.card, color: vistaComidas === "dia" ? PALETTE.chalk : PALETTE.cardText }}
              >
                Vista diaria
              </button>
              <button
                onClick={() => setVistaComidas("semana")}
                className="flex-1 text-xs py-2 rounded-lg font-medium"
                style={{ background: vistaComidas === "semana" ? PALETTE.vino : PALETTE.card, color: vistaComidas === "semana" ? PALETTE.chalk : PALETTE.cardText }}
              >
                Vista semanal{pedidosWeb.filter((p) => p.estado === "pendiente").length > 0 ? ` (${pedidosWeb.filter((p) => p.estado === "pendiente").length} nuevos)` : ""}
              </button>
            </div>
            {vistaComidas === "dia" ? (
              <TabHoy
                fecha={fecha}
                setFecha={setFecha}
                esFinde={esFinde}
                diaKey={diaKey}
                opcionesHoy={opcionesHoy}
                alumnos={alumnos}
                pedidoDia={pedidoDia}
                elegirOpcion={elegirOpcion}
                marcarAusente={marcarAusente}
                quitarEleccion={quitarEleccion}
                agregarOcasional={agregarOcasional}
                quitarOcasional={quitarOcasional}
                resumen={resumenHoy}
              />
            ) : (
              <TabSemana
                alumnos={alumnos}
                plantilla={menuParaSemana(menus, getWeekRange(semanaRef).start)}
                semanaRef={semanaRef}
                setSemanaRef={setSemanaRef}
                semanaData={pedidosCache}
                actualizarEleccionFecha={actualizarEleccionFecha}
                pedidosWeb={pedidosWeb}
                clientesExtra={clientesExtra}
                agregarOcasionalFecha={agregarOcasionalFecha}
                quitarOcasionalFecha={quitarOcasionalFecha}
                cambiarOcasionalFecha={cambiarOcasionalFecha}
                guardarClienteExtra={guardarClienteExtra}
                refrescarPedidosWeb={cargarPedidosWeb}
                marcarPedidoWeb={marcarPedidoWeb}
                loading={DIAS.some((_, i) => !pedidosCache[addDays(getWeekRange(semanaRef).start, i)])}
              />
            )}
          </>
        )}
        {tab === "alumnos" && <TabAlumnos alumnos={alumnos} agregarAlumno={agregarAlumno} quitarAlumno={quitarAlumno} editarAlumno={editarAlumno} moverAlumno={moverAlumno} ubicarAlumnoDebajo={ubicarAlumnoDebajo} ordenarAlumnosAZ={ordenarAlumnosAZ} />}
        {tab === "menu" && (
          <TabMenu alumnos={alumnos} clientesExtra={clientesExtra} guardarClienteExtra={guardarClienteExtra} menus={menus} actualizarPlantilla={actualizarPlantilla} agregarOpcion={agregarOpcion} quitarOpcion={quitarOpcion} proyectarMenu={proyectarMenu} />
        )}
        {tab === "tortas" && (
          <TabTortas
            tortas={tortas}
            pagos={pagos}
            cargos={cargos}
            clientesExtra={clientesExtra}
            catalogo={catalogoTortas}
            guardarCatalogo={guardarCatalogoTortas}
            solicitudes={solicitudes}
            refrescarSolicitudes={cargarSolicitudes}
            aceptarSolicitud={aceptarSolicitudTorta}
            marcarSolicitud={marcarSolicitud}
            agregarTorta={agregarTorta}
            editarTorta={editarTorta}
            guardarClienteExtra={guardarClienteExtra}
            toggleEntregado={toggleEntregado}
            quitarTorta={quitarTorta}
          />
        )}
        {tab === "eventos" && (
          <TabEventos
            trabajos={trabajos}
            pagos={pagos}
            cargos={cargos}
            clientesExtra={clientesExtra}
            catalogo={catalogoPizza}
            guardarCatalogo={guardarCatalogo}
            solicitudes={solicitudes}
            refrescarSolicitudes={cargarSolicitudes}
            aceptarSolicitud={aceptarSolicitud}
            marcarSolicitud={marcarSolicitud}
            agregarTrabajo={agregarTrabajo}
            editarTrabajo={editarTrabajo}
            guardarClienteExtra={guardarClienteExtra}
            toggleRealizado={toggleRealizado}
            quitarTrabajo={quitarTrabajo}
          />
        )}
        {tab === "clientes" && (
          <TabClientes
            cargos={cargos}
            tortas={tortas}
            alumnos={alumnos}
            extras={clientesExtra}
            guardarExtra={guardarClienteExtra}
            quitarExtra={quitarClienteExtra}
            pasarAAlumno={agregarAlumno}
          />
        )}
        {tab === "cuentas" && (
          <TabCuentas
            alumnos={alumnos}
            cargos={cargos}
            pagos={pagos}
            registrarPago={registrarPago}
            quitarPago={quitarPago}
            editarPago={editarPago}
            pedidosCache={pedidosCache}
            menus={menus}
          />
        )}
      </div>
      {ultimoPago && (
        <div className="fixed left-0 right-0 bottom-20 z-50 flex justify-center px-4">
          <div className="flex items-center gap-3 px-4 py-2 rounded-full text-sm shadow-lg" style={{ background: PALETTE.chalk, color: PALETTE.cardText }}>
            <span>Pago de {fmtMoneda(ultimoPago.monto)} guardado</span>
            <button onClick={() => quitarPago(ultimoPago.id)} className="font-semibold underline" style={{ color: PALETTE.vino }}>
              Deshacer
            </button>
          </div>
        </div>
      )}
      <BottomNav tab={tab} setTab={setTab} />
    </div>
  );
}

const PALETTE = {
  bg: "#1F3324",
  bgSoft: "#28402D",
  chalk: "#F6F1E4",
  chalkMuted: "#B9C4B4",
  mostaza: "#E0A93D",
  mostazaClaro: "#F3E4C0",
  vino: "#7C2D3B",
  card: "#F6F1E4",
  cardText: "#20321F",
};

function LogoAS({ size = 52 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ flexShrink: 0 }}>
      <circle cx="50" cy="50" r="47" fill={PALETTE.chalk} stroke={PALETTE.mostaza} strokeWidth="2.5" />
      <text x="42" y="66" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="52" fontWeight="700" fill={PALETTE.cardText}>
        A
      </text>
      <text x="62" y="72" textAnchor="middle" fontFamily="'Caveat', cursive" fontSize="46" fontWeight="700" fill={PALETTE.vino}>
        S
      </text>
      <line x1="24" y1="50" x2="76" y2="50" stroke={PALETTE.mostaza} strokeWidth="1" opacity="0.5" />
    </svg>
  );
}

function Header({ saveFlash }) {
  return (
    <div className="max-w-3xl mx-auto px-4 pt-6 pb-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <LogoAS />
        <div>
          <div style={{ fontFamily: "'Caveat', cursive", color: PALETTE.mostaza }} className="text-3xl leading-none">
            Alejandra Serafini
          </div>
          <div style={{ color: PALETTE.chalkMuted }} className="text-[10px] mt-1 tracking-wide uppercase">
            Comedor CCPA · Tortas · Eventos
          </div>
        </div>
      </div>
      <div
        style={{ opacity: saveFlash ? 1 : 0, color: PALETTE.mostaza, transition: "opacity .3s" }}
        className="text-xs flex items-center gap-1 shrink-0"
      >
        <Check size={14} /> Guardado
      </div>
    </div>
  );
}

function BottomNav({ tab, setTab }) {
  return (
    <div
      style={{ background: PALETTE.bgSoft, borderTop: `1px solid ${PALETTE.chalkMuted}33` }}
      className="fixed bottom-0 left-0 right-0"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-7">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className="flex flex-col items-center gap-1 py-3 text-[9px] leading-tight"
              style={{ color: active ? PALETTE.mostaza : PALETTE.chalkMuted }}
            >
              <Icon size={17} />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Card({ children, style }) {
  return (
    <div
      style={{ background: PALETTE.card, color: PALETTE.cardText, borderRadius: 14, ...style }}
      className="p-4 mb-4"
    >
      {children}
    </div>
  );
}

function TabHoy({ fecha, setFecha, esFinde, diaKey, opcionesHoy, alumnos, pedidoDia, elegirOpcion, marcarAusente, quitarEleccion, agregarOcasional, quitarOcasional, resumen }) {
  const [ocasionalNombre, setOcasionalNombre] = useState("");
  const [ocasionalOpcion, setOcasionalOpcion] = useState(0);

  return (
    <div>
      <Card style={{ background: PALETTE.mostaza, color: "#2A1B05", position: "sticky", top: 0, zIndex: 20, boxShadow: "0 6px 14px rgba(0,0,0,0.35)" }}>
        <div className="flex items-center justify-between mb-2">
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="bg-transparent border-none text-sm font-semibold"
            style={{ color: "#2A1B05" }}
          />
          <span className="text-xs capitalize opacity-80">{fmtFecha(fecha)}</span>
        </div>
        {esFinde ? (
          <div className="text-sm font-medium">No hay servicio de comedor este día.</div>
        ) : opcionesHoy.length === 0 ? (
          <div className="text-sm font-medium">
            Sin menú cargado esta semana (¿vacaciones o receso?). Cargalo en la pestaña "Menú" si va a haber comedor.
          </div>
        ) : (
          <ul className="space-y-1">
            {opcionesHoy.map((op, i) => (
              <li key={i} style={{ fontFamily: "'Caveat', cursive" }} className="text-xl leading-tight flex items-baseline gap-2">
                <span>{i + 1}. {op.nombre}</span>
                <span className="text-sm font-sans opacity-70">{fmtMoneda(op.precio)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!esFinde && opcionesHoy.length > 0 && (
        <>
          <Card>
            <div className="text-sm font-semibold mb-3">Resumen de hoy</div>
            <div className="flex flex-wrap gap-2 text-xs">
              {opcionesHoy.map((op, i) => (
                <span key={i} className="px-2 py-1 rounded-full" style={{ background: `${PALETTE.vino}1A`, color: PALETTE.vino }}>
                  {op.nombre.split(" ").slice(0, 3).join(" ")}: <b>{resumen.counts[i] || 0}</b>
                </span>
              ))}
              <span className="px-2 py-1 rounded-full bg-black/5">Ausentes: <b>{resumen.ausentes}</b></span>
              <span className="px-2 py-1 rounded-full" style={{ background: PALETTE.mostaza, color: "#2A1B05" }}>
                Total: <b>{resumen.total}</b>
              </span>
            </div>
          </Card>

          <Card>
            <div className="text-sm font-semibold mb-3">Alumnos fijos ({alumnos.length})</div>
            <div className="space-y-2">
              {alumnos.length === 0 && <div className="text-sm opacity-60">Todavía no cargaste alumnos. Andá a la pestaña "Alumnos".</div>}
              {alumnos.map((a) => {
                const v = pedidoDia.elecciones[a.id];
                return (
                  <div key={a.id} className="flex items-center justify-between gap-2 py-1 border-b border-black/5 last:border-0">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{a.nombre}</div>
                      {a.curso && <div className="text-xs opacity-60">{a.curso}</div>}
                      {v === "ausente" && (
                        <div className="text-xs font-semibold mt-0.5" style={{ color: PALETTE.vino }}>
                          Ausente
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {opcionesHoy.map((_, i) => (
                        <button
                          key={i}
                          onClick={() => elegirOpcion(a.id, i)}
                          className="w-7 h-7 rounded-full text-xs font-semibold"
                          style={{
                            background: v === i ? PALETTE.vino : "#0000000D",
                            color: v === i ? PALETTE.chalk : PALETTE.cardText,
                          }}
                        >
                          {i + 1}
                        </button>
                      ))}
                      <button
                        onClick={() => (v === "ausente" ? quitarEleccion(a.id) : marcarAusente(a.id))}
                        className="w-7 h-7 rounded-full text-xs"
                        style={{ background: v === "ausente" ? PALETTE.vino : "#0000000D", color: v === "ausente" ? PALETTE.chalk : PALETTE.cardText }}
                        title="Ausente"
                      >
                        <X size={14} className="mx-auto" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <div className="text-sm font-semibold mb-3">Pedidos ocasionales de hoy</div>
            <div className="space-y-2 mb-3">
              {pedidoDia.ocasionales.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-1 border-b border-black/5 last:border-0">
                  <span className="text-sm">
                    {o.nombre} — <span className="opacity-60">opción {o.opcionIdx + 1}</span>
                  </span>
                  <button onClick={() => quitarOcasional(o.id)}><Trash2 size={15} style={{ color: PALETTE.vino }} /></button>
                </div>
              ))}
              {pedidoDia.ocasionales.length === 0 && <div className="text-sm opacity-60">Ninguno todavía.</div>}
            </div>
            <div className="flex gap-2">
              <input
                value={ocasionalNombre}
                onChange={(e) => setOcasionalNombre(e.target.value)}
                placeholder="Nombre del chico/a"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5"
              />
              <select
                value={ocasionalOpcion}
                onChange={(e) => setOcasionalOpcion(Number(e.target.value))}
                className="px-2 py-2 rounded-lg text-sm bg-black/5"
              >
                {opcionesHoy.map((op, i) => (
                  <option key={i} value={i}>Opción {i + 1}</option>
                ))}
              </select>
              <button
                onClick={() => { agregarOcasional(ocasionalNombre, ocasionalOpcion); setOcasionalNombre(""); }}
                className="px-3 py-2 rounded-lg"
                style={{ background: PALETTE.vino, color: PALETTE.chalk }}
              >
                <Plus size={16} />
              </button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function PedidosRecibidos({ pedidos, alumnos, plantilla, weekDates, semanaData, actualizarEleccionFecha, clientesExtra, agregarOcasionalFecha, guardarClienteExtra, refrescar, marcar }) {
  const [aplicando, setAplicando] = useState(null);
  const pendientes = pedidos.filter((p) => p.estado === "pendiente");
  const hechos = pedidos.filter((p) => p.estado !== "pendiente");

  // Traduce lo que marcó la familia a la elección de la grilla. Se busca por NOMBRE del plato
  // (por si Ale cambió el orden del menú después de enviarlo).
  const resolver = (dia, e) => {
    if (!e) return { valor: undefined, texto: null };
    if (e.ausente) return { valor: "ausente", texto: "No viene" };
    const idx = (plantilla[dia] || []).findIndex((o) => o.nombre === e.nombre);
    if (idx < 0) return { valor: undefined, texto: e.nombre, cambio: true };
    return { valor: idx, texto: `${idx + 1}. ${e.nombre}` };
  };

  const buscarAlumno = (p) => alumnos.find((x) => x.id === p.alumnoId || x.token === p.token);
  // Contacto de prueba (no es alumno): se identifica por el token guardado en la libreta de clientes
  const buscarProspecto = (p) => Object.values(clientesExtra || {}).find((x) => x.token && x.token === p.token);

  // Pedido del link general: la persona escribió su nombre (y opcionalmente su WhatsApp)
  const esGeneral = (p) => p.token === "nuevo" || !!p.nombreNuevo;

  const aprobar = async (p) => {
    const a = esGeneral(p) ? null : buscarAlumno(p);
    const prospecto = esGeneral(p)
      ? { nombre: (p.nombreNuevo || "").trim() || "Contacto nuevo", telefono: p.telefonoNuevo || "" }
      : a ? null : buscarProspecto(p);
    if (!a && !prospecto) return;
    if (esGeneral(p) && p.nombreNuevo) {
      // Queda anotado en Clientes como contacto de prueba, para el seguimiento
      const k = claveCliente(prospecto.nombre);
      const previo = (clientesExtra || {})[k] || {};
      guardarClienteExtra(k, { ...previo, nombre: previo.nombre || prospecto.nombre, telefono: previo.telefono || prospecto.telefono, prospecto: true, menuEnviado: previo.menuEnviado || todayISO() });
    }
    setAplicando(p.key);
    for (let i = 0; i < DIAS.length; i++) {
      const dia = DIAS[i];
      const r = resolver(dia, p.elecciones[dia]);
      if (r.valor === undefined) continue;
      if (a) await actualizarEleccionFecha(weekDates[i], a.id, r.valor);
      else if (r.valor !== "ausente") agregarOcasionalFecha(weekDates[i], prospecto.nombre, r.valor);
    }
    await marcar(p.key, "aprobado");
    setAplicando(null);
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm font-semibold">
          Pedidos recibidos de las familias {pendientes.length > 0 && <span style={{ color: PALETTE.vino }}>({pendientes.length} por revisar)</span>}
        </div>
        <button onClick={refrescar} className="text-xs underline opacity-70">Actualizar</button>
      </div>
      {pendientes.length === 0 && <div className="text-xs opacity-60">No hay pedidos nuevos para esta semana.</div>}
      <div className="space-y-3">
        {pendientes.map((p) => {
          const general = esGeneral(p);
          const a = general ? null : buscarAlumno(p);
          const prospecto = general
            ? { nombre: (p.nombreNuevo || "").trim() || "Contacto nuevo", telefono: p.telefonoNuevo || "" }
            : a ? null : buscarProspecto(p);
          let pisa = false;
          let menuCambio = false;
          const lineas = DIAS.map((dia, i) => {
            const r = resolver(dia, p.elecciones[dia]);
            if (!p.elecciones[dia]) return null;
            const actual = a ? semanaData[weekDates[i]]?.elecciones?.[a.id] : undefined;
            if (actual !== undefined && r.valor !== undefined && actual !== r.valor) pisa = true;
            if (r.cambio) menuCambio = true;
            return (
              <div key={dia} className="text-xs">
                <b>{DIA_LABEL[dia].slice(0, 3)}:</b> {r.texto}
                {r.cambio && <span style={{ color: PALETTE.vino }}> (ese plato ya no está en el menú)</span>}
              </div>
            );
          });
          return (
            <div key={p.key} className="p-3 rounded-xl bg-black/5">
              <div className="text-sm font-medium">
                {a ? a.nombre : prospecto ? prospecto.nombre : "Alumno no encontrado"}
                {prospecto && <span className="text-xs opacity-60"> · {general ? "contacto nuevo" : "contacto de prueba"} (se carga como comida ocasional)</span>}
                {general && prospecto.telefono && <div className="text-xs opacity-60">WhatsApp: {prospecto.telefono}</div>}
              </div>
              <div className="mt-1 space-y-0.5">{lineas}</div>
              {pisa && <div className="text-xs mt-1 font-semibold" style={{ color: PALETTE.vino }}>⚠ Cambia lo que ya estaba cargado en la grilla.</div>}
              {menuCambio && <div className="text-xs mt-1" style={{ color: PALETTE.vino }}>Los días con plato que ya no existe no se cargan.</div>}
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => aprobar(p)}
                  disabled={(!a && !prospecto) || aplicando === p.key}
                  className="flex-1 py-2 rounded-lg text-xs font-semibold"
                  style={{ background: PALETTE.vino, color: PALETTE.chalk, opacity: (!a && !prospecto) || aplicando === p.key ? 0.5 : 1 }}
                >
                  {aplicando === p.key ? "Cargando…" : "Aprobar y cargar en la grilla"}
                </button>
                <button onClick={() => marcar(p.key, "descartado")} className="px-3 py-2 rounded-lg text-xs bg-black/10">Descartar</button>
              </div>
            </div>
          );
        })}
      </div>
      {hechos.length > 0 && (
        <div className="text-[11px] opacity-60 mt-3">
          Ya procesados esta semana: {hechos.filter((p) => p.estado === "aprobado").length} aprobados, {hechos.filter((p) => p.estado === "descartado").length} descartados.
        </div>
      )}
    </Card>
  );
}

function TabSemana({ alumnos, plantilla, semanaRef, setSemanaRef, semanaData, actualizarEleccionFecha, pedidosWeb, clientesExtra, agregarOcasionalFecha, quitarOcasionalFecha, cambiarOcasionalFecha, guardarClienteExtra, refrescarPedidosWeb, marcarPedidoWeb, loading }) {
  const [verMenu, setVerMenu] = useState(true);
  const rango = getWeekRange(semanaRef);
  const weekDates = DIAS.map((_, i) => addDays(rango.start, i));
  const irAnterior = () => setSemanaRef((r) => shiftWeek(r, -1));
  const irSiguiente = () => setSemanaRef((r) => shiftWeek(r, 1));

  // Contactos ocasionales (ej: un padre de prueba): una fila por persona con lo que pidió en la semana.
  const filasOcasionales = (() => {
    const mapa = new Map();
    weekDates.forEach((f) => {
      ((semanaData[f] && semanaData[f].ocasionales) || []).forEach((o) => {
        const key = claveCliente(o.nombre);
        if (!mapa.has(key)) mapa.set(key, { key, nombre: o.nombre, porFecha: {} });
        mapa.get(key).porFecha[f] = { id: o.id, opcionIdx: o.opcionIdx };
      });
    });
    return Array.from(mapa.values());
  })();

  return (
    <div>
      <Card>
        <div className="flex items-center justify-between">
          <button onClick={irAnterior}><ChevronLeft size={18} /></button>
          <span className="text-sm font-semibold capitalize">{fmtRango(rango.start, rango.end)}</span>
          <button onClick={irSiguiente}><ChevronRight size={18} /></button>
        </div>
        <div className="text-xs opacity-60 mt-2">
          Cargá de una vez lo que cada chico/a contó que va a comer esta semana (los números son las opciones del menú de ese día, X = ausente).
        </div>
      </Card>
      <PedidosRecibidos
        pedidos={(pedidosWeb || []).filter((p) => p.semana === rango.start)}
        alumnos={alumnos}
        plantilla={plantilla}
        weekDates={weekDates}
        semanaData={semanaData}
        actualizarEleccionFecha={actualizarEleccionFecha}
        clientesExtra={clientesExtra}
        agregarOcasionalFecha={agregarOcasionalFecha}
        guardarClienteExtra={guardarClienteExtra}
        refrescar={refrescarPedidosWeb}
        marcar={marcarPedidoWeb}
      />
      <Card style={{ background: PALETTE.mostaza, color: "#2A1B05", position: "sticky", top: 0, zIndex: 20, boxShadow: "0 6px 14px rgba(0,0,0,0.35)", padding: "10px 14px" }}>
        <button onClick={() => setVerMenu(!verMenu)} className="w-full flex items-center justify-between text-sm font-semibold">
          <span>Menú de la semana (referencia)</span>
          <span className="text-xs underline">{verMenu ? "Ocultar" : "Mostrar"}</span>
        </button>
        {verMenu && (
          <div className="mt-2 space-y-1.5 overflow-y-auto" style={{ maxHeight: "38vh" }}>
            {DIAS.map((dia) => {
              const ops = plantilla[dia] || [];
              return (
                <div key={dia} className="text-xs leading-snug">
                  <b>{DIA_LABEL[dia]}:</b>{" "}
                  {ops.length === 0 ? (
                    <span className="opacity-70">sin menú</span>
                  ) : (
                    ops.map((op, i) => (
                      <span key={i} className="mr-2 inline-block">
                        <b>{i + 1}</b> {op.nombre}
                      </span>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
      <Card>
        {loading ? (
          <div className="text-sm opacity-60 flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Cargando…</div>
        ) : (
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="text-xs w-full min-w-[420px]">
              <thead>
                <tr>
                  <th className="text-left pb-2 pr-2 sticky left-0" style={{ background: PALETTE.card }}>Alumno</th>
                  {DIAS.map((dia) => (
                    <th key={dia} className="pb-2 px-1 font-medium">{DIA_LABEL[dia].slice(0, 3)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {alumnos.map((a) => (
                  <tr key={a.id} className="border-t border-black/5">
                    <td className="py-1.5 pr-2 sticky left-0 truncate max-w-[100px]" style={{ background: PALETTE.card }}>{a.nombre}</td>
                    {DIAS.map((dia, i) => {
                      const fechaCelda = weekDates[i];
                      const pedido = semanaData[fechaCelda] || { elecciones: {} };
                      const v = pedido.elecciones ? pedido.elecciones[a.id] : undefined;
                      const opciones = plantilla[dia] || [];
                      return (
                        <td key={dia} className="py-1 px-1">
                          <select
                            value={v === undefined ? "" : v}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const valor = raw === "" ? undefined : raw === "ausente" ? "ausente" : Number(raw);
                              actualizarEleccionFecha(fechaCelda, a.id, valor);
                            }}
                            className="w-full px-1 py-1 rounded bg-black/5 text-xs"
                          >
                            <option value="">–</option>
                            {opciones.map((op, idx) => (
                              <option key={idx} value={idx}>{idx + 1}</option>
                            ))}
                            <option value="ausente">X</option>
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {alumnos.length === 0 && (
                  <tr><td colSpan={6} className="py-3 text-sm opacity-60">Sin alumnos cargados.</td></tr>
                )}
                {filasOcasionales.length > 0 && (
                  <tr className="border-t-2 border-black/20">
                    <td colSpan={6} className="pt-3 pb-1 text-[11px] font-semibold opacity-70">Ocasionales de esta semana (no son alumnos fijos)</td>
                  </tr>
                )}
                {filasOcasionales.map((fila) => (
                  <tr key={fila.key} className="border-t border-black/5">
                    <td className="py-1.5 pr-2 sticky left-0 truncate max-w-[100px]" style={{ background: PALETTE.card }}>
                      {fila.nombre}
                      <div className="text-[10px] opacity-60">ocasional</div>
                    </td>
                    {DIAS.map((dia, i) => {
                      const fechaCelda = weekDates[i];
                      const reg = fila.porFecha[fechaCelda];
                      const opciones = plantilla[dia] || [];
                      return (
                        <td key={dia} className="py-1 px-1">
                          <select
                            value={reg ? reg.opcionIdx : ""}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === "") { if (reg) quitarOcasionalFecha(fechaCelda, reg.id); return; }
                              const idx = Number(raw);
                              if (reg) cambiarOcasionalFecha(fechaCelda, reg.id, idx);
                              else agregarOcasionalFecha(fechaCelda, fila.nombre, idx);
                            }}
                            className="w-full px-1 py-1 rounded bg-black/5 text-xs"
                          >
                            <option value="">–</option>
                            {opciones.map((op, idx) => (
                              <option key={idx} value={idx}>{idx + 1}</option>
                            ))}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function TabAlumnos({ alumnos, agregarAlumno, quitarAlumno, editarAlumno, moverAlumno, ubicarAlumnoDebajo, ordenarAlumnosAZ }) {
  const [confirmarAZ, setConfirmarAZ] = useState(false);
  const [nombre, setNombre] = useState("");
  const [curso, setCurso] = useState("");
  const [telefono, setTelefono] = useState("");
  const [editandoId, setEditandoId] = useState(null);
  const [editNombre, setEditNombre] = useState("");
  const [editCurso, setEditCurso] = useState("");
  const [editTelefono, setEditTelefono] = useState("");

  const empezarEdicion = (a) => {
    setEditandoId(a.id);
    setEditNombre(a.nombre);
    setEditCurso(a.curso || "");
    setEditTelefono(a.telefono || "");
  };
  const guardarEdicion = () => {
    editarAlumno(editandoId, editNombre, editCurso, editTelefono);
    setEditandoId(null);
  };

  return (
    <div>
      <Card>
        <div className="text-sm font-semibold mb-3">Agregar alumno fijo</div>
        <div className="flex gap-2 flex-wrap">
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" className="flex-1 min-w-[120px] px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={curso} onChange={(e) => setCurso(e.target.value)} placeholder="Curso (opcional)" className="w-24 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="WhatsApp (opcional)" className="w-36 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <button
            onClick={() => { agregarAlumno(nombre, curso, telefono); setNombre(""); setCurso(""); setTelefono(""); }}
            className="px-3 py-2 rounded-lg"
            style={{ background: PALETTE.vino, color: PALETTE.chalk }}
          >
            <Plus size={16} />
          </button>
        </div>
      </Card>
      <Card>
        <div className="flex items-center justify-between mb-1">
          <div className="text-sm font-semibold">Lista de alumnos ({alumnos.length})</div>
          {confirmarAZ ? (
            <span className="text-xs flex items-center gap-2">
              ¿Ordenar A–Z?
              <button onClick={() => { ordenarAlumnosAZ(); setConfirmarAZ(false); }} className="underline font-semibold" style={{ color: PALETTE.vino }}>Sí</button>
              <button onClick={() => setConfirmarAZ(false)} className="underline opacity-70">No</button>
            </span>
          ) : (
            <button onClick={() => setConfirmarAZ(true)} className="text-xs underline opacity-70">Ordenar A–Z</button>
          )}
        </div>
        <div className="text-[11px] opacity-60 mb-3">El orden de esta lista es el que se ve en las grillas de Comidas. Para juntar hermanos elegí «Poner debajo de…» y el nombre del hermano; con las flechas ajustás de a un lugar.</div>
        <div className="space-y-2">
          {alumnos.map((a) =>
            editandoId === a.id ? (
              <div key={a.id} className="py-2 border-b border-black/5 last:border-0">
                <div className="flex gap-2 flex-wrap mb-2">
                  <input value={editNombre} onChange={(e) => setEditNombre(e.target.value)} placeholder="Nombre" className="flex-1 min-w-[120px] px-3 py-2 rounded-lg text-sm bg-black/5" />
                  <input value={editCurso} onChange={(e) => setEditCurso(e.target.value)} placeholder="Curso" className="w-24 px-3 py-2 rounded-lg text-sm bg-black/5" />
                  <input value={editTelefono} onChange={(e) => setEditTelefono(e.target.value)} placeholder="WhatsApp" className="w-36 px-3 py-2 rounded-lg text-sm bg-black/5" />
                </div>
                <div className="flex gap-2">
                  <button onClick={guardarEdicion} className="flex-1 py-1.5 rounded-lg text-sm font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk }}>
                    Guardar
                  </button>
                  <button onClick={() => setEditandoId(null)} className="px-3 py-1.5 rounded-lg text-sm bg-black/5">
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <div key={a.id} className="flex items-center justify-between py-1 border-b border-black/5 last:border-0 gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{a.nombre}</div>
                  <div className="text-xs opacity-60">{[a.curso, a.telefono].filter(Boolean).join(" · ")}</div>
                  <select
                    value=""
                    onChange={(e) => ubicarAlumnoDebajo(a.id, e.target.value)}
                    className="mt-1 px-2 py-1 rounded text-[11px] bg-black/5 max-w-[170px]"
                    aria-label={`Poner a ${a.nombre} debajo de…`}
                  >
                    <option value="">Poner debajo de…</option>
                    {alumnos.filter((x) => x.id !== a.id).map((x) => (
                      <option key={x.id} value={x.id}>{x.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => moverAlumno(a.id, -1)} aria-label="Subir"><ChevronUp size={18} /></button>
                  <button onClick={() => moverAlumno(a.id, 1)} aria-label="Bajar"><ChevronDown size={18} /></button>
                  <button onClick={() => empezarEdicion(a)}><Pencil size={15} style={{ color: PALETTE.cardText }} /></button>
                  <button onClick={() => quitarAlumno(a.id)}><Trash2 size={16} style={{ color: PALETTE.vino }} /></button>
                </div>
              </div>
            )
          )}
          {alumnos.length === 0 && <div className="text-sm opacity-60">Sin alumnos cargados.</div>}
        </div>
      </Card>
    </div>
  );
}

function TabMenu({ alumnos, clientesExtra, guardarClienteExtra, menus, actualizarPlantilla, agregarOpcion, quitarOpcion, proyectarMenu }) {
  const [semanaRef, setSemanaRef] = useState(semanaPorDefectoEnvio());
  const [semanasProyectar, setSemanasProyectar] = useState(4);
  const [pruebaNombre, setPruebaNombre] = useState("");
  const [pruebaTel, setPruebaTel] = useState("");
  const [pruebaToken, setPruebaToken] = useState(() => nuevoToken());
  const rango = getWeekRange(semanaRef);
  const weekKey = rango.start;
  const plantilla = menuParaSemana(menus, weekKey);
  const esPropia = !!menus[weekKey];
  const mensaje = construirMensajeMenu(plantilla, rango);
  // Link general (sin identificar a nadie): la persona escribe su nombre al final del formulario.
  const linkGeneral = `${window.location.origin}/?pedido=1&s=${weekKey}&t=nuevo`;
  const cuerpoMenu = mensaje.replace(/Avisame qué elige tu hijo\/a para cada día 🙂$/, "").trim();
  const mensajeGeneral = cuerpoMenu.replace(/\n\n/, `\nElegí lo que querés pedir y poné el nombre de quien va a comer entrando acá 👇\n${linkGeneral}\n\n`);
  // Cada contacto de prueba tiene su propio link (token) para marcar lo que quiere probar.
  const claveP = claveCliente(pruebaNombre.trim() || pruebaTel.trim());
  const tokenPrueba = (clientesExtra && clientesExtra[claveP] && clientesExtra[claveP].token) || pruebaToken;
  const linkPrueba = `${window.location.origin}/?pedido=1&s=${weekKey}&t=${tokenPrueba}`;
  const mensajePrueba = `🍽️ *Menú CCPA* — ${fmtRango(rango.start, rango.end)}\nMirá el menú de esta semana y marcá lo que te gustaría probar 👇\n${linkPrueba}\n\nSi te gusta, avisame y te anoto 🙂`;
  const enviarPrueba = () => {
    const nombre = pruebaNombre.trim();
    const tel = pruebaTel.trim();
    if (!nombre && !tel) return;
    // Se agenda como contacto "de prueba" para el seguimiento; no es alumno ni genera cargos.
    guardarClienteExtra(claveP, { nombre: nombre || tel, telefono: tel, prospecto: true, menuEnviado: todayISO(), token: tokenPrueba });
    setPruebaToken(nuevoToken());
  };

  return (
    <div>
      <Card>
        <div className="flex items-center justify-between mb-1">
          <button onClick={() => setSemanaRef((r) => shiftWeek(r, -1))}><ChevronLeft size={18} /></button>
          <span className="text-sm font-semibold capitalize">{fmtRango(rango.start, rango.end)}</span>
          <button onClick={() => setSemanaRef((r) => shiftWeek(r, 1))}><ChevronRight size={18} /></button>
        </div>
        <div className="text-xs opacity-60">
          {esPropia
            ? "Este es el menú propio de esta semana."
            : "Esta semana todavía no tiene menú cargado (por ejemplo, si es receso o vacaciones). No se va a generar ningún cargo de comedor hasta que agregues opciones."}
        </div>
      </Card>

      {DIAS.map((dia) => (
        <Card key={dia}>
          <div className="text-sm font-semibold mb-2">{DIA_LABEL[dia]}</div>
          <div className="space-y-2">
            {plantilla[dia].map((op, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={op.nombre}
                  onChange={(e) => actualizarPlantilla(weekKey, dia, i, "nombre", e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg text-sm bg-black/5"
                />
                <input
                  value={op.precio === 0 ? "" : op.precio}
                  onChange={(e) => actualizarPlantilla(weekKey, dia, i, "precio", e.target.value)}
                  placeholder="Precio"
                  inputMode="decimal"
                  className="w-24 px-3 py-2 rounded-lg text-sm bg-black/5"
                />
                <button onClick={() => quitarOpcion(weekKey, dia, i)}><Trash2 size={15} style={{ color: PALETTE.vino }} /></button>
              </div>
            ))}
          </div>
          <button
            onClick={() => agregarOpcion(weekKey, dia)}
            className="mt-2 text-xs px-3 py-1.5 rounded-full"
            style={{ background: `${PALETTE.mostaza}33`, color: "#5A4109" }}
          >
            + agregar opción
          </button>
        </Card>
      ))}
      <div className="text-xs px-1 mb-4" style={{ color: PALETTE.chalkMuted }}>
        El precio de cada opción es el que se cobra en la cuenta cuando se elige ese plato esa semana. Cambiarlo acá
        solo afecta esta semana en adelante (hasta que lo vuelvas a cambiar); las semanas ya pasadas quedan tal como
        estaban.
      </div>

      <Card>
        <div className="text-sm font-semibold mb-1">Proyectar este menú a futuro</div>
        <div className="text-xs opacity-60 mb-3">
          Copia el menú de esta semana a las próximas semanas, para dejarlo definido de antemano y poder calcular las
          compras con anticipación.
        </div>
        <div className="flex gap-2 items-center">
          <input
            type="number"
            min={1}
            max={26}
            value={semanasProyectar}
            onChange={(e) => setSemanasProyectar(Number(e.target.value) || 1)}
            className="w-16 px-3 py-2 rounded-lg text-sm bg-black/5"
          />
          <span className="text-xs opacity-70">semanas</span>
          <button
            onClick={() => proyectarMenu(weekKey, semanasProyectar)}
            className="flex-1 py-2 rounded-lg text-sm font-semibold"
            style={{ background: PALETTE.vino, color: PALETTE.chalk }}
          >
            Proyectar
          </button>
        </div>
      </Card>

      <Card>
        <div className="text-sm font-semibold mb-1">Enviar el menú a alguien nuevo (para que lo pruebe)</div>
        <div className="text-xs opacity-60 mb-3">
          No hace falta cargarlo como alumno. Se envía el menú de esta semana con un link para que marque lo que quiere probar, y queda anotado en «Clientes» como contacto de prueba, para hacerle seguimiento. Si después se suma, lo pasás a alumno con un toque.
        </div>
        <div className="flex gap-2 mb-2">
          <input value={pruebaNombre} onChange={(e) => setPruebaNombre(e.target.value)} placeholder="Nombre (opcional)" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={pruebaTel} onChange={(e) => setPruebaTel(e.target.value)} placeholder="Teléfono" inputMode="tel" className="w-36 px-3 py-2 rounded-lg text-sm bg-black/5" />
        </div>
        <a
          href={waLink(pruebaTel, mensajePrueba)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={enviarPrueba}
          className="flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold"
          style={{ background: PALETTE.vino, color: PALETTE.chalk }}
        >
          <MessageCircle size={16} /> Enviar menú de esta semana
        </a>
        <div className="text-[11px] opacity-60 mt-2">Si no escribís teléfono, WhatsApp te deja elegir el contacto.</div>
      </Card>

      <Card>
        <div className="text-sm font-semibold mb-1">Enviar el menú con link para elegir (uno por chico)</div>
        <div className="text-xs opacity-60 mb-3">
          Cada familia recibe su propio link por WhatsApp. Ahí marcan día por día y el pedido te llega a «Vista semanal» para que lo apruebes.
          Si un alumno no tiene teléfono cargado, WhatsApp te deja elegir el contacto.
        </div>
        <div className="space-y-1">
          {(alumnos || []).map((a) => {
            const link = `${window.location.origin}/?pedido=1&s=${weekKey}&t=${a.token || ""}`;
            const texto = `🍽️ *Menú CCPA* — ${fmtRango(rango.start, rango.end)}\nElegí lo que va a comer ${a.nombre} esta semana entrando acá 👇\n${link}`;
            return (
              <div key={a.id} className="flex items-center justify-between py-1.5 border-b border-black/5 last:border-0">
                <div className="text-sm truncate">{a.nombre}{!a.telefono && <span className="text-xs opacity-50"> · sin teléfono</span>}</div>
                <a
                  href={waLink(a.telefono, texto)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-full shrink-0"
                  style={{ background: PALETTE.vino, color: PALETTE.chalk }}
                >
                  <MessageCircle size={13} /> Enviar
                </a>
              </div>
            );
          })}
          {(!alumnos || alumnos.length === 0) && <div className="text-sm opacity-60">Sin alumnos cargados.</div>}
        </div>
      </Card>

      <Card style={{ background: PALETTE.mostaza, color: "#2A1B05" }}>
        <div className="text-sm font-semibold mb-1">Menú general con link (para cualquier persona)</div>
        <div className="text-xs mb-3 opacity-80">
          Sirve para mandar a un contacto nuevo o a un grupo. La persona entra al link, marca lo que quiere y escribe al final el nombre de quien va a comer; el pedido te llega a «Vista semanal» para aprobarlo.
        </div>
        <div className="text-xs whitespace-pre-wrap mb-3 opacity-90 p-3 rounded-lg bg-black/5" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
          {mensajeGeneral}
        </div>
        <a
          href={waLink(null, mensajeGeneral)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 text-center py-2 rounded-lg text-sm font-semibold"
          style={{ background: PALETTE.vino, color: PALETTE.chalk }}
        >
          <MessageCircle size={16} /> Enviar menú de esta semana por WhatsApp
        </a>
      </Card>
    </div>
  );
}

function TabTortas({ tortas, pagos, cargos, clientesExtra, catalogo, guardarCatalogo, solicitudes, refrescarSolicitudes, aceptarSolicitud, marcarSolicitud, agregarTorta, editarTorta, guardarClienteExtra, toggleEntregado, quitarTorta }) {
  const [editando, setEditando] = useState(null);
  const [abierto, setAbierto] = useState(null);
  const [confirmarBorrar, setConfirmarBorrar] = useState(null);
  const [cliente, setCliente] = useState("");
  const [sabor, setSabor] = useState("");
  const [pesoKg, setPesoKg] = useState("");
  const [precioKg, setPrecioKg] = useState("");
  const [conTupper, setConTupper] = useState(false);
  const [precioTupper, setPrecioTupper] = useState("");
  const [fechaEntrega, setFechaEntrega] = useState(todayISO());
  const [adelanto, setAdelanto] = useState("");
  const [notaTorta, setNotaTorta] = useState("");
  const [busqueda, setBusqueda] = useState("");

  const totalPendientes = tortas.filter((t) => !t.entregado).length;

  const calcTotal = (t) => {
    const base = (Number(t.pesoKg) || 0) * (Number(t.precioKg) || 0);
    const extra = t.tupper ? Number(t.precioTupper) || 0 : 0;
    return base + extra;
  };

  const adelantoDe = (t) => (pagos || []).filter((p) => p.trabajoId === t.id).reduce((s, p) => s + p.monto, 0);
  const totalNuevo = calcTotal({ pesoKg, precioKg, tupper: conTupper, precioTupper });

  const ultimoPedidoCliente = useMemo(() => {
    if (!cliente.trim()) return null;
    const key = cliente.trim().toLowerCase();
    const matches = tortas.filter((t) => t.cliente.trim().toLowerCase() === key);
    if (matches.length === 0) return null;
    return matches.slice().sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
  }, [cliente, tortas]);

  const tortasOrdenadas = tortas.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const tortasFiltradas = busqueda.trim()
    ? tortasOrdenadas.filter((t) => t.cliente.trim().toLowerCase().includes(busqueda.trim().toLowerCase()))
    : tortasOrdenadas;
  const totalHistorialBusqueda = busqueda.trim() ? tortasFiltradas.reduce((s, t) => s + calcTotal(t), 0) : 0;

  return (
    <div>
      <Card>
        <div className="text-sm font-semibold mb-3">Nuevo pedido de torta</div>
        <div className="grid grid-cols-2 gap-2">
          <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Cliente" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          {ultimoPedidoCliente && (
            <div className="col-span-2 flex items-center justify-between text-xs px-3 py-2 rounded-lg" style={{ background: `${PALETTE.mostaza}33`, color: "#5A4109" }}>
              <span>Último pedido de {cliente}: <b>{ultimoPedidoCliente.sabor}</b> ({fmtFecha(ultimoPedidoCliente.fecha)})</span>
              <button onClick={() => setSabor(ultimoPedidoCliente.sabor)} className="underline shrink-0 ml-2">usar</button>
            </div>
          )}
          <input value={sabor} onChange={(e) => setSabor(e.target.value)} placeholder="Sabor" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input type="date" value={fechaEntrega} onChange={(e) => setFechaEntrega(e.target.value)} className="px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} placeholder="Peso (kg)" inputMode="decimal" className="px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={precioKg} onChange={(e) => setPrecioKg(e.target.value)} placeholder="Precio por kg" inputMode="decimal" className="px-3 py-2 rounded-lg text-sm bg-black/5" />
          <label className="flex items-center gap-2 text-sm px-1">
            <input type="checkbox" checked={conTupper} onChange={(e) => setConTupper(e.target.checked)} /> Lleva tupper
          </label>
          {conTupper && (
            <input value={precioTupper} onChange={(e) => setPrecioTupper(e.target.value)} placeholder="Cargo tupper" inputMode="decimal" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          )}
          <input value={notaTorta} onChange={(e) => setNotaTorta(e.target.value)} placeholder="Detalle / decoración (opcional)" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={adelanto} onChange={(e) => setAdelanto(e.target.value)} placeholder="Adelanto pagado (opcional)" inputMode="decimal" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          {totalNuevo > 0 && (
            <div className="col-span-2 text-xs px-3 py-2 rounded-lg bg-black/5">
              Total: <b>{fmtMoneda(totalNuevo)}</b>
              {Number(adelanto) > 0 && <> · Adelanto: {fmtMoneda(Number(adelanto))} · Saldo: <b>{fmtMoneda(totalNuevo - Number(adelanto))}</b></>}
            </div>
          )}
        </div>
        <button
          onClick={() => {
            if (!cliente.trim() || !sabor.trim()) return;
            agregarTorta({ fecha: fechaEntrega, cliente, sabor, pesoKg, precioKg, tupper: conTupper, precioTupper, nota: notaTorta.trim(), adelanto });
            setCliente(""); setSabor(""); setPesoKg(""); setPrecioKg(""); setConTupper(false); setPrecioTupper(""); setAdelanto(""); setNotaTorta("");
          }}
          className="mt-3 w-full py-2 rounded-lg text-sm font-semibold"
          style={{ background: PALETTE.vino, color: PALETTE.chalk }}
        >
          Agregar pedido
        </button>
      </Card>

      <SolicitudesTorta solicitudes={solicitudes || []} tortas={tortas} catalogo={catalogo} aceptar={aceptarSolicitud} marcar={marcarSolicitud} refrescar={refrescarSolicitudes} />
      <CatalogoTortas catalogo={catalogo} onGuardar={guardarCatalogo} tortas={tortas} />

      <Card>
        <div className="text-sm font-semibold mb-2">Historial por cliente</div>
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre de cliente…"
          className="w-full px-3 py-2 rounded-lg text-sm bg-black/5"
        />
        {busqueda.trim() && (
          <div className="text-xs mt-2 opacity-70">
            {tortasFiltradas.length} pedido{tortasFiltradas.length === 1 ? "" : "s"} · {fmtMoneda(totalHistorialBusqueda)} pagado en total
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-semibold">
            {busqueda.trim() ? `Pedidos de "${busqueda.trim()}"` : `Pedidos (${tortas.length})`}
          </div>
          {!busqueda.trim() && (
            <span className="text-xs px-2 py-1 rounded-full" style={{ background: `${PALETTE.mostaza}33`, color: "#5A4109" }}>
              Pendientes: {totalPendientes}
            </span>
          )}
        </div>
        <div className="space-y-2">
          {tortasFiltradas.map((t) => {
            const ad = adelantoDe(t);
            const tot = calcTotal(t);
            const abiertoAhora = abierto === t.id;
            const saldoCl = saldoDeCliente(cargos, pagos, t.cliente);
            const tel = ((clientesExtra || {})[claveCliente(t.cliente)] || {}).telefono || "";
            const msg = intentar(() => construirMensajeTorta(t, tot, ad, saldoCl), `📋 *Extracto — ${t.cliente}*\nTorta: ${fmtMoneda(tot)}`);
            return (
              <div key={t.id} className="py-2 border-b border-black/5 last:border-0">
                <div className="flex items-center justify-between gap-2">
                  <button className="text-left min-w-0 flex-1" onClick={() => setAbierto(abiertoAhora ? null : t.id)}>
                    <div className="text-sm font-medium truncate underline decoration-dotted">{t.cliente} — {t.sabor}</div>
                    <div className="text-xs opacity-60">
                      {fmtFecha(t.fecha)} · {t.pesoKg || 0}kg{t.tupper ? " + tupper" : ""} ·{" "}
                      <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{fmtMoneda(tot)}</span>
                    </div>
                    {t.nota && <div className="text-xs opacity-60">{t.nota}</div>}
                    {ad > 0 && (
                      <div className="text-xs" style={{ color: "#2E6B3E" }}>
                        Adelanto {fmtMoneda(ad)} · Resta <b>{fmtMoneda(Math.max(0, tot - ad))}</b>
                      </div>
                    )}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => toggleEntregado(t.id)}
                      className="text-xs px-2 py-1 rounded-full"
                      style={{ background: t.entregado ? "#0000000D" : PALETTE.mostaza, color: t.entregado ? PALETTE.cardText : "#2A1B05" }}
                    >
                      {t.entregado ? "Entregado" : "Marcar entregado"}
                    </button>
                    {confirmarBorrar === t.id ? (
                      <span className="text-xs flex items-center gap-1">
                        ¿Borrar?
                        <button onClick={() => { quitarTorta(t.id); setConfirmarBorrar(null); }} className="underline font-semibold" style={{ color: PALETTE.vino }}>Sí</button>
                        <button onClick={() => setConfirmarBorrar(null)} className="underline opacity-70">No</button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirmarBorrar(t.id)}><Trash2 size={15} style={{ color: PALETTE.vino }} /></button>
                    )}
                  </div>
                </div>
                {abiertoAhora && editando === t.id && (
                  <EditorTorta t={t} onGuardar={async (d) => { await editarTorta(t.id, d); setEditando(null); }} onCancelar={() => setEditando(null)} />
                )}
                {abiertoAhora && editando !== t.id && (
                  <div className="mt-2 p-3 rounded-xl bg-black/5 space-y-1 text-xs">
                    <div><b>Cliente:</b> {t.cliente}{tel ? ` · ${tel}` : " · sin teléfono cargado (se agrega en Clientes)"}</div>
                    <div className="capitalize"><b>Entrega:</b> {fmtFecha(t.fecha)}</div>
                    <div><b>Torta:</b> {t.sabor}</div>
                    <div><b>Peso:</b> {t.pesoKg || 0} kg{t.precioKg ? ` a ${fmtMoneda(t.precioKg)} por kg` : ""}{t.tupper ? ` + tupper ${fmtMoneda(t.precioTupper || 0)}` : ""}</div>
                    {t.nota ? <div><b>Detalle:</b> {t.nota}</div> : null}
                    <div><b>Total:</b> {fmtMoneda(tot)}</div>
                    <div><b>Adelanto:</b> {fmtMoneda(ad)} · <b>Resta de esta torta:</b> {fmtMoneda(Math.max(0, tot - ad))}</div>
                    <div><b>Saldo total del cliente:</b> {saldoCl > 0 ? `Debe ${fmtMoneda(saldoCl)}` : saldoCl < 0 ? `A favor ${fmtMoneda(-saldoCl)}` : "Al día"}</div>
                    <div><b>Estado:</b> {t.entregado ? "Entregado" : "Pendiente"}</div>
                    <FacturaMini nombre={t.cliente} extra={(clientesExtra || {})[claveCliente(t.cliente)] || {}} onGuardar={(patch) => guardarClienteExtra(claveCliente(t.cliente), { nombre: ((clientesExtra || {})[claveCliente(t.cliente)] || {}).nombre || t.cliente, ...patch })} />
                    <div className="pt-2 flex flex-wrap gap-2">
                      <button onClick={() => setEditando(t.id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-black/10"><Pencil size={13} /> Editar pedido</button>
                      <a href={waLink(tel, msg)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk }}>
                        <MessageCircle size={13} /> Enviar extracto
                      </a>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {tortasFiltradas.length === 0 && (
            <div className="text-sm opacity-60">
              {busqueda.trim() ? "No hay pedidos de ese cliente." : "Sin pedidos todavía."}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function saboresSuma(texto) {
  let n = 0;
  let ok = false;
  String(texto || "").split(",").forEach((parte) => {
    const m = parte.trim().match(/^(\d+)\s+\S/);
    if (m) { n += Number(m[1]); ok = true; }
  });
  return ok ? n : null;
}

function textoFactura(extra) {
  return [
    extra.razonSocial ? `Razón social: ${extra.razonSocial}` : "",
    extra.ruc ? `RUC / CI: ${extra.ruc}` : "",
    extra.direccion ? `Dirección: ${extra.direccion}` : "",
    extra.emailFactura ? `Email: ${extra.emailFactura}` : "",
  ].filter(Boolean).join("\n");
}

// Datos para facturar (razón social, RUC, dirección). Se guardan en la ficha del cliente.
function FacturaMini({ extra, onGuardar }) {
  const [abierto, setAbierto] = useState(false);
  const [razonSocial, setRazonSocial] = useState(extra.razonSocial || "");
  const [ruc, setRuc] = useState(extra.ruc || "");
  const [direccion, setDireccion] = useState(extra.direccion || "");
  const [emailFactura, setEmailFactura] = useState(extra.emailFactura || "");
  const [msg, setMsg] = useState("");
  const tiene = !!(extra.razonSocial || extra.ruc);
  const aviso = (t) => { setMsg(t); setTimeout(() => setMsg(""), 2000); };
  return (
    <div className="pt-1">
      <button onClick={() => setAbierto(!abierto)} className="text-xs underline">
        🧾 Datos de factura{tiene ? `: ${extra.razonSocial || ""}${extra.ruc ? ` · RUC ${extra.ruc}` : ""}` : " (sin cargar)"} {abierto ? "▲" : "▼"}
      </button>
      {abierto && (
        <div className="mt-2 space-y-2">
          <input value={razonSocial} onChange={(e) => setRazonSocial(e.target.value)} placeholder="Nombre o razón social" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
          <input value={ruc} onChange={(e) => setRuc(e.target.value)} placeholder="RUC o cédula (ej: 1234567-8)" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
          <input value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Dirección (opcional)" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
          <input value={emailFactura} onChange={(e) => setEmailFactura(e.target.value)} placeholder="Email para enviar la factura (opcional)" inputMode="email" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
          <div className="flex gap-2">
            <button
              onClick={async () => { await onGuardar({ razonSocial: razonSocial.trim(), ruc: ruc.trim(), direccion: direccion.trim(), emailFactura: emailFactura.trim() }); aviso("Guardado ✓"); }}
              className="flex-1 py-2 rounded-lg text-xs font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk }}
            >{msg === "Guardado ✓" ? msg : "Guardar datos"}</button>
            <button
              onClick={async () => {
                const t = textoFactura({ razonSocial, ruc, direccion, emailFactura });
                try { await navigator.clipboard.writeText(t); aviso("Copiado ✓"); } catch (e) { aviso("No se pudo copiar"); }
              }}
              className="px-3 py-2 rounded-lg text-xs bg-black/10"
            >{msg === "Copiado ✓" || msg === "No se pudo copiar" ? msg : "Copiar para facturar"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function EditorTrabajo({ t, onGuardar, onCancelar }) {
  const esPizza = t.tipo === "pinzas";
  const [cliente, setCliente] = useState(t.cliente || "");
  const [fecha, setFecha] = useState(t.fecha || todayISO());
  const [detalle, setDetalle] = useState(t.detalle || "");
  const [cantidad, setCantidad] = useState(t.cantidad ? String(t.cantidad) : "");
  const [precioUnidad, setPrecioUnidad] = useState(t.precioUnidad ? String(t.precioUnidad) : "");
  const [sabores, setSabores] = useState(t.sabores || "");
  const [precio, setPrecio] = useState(t.precio ? String(t.precio) : "");
  const [guardando, setGuardando] = useState(false);
  const suma = esPizza ? saboresSuma(sabores) : null;
  const total = esPizza && Number(precioUnidad) > 0 && Number(cantidad) > 0 ? Number(precioUnidad) * Number(cantidad) : Number(precio) || 0;
  return (
    <div className="mt-2 p-3 rounded-xl bg-black/5 space-y-2 text-xs">
      <div className="font-semibold text-sm">Editar pedido</div>
      <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Cliente" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      {esPizza && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <input value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="Cantidad de pizzas" inputMode="numeric" className="px-3 py-2 rounded-lg text-sm bg-white/60" />
            <input value={precioUnidad} onChange={(e) => setPrecioUnidad(e.target.value)} placeholder="Precio por pizza" inputMode="decimal" className="px-3 py-2 rounded-lg text-sm bg-white/60" />
          </div>
          <textarea value={sabores} onChange={(e) => setSabores(e.target.value)} rows={2} placeholder="Sabores (ej: 5 Mozzarella, 5 Calabresa)" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
          {suma !== null && (
            <div className="flex items-center justify-between gap-2">
              <span>Los sabores suman <b>{suma}</b> pizzas{Number(cantidad) !== suma ? " (la cantidad dice " + (cantidad || 0) + ")" : " ✓"}</span>
              {Number(cantidad) !== suma && <button onClick={() => setCantidad(String(suma))} className="underline shrink-0">Usar {suma}</button>}
            </div>
          )}
        </>
      )}
      <input value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder={esPizza ? "Precio total cerrado (si no usás precio por pizza)" : "Precio acordado"} inputMode="decimal" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      <input value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Detalle (lugar, horario, etc.)" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      <div>Total: <b>{fmtMoneda(total)}</b></div>
      <div className="opacity-70">El adelanto ya pagado no cambia acá: si hay que corregirlo, se hace en Cuentas → historial de pagos.</div>
      <div className="flex gap-2">
        <button
          disabled={guardando || !cliente.trim()}
          onClick={async () => { setGuardando(true); await onGuardar({ cliente, fecha, detalle, cantidad, precioUnidad, sabores, precio }); setGuardando(false); }}
          className="flex-1 py-2 rounded-lg text-sm font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk, opacity: guardando || !cliente.trim() ? 0.5 : 1 }}
        >{guardando ? "Guardando…" : "Guardar cambios"}</button>
        <button onClick={onCancelar} className="px-3 py-2 rounded-lg text-sm bg-black/10">Cancelar</button>
      </div>
    </div>
  );
}

function EditorTorta({ t, onGuardar, onCancelar }) {
  const [cliente, setCliente] = useState(t.cliente || "");
  const [fecha, setFecha] = useState(t.fecha || todayISO());
  const [sabor, setSabor] = useState(t.sabor || "");
  const [pesoKg, setPesoKg] = useState(t.pesoKg ? String(t.pesoKg) : "");
  const [precioKg, setPrecioKg] = useState(t.precioKg ? String(t.precioKg) : "");
  const [tupper, setTupper] = useState(!!t.tupper);
  const [precioTupper, setPrecioTupper] = useState(t.precioTupper ? String(t.precioTupper) : "");
  const [nota, setNota] = useState(t.nota || "");
  const [guardando, setGuardando] = useState(false);
  const total = (Number(pesoKg) || 0) * (Number(precioKg) || 0) + (tupper ? Number(precioTupper) || 0 : 0);
  return (
    <div className="mt-2 p-3 rounded-xl bg-black/5 space-y-2 text-xs">
      <div className="font-semibold text-sm">Editar pedido</div>
      <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Cliente" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      <input value={sabor} onChange={(e) => setSabor(e.target.value)} placeholder="Sabor (masa / relleno)" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      <div className="grid grid-cols-2 gap-2">
        <input value={pesoKg} onChange={(e) => setPesoKg(e.target.value)} placeholder="Peso (kg)" inputMode="decimal" className="px-3 py-2 rounded-lg text-sm bg-white/60" />
        <input value={precioKg} onChange={(e) => setPrecioKg(e.target.value)} placeholder="Precio por kg" inputMode="decimal" className="px-3 py-2 rounded-lg text-sm bg-white/60" />
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tupper} onChange={(e) => setTupper(e.target.checked)} /> Lleva tupper</label>
      {tupper && <input value={precioTupper} onChange={(e) => setPrecioTupper(e.target.value)} placeholder="Cargo tupper" inputMode="decimal" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />}
      <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Detalle / decoración" className="w-full px-3 py-2 rounded-lg text-sm bg-white/60" />
      <div>Total: <b>{fmtMoneda(total)}</b></div>
      <div className="opacity-70">El adelanto ya pagado no cambia acá: si hay que corregirlo, se hace en Cuentas → historial de pagos.</div>
      <div className="flex gap-2">
        <button
          disabled={guardando || !cliente.trim() || !sabor.trim()}
          onClick={async () => { setGuardando(true); await onGuardar({ cliente, fecha, sabor, pesoKg, precioKg, tupper, precioTupper, nota }); setGuardando(false); }}
          className="flex-1 py-2 rounded-lg text-sm font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk, opacity: guardando || !cliente.trim() || !sabor.trim() ? 0.5 : 1 }}
        >{guardando ? "Guardando…" : "Guardar cambios"}</button>
        <button onClick={onCancelar} className="px-3 py-2 rounded-lg text-sm bg-black/10">Cancelar</button>
      </div>
    </div>
  );
}

function saldoDeCliente(cargos, pagos, nombre) {
  const k = claveCliente(nombre);
  const c = (cargos || []).filter((x) => x.cliente && claveCliente(x.cliente) === k).reduce((a, x) => a + x.monto, 0);
  const p = (pagos || []).filter((x) => x.cliente && claveCliente(x.cliente) === k).reduce((a, x) => a + x.monto, 0);
  return c - p;
}
function construirMensajeTorta(t, total, adelanto, saldoCliente) {
  let msg = `📋 *Extracto — ${t.cliente}*\nTorta ${t.sabor} · entrega ${fmtFecha(t.fecha)}\n${t.pesoKg || 0} kg`;
  if (t.nota) msg += `\n${t.nota}`;
  const resta = Math.max(0, total - adelanto);
  msg += `\n\nTotal: ${fmtMoneda(total)}\n`;
  if (adelanto > 0) msg += `Adelanto: ${fmtMoneda(adelanto)}\n`;
  msg += `Resta de esta torta: *${fmtMoneda(resta)}*`;
  if (saldoCliente > resta) msg += `\nSaldo total pendiente: *${fmtMoneda(saldoCliente)}*`;
  return msg;
}
const CATALOGO_TORTAS_POR_DEFECTO = {
  masas: [{ id: "m1", nombre: "Vainilla" }, { id: "m2", nombre: "Chocolate" }],
  rellenos: [{ id: "r1", nombre: "Dulce de leche" }, { id: "r2", nombre: "Crema" }],
  colores: [{ id: "c1", nombre: "Blanco" }, { id: "c2", nombre: "Rosa" }, { id: "c3", nombre: "Celeste" }],
  precioKg: 0, precio1kg: 0, minimoKg: 2, capacidadDia: 3, anticipacion: 3, whatsapp: "", bloqueadas: [],
};

function ListaEditable({ titulo, lista, onChange }) {
  const [nuevo, setNuevo] = useState("");
  return (
    <div>
      <div className="text-xs font-semibold mb-1">{titulo}</div>
      {lista.map((o, i) => (
        <div key={o.id} className="flex items-center gap-2 mb-1">
          <input value={o.nombre} onChange={(e) => onChange(lista.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <button onClick={() => onChange(lista.filter((_, j) => j !== i))}><Trash2 size={15} style={{ color: PALETTE.vino }} /></button>
        </div>
      ))}
      <div className="flex gap-2">
        <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Agregar…" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
        <button
          onClick={() => { if (!nuevo.trim()) return; onChange([...lista, { id: uid(), nombre: nuevo.trim() }]); setNuevo(""); }}
          className="px-3 py-2 rounded-lg" style={{ background: PALETTE.vino, color: PALETTE.chalk }}
        ><Plus size={16} /></button>
      </div>
    </div>
  );
}

// Masas con su propio precio por kg (y opcionalmente su precio de 1 kg). Si se dejan vacíos, vale el precio general.
function MasasEditable({ lista, onChange }) {
  const [nuevo, setNuevo] = useState("");
  const cambiar = (i, campo, valor) => onChange(lista.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)));
  const soloNumero = (v) => Number(String(v).replace(/\D/g, "")) || 0;
  return (
    <div>
      <div className="text-xs font-semibold mb-1">Masas y su precio</div>
      {lista.map((o, i) => (
        <div key={o.id} className="mb-2 p-2 rounded-lg bg-black/5">
          <div className="flex items-center gap-2 mb-1">
            <input value={o.nombre} onChange={(e) => cambiar(i, "nombre", e.target.value)} className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-white/60" />
            <button onClick={() => onChange(lista.filter((_, j) => j !== i))}><Trash2 size={15} style={{ color: PALETTE.vino }} /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input value={o.precioKg || ""} onChange={(e) => cambiar(i, "precioKg", soloNumero(e.target.value))} placeholder="Gs. por kg" inputMode="numeric" className="px-3 py-2 rounded-lg text-sm bg-white/60" />
            <input value={o.precio1kg || ""} onChange={(e) => cambiar(i, "precio1kg", soloNumero(e.target.value))} placeholder="Gs. por 1 kg (opcional)" inputMode="numeric" className="px-3 py-2 rounded-lg text-sm bg-white/60" />
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Agregar masa…" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
        <button
          onClick={() => { if (!nuevo.trim()) return; onChange([...lista, { id: uid(), nombre: nuevo.trim() }]); setNuevo(""); }}
          className="px-3 py-2 rounded-lg" style={{ background: PALETTE.vino, color: PALETTE.chalk }}
        ><Plus size={16} /></button>
      </div>
      <div className="text-[10px] opacity-60 mt-1">Si una masa no tiene precio, se usa el «Precio por kg» general de más abajo.</div>
    </div>
  );
}

function CatalogoTortas({ catalogo, onGuardar, tortas }) {
  const [abierto, setAbierto] = useState(false);
  const [draft, setDraft] = useState(catalogo || CATALOGO_TORTAS_POR_DEFECTO);
  const [bloqueoFecha, setBloqueoFecha] = useState("");
  const [bloqueoMotivo, setBloqueoMotivo] = useState("");
  const [guardado, setGuardado] = useState(false);
  const [tel, setTel] = useState("");
  useEffect(() => { if (catalogo) setDraft(catalogo); }, [catalogo]);

  const link = `${window.location.origin}/?pedido=torta`;
  const mensaje = `🎂 *Tortas Serafini*\nArmá tu torta: mirá la agenda libre, elegí masa, relleno, color y peso, y mandá tu solicitud 👇\n${link}`;
  const ocupadasProx = calcularOcupadas(tortas, draft).filter((f) => f >= todayISO()).slice(0, 8);
  const num = (k) => (e) => setDraft((d) => ({ ...d, [k]: Number(String(e.target.value).replace(/\D/g, "")) || 0 }));

  return (
    <Card>
      <button onClick={() => setAbierto(!abierto)} className="w-full flex items-center justify-between">
        <div className="text-left">
          <div className="text-sm font-semibold">Link de tortas: opciones, precios y agenda</div>
          <div className="text-xs opacity-60">{catalogo ? "Publicado: la gente ya puede pedir con el link." : "Todavía no publicado: cargá los precios y tocá «Guardar y publicar»."}</div>
        </div>
        <span className="text-xs underline shrink-0 ml-2">{abierto ? "Cerrar" : "Abrir"}</span>
      </button>
      {abierto && (
        <div className="mt-3 space-y-4">
          <MasasEditable lista={draft.masas || []} onChange={(l) => setDraft((d) => ({ ...d, masas: l }))} />
          <ListaEditable titulo="Rellenos" lista={draft.rellenos || []} onChange={(l) => setDraft((d) => ({ ...d, rellenos: l }))} />
          <ListaEditable titulo="Colores del decorado" lista={draft.colores || []} onChange={(l) => setDraft((d) => ({ ...d, colores: l }))} />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-xs font-semibold mb-1">Precio por kg general (si la masa no tiene el suyo)</div>
              <input value={draft.precioKg || ""} onChange={num("precioKg")} placeholder="Gs." inputMode="numeric" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Precio de 1 kg general (especial)</div>
              <input value={draft.precio1kg || ""} onChange={num("precio1kg")} placeholder="Vacío = no se vende 1 kg" inputMode="numeric" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Mínimo (kg)</div>
              <input value={draft.minimoKg || ""} onChange={num("minimoKg")} placeholder="2" inputMode="numeric" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Tortas por día</div>
              <select value={draft.capacidadDia} onChange={(e) => setDraft((d) => ({ ...d, capacidadDia: Number(e.target.value) }))} className="w-full px-2 py-2 rounded-lg text-sm bg-black/5">
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Aviso previo (días)</div>
              <input value={draft.anticipacion === 0 ? "0" : draft.anticipacion || ""} onChange={num("anticipacion")} inputMode="numeric" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Tu WhatsApp (botón del link)</div>
              <input value={draft.whatsapp || ""} onChange={(e) => setDraft((d) => ({ ...d, whatsapp: e.target.value }))} placeholder="0981…" inputMode="tel" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold mb-1">Bloquear una fecha</div>
            {(draft.bloqueadas || []).map((b, i) => (
              <div key={i} className="flex items-center justify-between text-xs py-1 border-b border-black/5">
                <span>🚫 {fmtFecha(b.fecha)}{b.motivo ? ` — ${b.motivo}` : ""}</span>
                <button onClick={() => setDraft((d) => ({ ...d, bloqueadas: d.bloqueadas.filter((_, j) => j !== i) }))}><Trash2 size={13} style={{ color: PALETTE.vino }} /></button>
              </div>
            ))}
            <div className="flex gap-2 mt-1">
              <input type="date" value={bloqueoFecha} onChange={(e) => setBloqueoFecha(e.target.value)} className="px-2 py-2 rounded-lg text-sm bg-black/5" />
              <input value={bloqueoMotivo} onChange={(e) => setBloqueoMotivo(e.target.value)} placeholder="Motivo (opcional)" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
              <button
                onClick={() => { if (!bloqueoFecha) return; setDraft((d) => ({ ...d, bloqueadas: [...(d.bloqueadas || []), { fecha: bloqueoFecha, motivo: bloqueoMotivo.trim() }] })); setBloqueoFecha(""); setBloqueoMotivo(""); }}
                className="px-3 py-2 rounded-lg" style={{ background: PALETTE.vino, color: PALETTE.chalk }}
              ><Plus size={16} /></button>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold mb-1">Próximas fechas ocupadas</div>
            {ocupadasProx.length === 0 && <div className="text-xs opacity-60">Ninguna: toda la agenda está libre.</div>}
            <div className="text-xs opacity-80 space-y-0.5">{ocupadasProx.map((f) => <div key={f} className="capitalize">• {fmtFecha(f)}</div>)}</div>
            <div className="text-[10px] opacity-60 mt-1">Se actualiza sola con las tortas cargadas. Quien use el link solo ve «ocupado».</div>
          </div>
          <button
            onClick={async () => { await onGuardar(draft); setGuardado(true); setTimeout(() => setGuardado(false), 2000); }}
            className="w-full py-2 rounded-lg text-sm font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk }}
          >{guardado ? "Publicado ✓" : "Guardar y publicar"}</button>
          <div className="p-3 rounded-xl" style={{ background: `${PALETTE.mostaza}33` }}>
            <div className="text-xs font-semibold mb-1">Enviar el link de tortas</div>
            <div className="text-xs whitespace-pre-wrap mb-2 opacity-80" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{mensaje}</div>
            <div className="flex gap-2">
              <input value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Teléfono (opcional)" inputMode="tel" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
              <a href={waLink(tel, mensaje)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk }}>
                <MessageCircle size={15} /> Enviar
              </a>
            </div>
            <div className="text-[10px] opacity-60 mt-1">Sin teléfono, WhatsApp te deja elegir el contacto.</div>
          </div>
        </div>
      )}
    </Card>
  );
}

function SolicitudesTorta({ solicitudes, tortas, catalogo, aceptar, marcar, refrescar }) {
  const [trabajando, setTrabajando] = useState(null);
  const pendientes = solicitudes.filter((x) => x.tipo === "torta" && x.estado === "pendiente").sort((a, b) => (a.enviado < b.enviado ? -1 : 1));
  const cap = Number(catalogo && catalogo.capacidadDia) || 1;
  return (
    <Card>
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm font-semibold">
          Solicitudes de tortas {pendientes.length > 0 && <span style={{ color: PALETTE.vino }}>({pendientes.length} por revisar)</span>}
        </div>
        <button onClick={refrescar} className="text-xs underline opacity-70">Actualizar</button>
      </div>
      {pendientes.length === 0 && <div className="text-xs opacity-60">No hay solicitudes nuevas. Llegan desde el link de tortas.</div>}
      <div className="space-y-3">
        {pendientes.map((sol) => {
          const choque = tortas.filter((t) => t.fecha === sol.fecha).length >= cap;
          const nom = (sol.nombre || "").split(" ")[0];
          const msgOk = `¡Hola ${nom}! 🎂 Recibí tu pedido de torta de ${sol.pesoKg} kg para el ${fmtFecha(sol.fecha)}. ¡Te confirmo la fecha! Cualquier ajuste me avisás por acá.`;
          const msgOtra = `¡Hola ${nom}! Gracias por tu pedido de torta. Para el ${fmtFecha(sol.fecha)} ya no tengo lugar 😔 ¿Te sirve otra fecha?`;
          return (
            <div key={sol.key} className="p-3 rounded-xl bg-black/5">
              <div className="text-sm font-medium">{sol.nombre}{sol.telefono ? <span className="text-xs opacity-60"> · {sol.telefono}</span> : <span className="text-xs opacity-60"> · sin WhatsApp</span>}</div>
              <div className="text-xs capitalize opacity-80">{fmtFecha(sol.fecha)}</div>
              <div className="text-xs mt-1">{[sol.masa && `Masa: ${sol.masa}`, sol.relleno && `Relleno: ${sol.relleno}`, sol.color && `Color: ${sol.color}`].filter(Boolean).join(" · ")}</div>
              <div className="text-xs mt-1">{sol.pesoKg} kg · <b>{fmtMoneda(sol.total || 0)}</b></div>
              {sol.nota && <div className="text-xs mt-1 opacity-80">«{sol.nota}»</div>}
              {choque && <div className="text-xs mt-1 font-semibold" style={{ color: PALETTE.vino }}>⚠ Esa fecha ya llegó al límite de tortas.</div>}
              <div className="flex flex-wrap gap-2 mt-2">
                <button
                  onClick={async () => { setTrabajando(sol.key); await aceptar(sol); setTrabajando(null); }}
                  disabled={trabajando === sol.key}
                  className="px-3 py-2 rounded-lg text-xs font-semibold"
                  style={{ background: PALETTE.vino, color: PALETTE.chalk, opacity: trabajando === sol.key ? 0.5 : 1 }}
                >{trabajando === sol.key ? "Agendando…" : "Aceptar y agendar"}</button>
                <a href={waLink(sol.telefono, msgOk)} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-lg text-xs bg-black/10">Confirmar por WhatsApp</a>
                <a href={waLink(sol.telefono, msgOtra)} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-lg text-xs bg-black/10">Proponer otra fecha</a>
                <button onClick={() => marcar(sol.key, "descartada")} className="px-3 py-2 rounded-lg text-xs bg-black/10">Descartar</button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// Fechas ocupadas: días con tantos trabajos como la capacidad diaria, más las fechas bloqueadas a mano.
function calcularOcupadas(trabajos, catalogo) {
  const cap = Number(catalogo && catalogo.capacidadDia) || 1;
  const conteo = {};
  trabajos.forEach((t) => {
    if (t.fecha) conteo[t.fecha] = (conteo[t.fecha] || 0) + 1;
  });
  const ocupadas = Object.entries(conteo).filter(([, n]) => n >= cap).map(([f]) => f);
  ((catalogo && catalogo.bloqueadas) || []).forEach((b) => {
    if (b.fecha && !ocupadas.includes(b.fecha)) ocupadas.push(b.fecha);
  });
  return ocupadas.sort();
}
function construirMensajeTrabajo(t, adelanto, saldoCliente) {
  let msg = `📋 *Extracto — ${t.cliente}*\n${TIPOS_TRABAJO[t.tipo] || "Trabajo"} · ${fmtFecha(t.fecha)}\n`;
  if (t.tipo === "pinzas" && (t.cantidad || t.sabores)) {
    msg += `${t.cantidad ? `${t.cantidad} pizzas` : ""}${t.sabores ? ` (${t.sabores})` : ""}\n`;
  } else if (t.detalle) {
    msg += `${t.detalle}\n`;
  }
  const resta = Math.max(0, (t.precio || 0) - adelanto);
  msg += `\nPrecio: ${fmtMoneda(t.precio || 0)}\n`;
  if (adelanto > 0) msg += `Adelanto: ${fmtMoneda(adelanto)}\n`;
  msg += `Resta de este trabajo: *${fmtMoneda(resta)}*`;
  if (saldoCliente > resta) msg += `\nSaldo total pendiente: *${fmtMoneda(saldoCliente)}*`;
  return msg;
}
const CATALOGO_POR_DEFECTO = {
  sabores: [
    { id: "s1", nombre: "Mozzarella", precio: 0 },
    { id: "s2", nombre: "4 quesos", precio: 0 },
    { id: "s3", nombre: "Pollo catupiry", precio: 0 },
    { id: "s4", nombre: "Calabresa", precio: 0 },
  ],
  capacidadDia: 1,
  anticipacion: 3,
  minimo: 0,
  bloqueadas: [],
};

function CatalogoPizza({ catalogo, onGuardar, trabajos }) {
  const [abierto, setAbierto] = useState(false);
  const [draft, setDraft] = useState(catalogo || CATALOGO_POR_DEFECTO);
  const [nuevoSabor, setNuevoSabor] = useState("");
  const [bloqueoFecha, setBloqueoFecha] = useState("");
  const [bloqueoMotivo, setBloqueoMotivo] = useState("");
  const [guardado, setGuardado] = useState(false);
  const [tel, setTel] = useState("");
  useEffect(() => { if (catalogo) setDraft(catalogo); }, [catalogo]);

  const link = `${window.location.origin}/?pedido=pizza`;
  const mensaje = `🍕 *Pizza napolitana Serafini*\nArmá tu pedido para tu evento: mirá la agenda libre, elegí los sabores y mandá tu solicitud 👇\n${link}`;
  const cambiarSabor = (i, campo, valor) =>
    setDraft((d) => ({ ...d, sabores: d.sabores.map((x, j) => (j === i ? { ...x, [campo]: campo === "precio" ? Number(valor) || 0 : valor } : x)) }));
  const ocupadasProx = calcularOcupadas(trabajos, draft).filter((f) => f >= todayISO()).slice(0, 8);

  return (
    <Card>
      <button onClick={() => setAbierto(!abierto)} className="w-full flex items-center justify-between">
        <div className="text-left">
          <div className="text-sm font-semibold">Link de pizzas: sabores, precios y agenda</div>
          <div className="text-xs opacity-60">{catalogo ? "Publicado: la gente ya puede pedir con el link." : "Todavía no publicado: cargá los precios y tocá «Guardar y publicar»."}</div>
        </div>
        <span className="text-xs underline shrink-0 ml-2">{abierto ? "Cerrar" : "Abrir"}</span>
      </button>

      {abierto && (
        <div className="mt-3 space-y-4">
          <div>
            <div className="text-xs font-semibold mb-1">Sabores y precios (por pizza)</div>
            {draft.sabores.map((sb, i) => (
              <div key={sb.id} className="flex items-center gap-2 mb-1">
                <input value={sb.nombre} onChange={(e) => cambiarSabor(i, "nombre", e.target.value)} className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
                <input value={sb.precio === 0 ? "" : sb.precio} onChange={(e) => cambiarSabor(i, "precio", e.target.value)} placeholder="Precio" inputMode="decimal" className="w-24 px-3 py-2 rounded-lg text-sm bg-black/5" />
                <button onClick={() => setDraft((d) => ({ ...d, sabores: d.sabores.filter((_, j) => j !== i) }))}><Trash2 size={15} style={{ color: PALETTE.vino }} /></button>
              </div>
            ))}
            <div className="flex gap-2 mt-1">
              <input value={nuevoSabor} onChange={(e) => setNuevoSabor(e.target.value)} placeholder="Nuevo sabor" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
              <button
                onClick={() => {
                  if (!nuevoSabor.trim()) return;
                  setDraft((d) => ({ ...d, sabores: [...d.sabores, { id: uid(), nombre: nuevoSabor.trim(), precio: 0 }] }));
                  setNuevoSabor("");
                }}
                className="px-3 py-2 rounded-lg"
                style={{ background: PALETTE.vino, color: PALETTE.chalk }}
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="text-[10px] opacity-60 mt-1">Un sabor sin precio aparece como «Precio a consultar».</div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <div className="text-xs font-semibold mb-1">Eventos por día</div>
              <select value={draft.capacidadDia} onChange={(e) => setDraft((d) => ({ ...d, capacidadDia: Number(e.target.value) }))} className="w-full px-2 py-2 rounded-lg text-sm bg-black/5">
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Aviso previo (días)</div>
              <input value={draft.anticipacion} onChange={(e) => setDraft((d) => ({ ...d, anticipacion: Number(e.target.value) || 0 }))} inputMode="numeric" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
            </div>
            <div>
              <div className="text-xs font-semibold mb-1">Mínimo de pizzas</div>
              <input value={draft.minimo || ""} onChange={(e) => setDraft((d) => ({ ...d, minimo: Number(e.target.value) || 0 }))} placeholder="0" inputMode="numeric" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold mb-1">Bloquear una fecha (vacaciones, otro compromiso…)</div>
            {(draft.bloqueadas || []).map((b, i) => (
              <div key={i} className="flex items-center justify-between text-xs py-1 border-b border-black/5">
                <span>🚫 {fmtFecha(b.fecha)}{b.motivo ? ` — ${b.motivo}` : ""}</span>
                <button onClick={() => setDraft((d) => ({ ...d, bloqueadas: d.bloqueadas.filter((_, j) => j !== i) }))}><Trash2 size={13} style={{ color: PALETTE.vino }} /></button>
              </div>
            ))}
            <div className="flex gap-2 mt-1">
              <input type="date" value={bloqueoFecha} onChange={(e) => setBloqueoFecha(e.target.value)} className="px-2 py-2 rounded-lg text-sm bg-black/5" />
              <input value={bloqueoMotivo} onChange={(e) => setBloqueoMotivo(e.target.value)} placeholder="Motivo (opcional)" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
              <button
                onClick={() => {
                  if (!bloqueoFecha) return;
                  setDraft((d) => ({ ...d, bloqueadas: [...(d.bloqueadas || []), { fecha: bloqueoFecha, motivo: bloqueoMotivo.trim() }] }));
                  setBloqueoFecha("");
                  setBloqueoMotivo("");
                }}
                className="px-3 py-2 rounded-lg"
                style={{ background: PALETTE.vino, color: PALETTE.chalk }}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold mb-1">Próximas fechas ocupadas</div>
            {ocupadasProx.length === 0 && <div className="text-xs opacity-60">Ninguna: toda la agenda está libre.</div>}
            <div className="text-xs opacity-80 space-y-0.5">
              {ocupadasProx.map((f) => <div key={f} className="capitalize">• {fmtFecha(f)}</div>)}
            </div>
            <div className="text-[10px] opacity-60 mt-1">Se actualiza sola con los trabajos que cargás acá. Quien use el link solo ve «ocupado», nunca datos de otros clientes.</div>
          </div>

          <button
            onClick={async () => {
              await onGuardar(draft);
              setGuardado(true);
              setTimeout(() => setGuardado(false), 2000);
            }}
            className="w-full py-2 rounded-lg text-sm font-semibold"
            style={{ background: PALETTE.vino, color: PALETTE.chalk }}
          >
            {guardado ? "Publicado ✓" : "Guardar y publicar"}
          </button>

          <div className="p-3 rounded-xl" style={{ background: `${PALETTE.mostaza}33` }}>
            <div className="text-xs font-semibold mb-1">Enviar el link de pizzas</div>
            <div className="text-xs whitespace-pre-wrap mb-2 opacity-80" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{mensaje}</div>
            <div className="flex gap-2">
              <input value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Teléfono (opcional)" inputMode="tel" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
              <a href={waLink(tel, mensaje)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-semibold" style={{ background: PALETTE.vino, color: PALETTE.chalk }}>
                <MessageCircle size={15} /> Enviar
              </a>
            </div>
            <div className="text-[10px] opacity-60 mt-1">Sin teléfono, WhatsApp te deja elegir el contacto.</div>
          </div>
        </div>
      )}
    </Card>
  );
}

function SolicitudesPizza({ solicitudes, trabajos, catalogo, aceptar, marcar, refrescar }) {
  const [trabajando, setTrabajando] = useState(null);
  const pendientes = solicitudes.filter((x) => x.tipo === "pizza" && x.estado === "pendiente").sort((a, b) => (a.enviado < b.enviado ? -1 : 1));
  const cap = Number(catalogo && catalogo.capacidadDia) || 1;
  return (
    <Card>
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm font-semibold">
          Solicitudes de pizza {pendientes.length > 0 && <span style={{ color: PALETTE.vino }}>({pendientes.length} por revisar)</span>}
        </div>
        <button onClick={refrescar} className="text-xs underline opacity-70">Actualizar</button>
      </div>
      {pendientes.length === 0 && <div className="text-xs opacity-60">No hay solicitudes nuevas. Llegan desde el link de pizzas.</div>}
      <div className="space-y-3">
        {pendientes.map((sol) => {
          const ocupados = trabajos.filter((t) => t.fecha === sol.fecha).length;
          const choque = ocupados >= cap;
          const msgOk = `¡Hola ${(sol.nombre || "").split(" ")[0]}! 🍕 Recibí tu pedido de ${sol.totalPizzas} pizza${sol.totalPizzas === 1 ? "" : "s"} para el ${fmtFecha(sol.fecha)}. ¡Te confirmo la fecha! Cualquier ajuste me avisás por acá.`;
          const msgOtra = `¡Hola ${(sol.nombre || "").split(" ")[0]}! Gracias por tu pedido de pizzas. Para el ${fmtFecha(sol.fecha)} ya no tengo lugar 😔 ¿Te sirve otra fecha?`;
          return (
            <div key={sol.key} className="p-3 rounded-xl bg-black/5">
              <div className="text-sm font-medium">{sol.nombre}{sol.telefono ? <span className="text-xs opacity-60"> · {sol.telefono}</span> : <span className="text-xs opacity-60"> · sin WhatsApp</span>}</div>
              <div className="text-xs capitalize opacity-80">{fmtFecha(sol.fecha)}</div>
              <div className="text-xs mt-1">{(sol.items || []).map((i) => `${i.cantidad} ${i.nombre}`).join(", ")}</div>
              <div className="text-xs mt-1">{sol.totalPizzas} pizzas · <b>{fmtMoneda(sol.total || 0)}</b></div>
              {sol.nota && <div className="text-xs mt-1 opacity-80">«{sol.nota}»</div>}
              {choque && <div className="text-xs mt-1 font-semibold" style={{ color: PALETTE.vino }}>⚠ Esa fecha ya tiene un trabajo cargado.</div>}
              <div className="flex flex-wrap gap-2 mt-2">
                <button
                  onClick={async () => { setTrabajando(sol.key); await aceptar(sol); setTrabajando(null); }}
                  disabled={trabajando === sol.key}
                  className="px-3 py-2 rounded-lg text-xs font-semibold"
                  style={{ background: PALETTE.vino, color: PALETTE.chalk, opacity: trabajando === sol.key ? 0.5 : 1 }}
                >
                  {trabajando === sol.key ? "Agendando…" : "Aceptar y agendar"}
                </button>
                <a href={waLink(sol.telefono, msgOk)} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-lg text-xs bg-black/10">Confirmar por WhatsApp</a>
                <a href={waLink(sol.telefono, msgOtra)} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-lg text-xs bg-black/10">Proponer otra fecha</a>
                <button onClick={() => marcar(sol.key, "descartada")} className="px-3 py-2 rounded-lg text-xs bg-black/10">Descartar</button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function TabEventos({ trabajos, pagos, cargos, clientesExtra, catalogo, guardarCatalogo, solicitudes, refrescarSolicitudes, aceptarSolicitud, marcarSolicitud, agregarTrabajo, editarTrabajo, guardarClienteExtra, toggleRealizado, quitarTrabajo }) {
  const [editando, setEditando] = useState(null);
  const [tipo, setTipo] = useState("pinzas");
  const [cliente, setCliente] = useState("");
  const [fecha, setFecha] = useState(todayISO());
  const [detalle, setDetalle] = useState("");
  const [precio, setPrecio] = useState("");
  const [precioUnidad, setPrecioUnidad] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [sabores, setSabores] = useState("");
  const [adelanto, setAdelanto] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [confirmarBorrar, setConfirmarBorrar] = useState(null);

  const esPizza = tipo === "pinzas";
  const totalNuevo = esPizza && Number(precioUnidad) > 0 && Number(cantidad) > 0 ? Number(precioUnidad) * Number(cantidad) : Number(precio) || 0;
  const adelantoDe = (t) => (pagos || []).filter((p) => p.trabajoId === t.id).reduce((s, p) => s + p.monto, 0);
  const saldoCliente = (nombre) => {
    const k = claveCliente(nombre);
    const c = (cargos || []).filter((x) => x.cliente && claveCliente(x.cliente) === k).reduce((s, x) => s + x.monto, 0);
    const p = (pagos || []).filter((x) => x.cliente && claveCliente(x.cliente) === k).reduce((s, x) => s + x.monto, 0);
    return c - p;
  };
  const telefonoDe = (nombre) => ((clientesExtra || {})[claveCliente(nombre)] || {}).telefono || "";
  const pendientes = trabajos.filter((t) => !t.realizado).length;

  return (
    <div>
      <Card>
        <div className="text-sm font-semibold mb-3">Nuevo trabajo</div>
        <div className="flex gap-2 mb-2">
          {Object.entries(TIPOS_TRABAJO).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTipo(key)}
              className="flex-1 text-xs py-2 rounded-lg flex items-center justify-center gap-1"
              style={{ background: tipo === key ? PALETTE.vino : "#0000000D", color: tipo === key ? PALETTE.chalk : PALETTE.cardText }}
            >
              {key === "pinzas" ? <PartyPopper size={14} /> : <Sparkles size={14} />} {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Cliente" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="px-3 py-2 rounded-lg text-sm bg-black/5" />
          {esPizza ? (
            <>
              <input value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="Cantidad de pizzas llevadas" inputMode="numeric" className="px-3 py-2 rounded-lg text-sm bg-black/5" />
              <input value={precioUnidad} onChange={(e) => setPrecioUnidad(e.target.value)} placeholder="Precio por pizza" inputMode="decimal" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
              <input value={sabores} onChange={(e) => setSabores(e.target.value)} placeholder="Sabores elegidos (ej: 10 muzza, 6 calabresa)" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
              <input value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="o precio total cerrado (si no usás precio por pizza)" inputMode="decimal" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
            </>
          ) : (
            <input value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="Precio acordado" inputMode="decimal" className="px-3 py-2 rounded-lg text-sm bg-black/5" />
          )}
          <input value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Detalle (lugar, horario, etc.)" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={adelanto} onChange={(e) => setAdelanto(e.target.value)} placeholder="Adelanto pagado (opcional)" inputMode="decimal" className="col-span-2 px-3 py-2 rounded-lg text-sm bg-black/5" />
          {totalNuevo > 0 && (
            <div className="col-span-2 text-xs px-3 py-2 rounded-lg bg-black/5">
              Total: <b>{fmtMoneda(totalNuevo)}</b>
              {Number(adelanto) > 0 && <> · Adelanto: {fmtMoneda(Number(adelanto))} · Saldo: <b>{fmtMoneda(totalNuevo - Number(adelanto))}</b></>}
            </div>
          )}
        </div>
        <button
          onClick={() => {
            if (!cliente.trim()) return;
            agregarTrabajo({ tipo, cliente, fecha, detalle, precio, precioUnidad, cantidad, sabores, adelanto });
            setCliente(""); setDetalle(""); setPrecio(""); setPrecioUnidad(""); setCantidad(""); setSabores(""); setAdelanto("");
          }}
          className="mt-3 w-full py-2 rounded-lg text-sm font-semibold"
          style={{ background: PALETTE.vino, color: PALETTE.chalk }}
        >
          Agregar trabajo
        </button>
      </Card>

      <SolicitudesPizza solicitudes={solicitudes || []} trabajos={trabajos} catalogo={catalogo} aceptar={aceptarSolicitud} marcar={marcarSolicitud} refrescar={refrescarSolicitudes} />
      <CatalogoPizza catalogo={catalogo} onGuardar={guardarCatalogo} trabajos={trabajos} />

      <Card>
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-semibold">Trabajos ({trabajos.length})</div>
          <span className="text-xs px-2 py-1 rounded-full" style={{ background: `${PALETTE.mostaza}33`, color: "#5A4109" }}>
            Pendientes: {pendientes}
          </span>
        </div>
        <div className="text-[11px] opacity-60 mb-2">Tocá un trabajo para ver el detalle y mandar el extracto.</div>
        <div className="space-y-1">
          {trabajos
            .slice()
            .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
            .map((t) => {
              const ad = adelantoDe(t);
              const abiertoAhora = abierto === t.id;
              const saldoCl = saldoCliente(t.cliente);
              const mensajeT = intentar(() => construirMensajeTrabajo(t, ad, saldoCl), `📋 *Extracto — ${t.cliente}*\nPrecio: ${fmtMoneda(t.precio || 0)}`);
              return (
                <div key={t.id} className="py-2 border-b border-black/5 last:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <button className="text-left min-w-0 flex-1" onClick={() => setAbierto(abiertoAhora ? null : t.id)}>
                      <div className="text-sm font-medium truncate underline decoration-dotted">
                        {t.cliente} · <span className="opacity-70 no-underline">{TIPOS_TRABAJO[t.tipo]}</span>
                      </div>
                      <div className="text-xs opacity-60">
                        {fmtFecha(t.fecha)}{t.detalle ? ` · ${t.detalle}` : ""} ·{" "}
                        <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{fmtMoneda(t.precio)}</span>
                      </div>
                      {t.tipo === "pinzas" && (t.cantidad || t.sabores) && (
                        <div className="text-xs opacity-60">
                          {t.cantidad ? `${t.cantidad} pizzas` : ""}{t.cantidad && t.precioUnidad ? ` × ${fmtMoneda(t.precioUnidad)}` : ""}{t.sabores ? ` · ${t.sabores}` : ""}
                        </div>
                      )}
                      {ad > 0 && (
                        <div className="text-xs" style={{ color: "#2E6B3E" }}>
                          Adelanto {fmtMoneda(ad)} · Resta <b>{fmtMoneda(Math.max(0, (t.precio || 0) - ad))}</b>
                        </div>
                      )}
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => toggleRealizado(t.id)}
                        className="text-xs px-2 py-1 rounded-full"
                        style={{ background: t.realizado ? "#0000000D" : PALETTE.mostaza, color: t.realizado ? PALETTE.cardText : "#2A1B05" }}
                      >
                        {t.realizado ? "Realizado" : "Marcar realizado"}
                      </button>
                      {confirmarBorrar === t.id ? (
                        <span className="text-xs flex items-center gap-1">
                          ¿Borrar?
                          <button onClick={() => { quitarTrabajo(t.id); setConfirmarBorrar(null); }} className="underline font-semibold" style={{ color: PALETTE.vino }}>Sí</button>
                          <button onClick={() => setConfirmarBorrar(null)} className="underline opacity-70">No</button>
                        </span>
                      ) : (
                        <button onClick={() => setConfirmarBorrar(t.id)}><Trash2 size={15} style={{ color: PALETTE.vino }} /></button>
                      )}
                    </div>
                  </div>
                  {abiertoAhora && editando === t.id && (
                    <EditorTrabajo t={t} onGuardar={async (d) => { await editarTrabajo(t.id, d); setEditando(null); }} onCancelar={() => setEditando(null)} />
                  )}
                  {abiertoAhora && editando !== t.id && (
                    <div className="mt-2 p-3 rounded-xl bg-black/5 space-y-1 text-xs">
                      <div><b>Cliente:</b> {t.cliente}{telefonoDe(t.cliente) ? ` · ${telefonoDe(t.cliente)}` : " · sin teléfono cargado (se agrega en Clientes)"}</div>
                      <div className="capitalize"><b>Fecha:</b> {fmtFecha(t.fecha)}</div>
                      <div><b>Tipo:</b> {TIPOS_TRABAJO[t.tipo]}</div>
                      {t.tipo === "pinzas" && t.cantidad ? <div><b>Cantidad:</b> {t.cantidad} pizzas{t.precioUnidad ? ` a ${fmtMoneda(t.precioUnidad)} c/u` : ""}</div> : null}
                      {t.sabores ? <div><b>Sabores:</b> {t.sabores}</div> : null}
                      {t.detalle ? <div><b>Detalle:</b> {t.detalle}</div> : null}
                      <div><b>Precio:</b> {fmtMoneda(t.precio || 0)}</div>
                      <div><b>Adelanto:</b> {fmtMoneda(ad)} · <b>Resta de este trabajo:</b> {fmtMoneda(Math.max(0, (t.precio || 0) - ad))}</div>
                      <div><b>Saldo total del cliente:</b> {saldoCl > 0 ? `Debe ${fmtMoneda(saldoCl)}` : saldoCl < 0 ? `A favor ${fmtMoneda(-saldoCl)}` : "Al día"}</div>
                      <div><b>Estado:</b> {t.realizado ? "Realizado" : "Pendiente"}</div>
                      <FacturaMini nombre={t.cliente} extra={(clientesExtra || {})[claveCliente(t.cliente)] || {}} onGuardar={(patch) => guardarClienteExtra(claveCliente(t.cliente), { nombre: ((clientesExtra || {})[claveCliente(t.cliente)] || {}).nombre || t.cliente, ...patch })} />
                      <div className="pt-2 flex flex-wrap gap-2">
                        <button onClick={() => setEditando(t.id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-black/10"><Pencil size={13} /> Editar pedido</button>
                        <a
                          href={waLink(telefonoDe(t.cliente), mensajeT)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold"
                          style={{ background: PALETTE.vino, color: PALETTE.chalk }}
                        >
                          <MessageCircle size={13} /> Enviar extracto
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          {trabajos.length === 0 && <div className="text-sm opacity-60">Sin trabajos todavía.</div>}
        </div>
      </Card>
    </div>
  );
}

function PagoForm({ onGuardar, inicial, etiqueta = "Guardar", onCancelar }) {
  const [monto, setMonto] = useState(inicial ? String(inicial.monto) : "");
  const [nota, setNota] = useState(inicial ? inicial.nota || "" : "");
  const [fecha, setFecha] = useState(inicial ? inicial.fecha : todayISO());
  return (
    <div className="flex gap-2 mt-2 flex-wrap">
      <input
        type="date"
        value={fecha}
        onChange={(e) => setFecha(e.target.value)}
        className="px-3 py-2 rounded-lg text-sm bg-black/5"
      />
      <input
        value={monto}
        onChange={(e) => setMonto(e.target.value)}
        placeholder="Monto"
        inputMode="decimal"
        className="w-28 px-3 py-2 rounded-lg text-sm bg-black/5"
      />
      <input
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        placeholder="Nota (opcional)"
        className="flex-1 min-w-[100px] px-3 py-2 rounded-lg text-sm bg-black/5"
      />
      <button
        onClick={() => { onGuardar(monto, nota, fecha); if (!inicial) { setMonto(""); setNota(""); } }}
        className="px-3 py-2 rounded-lg text-sm"
        style={{ background: PALETTE.vino, color: PALETTE.chalk }}
      >
        {etiqueta}
      </button>
      {onCancelar && (
        <button onClick={onCancelar} className="px-3 py-2 rounded-lg text-sm bg-black/5">
          Cancelar
        </button>
      )}
    </div>
  );
}

function PagoItem({ pago, nombre, telefono, saldo, editarPago, quitarPago }) {
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const recibo = intentar(
    () => construirMensajeRecibo(nombre, pago, saldo),
    `🧾 Recibo de pago — ${nombre}\nMonto: ${fmtMoneda(pago.monto)}`
  );
  return (
    <div className="py-2 border-b border-black/5 last:border-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium truncate">{nombre}</div>
          <div className="text-xs opacity-60">
            {fmtFechaCorta(pago.fecha)}{pago.nota ? ` · ${pago.nota}` : ""}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-sm font-semibold" style={{ color: "#2E6B3E", fontFamily: "'JetBrains Mono', monospace" }}>
            {fmtMoneda(pago.monto)}
          </div>
          {!confirmando && (
            <div className="flex gap-2 justify-end">
              <button onClick={() => setEditando(!editando)} className="text-xs underline opacity-70">Corregir</button>
              <a href={waLink(telefono, recibo)} target="_blank" rel="noopener noreferrer" className="text-xs underline opacity-70">Recibo</a>
              <button onClick={() => setConfirmando(true)} className="text-xs underline" style={{ color: PALETTE.vino }}>Borrar</button>
            </div>
          )}
          {confirmando && (
            <div className="flex gap-2 justify-end items-center text-xs">
              <span>¿Borrar?</span>
              <button onClick={() => quitarPago(pago.id)} className="underline font-semibold" style={{ color: PALETTE.vino }}>Sí</button>
              <button onClick={() => setConfirmando(false)} className="underline opacity-70">No</button>
            </div>
          )}
        </div>
      </div>
      {editando && (
        <PagoForm
          inicial={pago}
          etiqueta="Guardar cambios"
          onCancelar={() => setEditando(false)}
          onGuardar={(monto, nota, fecha) => {
            editarPago(pago.id, { monto, nota, fecha });
            setEditando(false);
          }}
        />
      )}
    </div>
  );
}

function TabCuentas({ alumnos, cargos, pagos, registrarPago, quitarPago, editarPago, pedidosCache, menus }) {
  const [busquedaPago, setBusquedaPago] = useState("");
  const [historialTodo, setHistorialTodo] = useState(false);
  const [modo, setModo] = useState("semana");
  const [ref, setRef] = useState(todayISO());
  const [pagoAbierto, setPagoAbierto] = useState(null);
  const [detalleAbierto, setDetalleAbierto] = useState(null);
  const [historialAbierto, setHistorialAbierto] = useState(null);
  const [personaAbierta, setPersonaAbierta] = useState(null);

  const rango = modo === "semana" ? getWeekRange(ref) : getMonthRange(ref);
  const irAnterior = () => setRef((r) => (modo === "semana" ? shiftWeek(r, -1) : shiftMonth(r, -1)));
  const irSiguiente = () => setRef((r) => (modo === "semana" ? shiftWeek(r, 1) : shiftMonth(r, 1)));
  const enRango = (fecha) => fecha >= rango.start && fecha <= rango.end;
  const periodoLabel =
    modo === "semana"
      ? fmtRango(rango.start, rango.end)
      : new Date(rango.start + "T12:00:00").toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  const etiquetaPeriodoDefault = modo === "semana" ? periodoLabel : nombreMes(rango.start);

  const filasAlumnos = useMemo(() => {
    return alumnos.map((a) => {
      const cargosAlumno = cargos.filter((c) => c.tipo === "comedor" && c.alumnoId === a.id);
      const pagosAlumno = pagos.filter((p) => p.alumnoId === a.id);
      const cargosPeriodo = cargosAlumno.filter((c) => enRango(c.fecha));
      const pagosPeriodo = pagosAlumno.filter((p) => enRango(p.fecha));
      const construirItem = (c) => {
        const idx = pedidosCache[c.fecha]?.elecciones?.[a.id];
        const diaK = diaKeyFromISO(c.fecha);
        const nombreOpcion = typeof idx === "number" ? menuParaSemana(menus, getWeekRange(c.fecha).start)[diaK]?.[idx]?.nombre || "Comida" : "Comida";
        return { fecha: c.fecha, nombreOpcion, monto: c.monto };
      };
      const itemsPeriodo = cargosPeriodo.slice().sort((x, y) => (x.fecha < y.fecha ? -1 : 1)).map(construirItem);
      const itemsTotal = cargosAlumno.slice().sort((x, y) => (x.fecha < y.fecha ? -1 : 1)).map(construirItem);
      const comidasPeriodo = cargosPeriodo.length;
      const cargoPeriodo = cargosPeriodo.reduce((s, c) => s + c.monto, 0);
      const pagoPeriodo = pagosPeriodo.reduce((s, p) => s + p.monto, 0);
      const cargosAntes = cargosAlumno.filter((c) => c.fecha < rango.start);
      const pagosAntes = pagosAlumno.filter((p) => p.fecha < rango.start);
      const saldoAnterior = cargosAntes.reduce((s, c) => s + c.monto, 0) - pagosAntes.reduce((s, p) => s + p.monto, 0);
      const saldoTotal = cargosAlumno.reduce((s, c) => s + c.monto, 0) - pagosAlumno.reduce((s, p) => s + p.monto, 0);
      let comidasExtracto = comidasPeriodo;
      let etiquetaPeriodoExtracto = etiquetaPeriodoDefault;
      if (saldoAnterior !== 0 && cargosAlumno.length > 0) {
        // Hay deuda (o favor) de antes del período seleccionado: en vez de mostrar
        // solo el período actual, el extracto muestra el rango real completo de comidas.
        try {
          const ordenados = cargosAlumno.slice().sort((x, y) => (x.fecha < y.fecha ? -1 : 1));
          comidasExtracto = cargosAlumno.length;
          etiquetaPeriodoExtracto = etiquetaPeriodoComidas(ordenados[0].fecha, ordenados[ordenados.length - 1].fecha);
        } catch (e) {
          comidasExtracto = comidasPeriodo;
          etiquetaPeriodoExtracto = etiquetaPeriodoDefault;
        }
      }
      // Extracto mensual: siempre del mes de la fecha de referencia (independiente de semana/mes)
      const mr = getMonthRange(ref);
      const enMes = (f) => f >= mr.start && f <= mr.end;
      const cargosMes = cargosAlumno.filter((c) => enMes(c.fecha)).sort((x, y) => (x.fecha < y.fecha ? -1 : 1));
      const gruposMap = new Map();
      cargosMes.forEach((c) => {
        const it = construirItem(c);
        const k = `${it.nombreOpcion}|${it.monto}`;
        const g = gruposMap.get(k) || { nombre: it.nombreOpcion, cantidad: 0, subtotal: 0 };
        g.cantidad += 1;
        g.subtotal += it.monto;
        gruposMap.set(k, g);
      });
      const cargoMes = cargosMes.reduce((s, c) => s + c.monto, 0);
      const pagosMes = pagosAlumno.filter((p) => enMes(p.fecha)).sort((x, y) => (x.fecha < y.fecha ? -1 : 1));
      const saldoAntMes =
        cargosAlumno.filter((c) => c.fecha < mr.start).reduce((s, c) => s + c.monto, 0) -
        pagosAlumno.filter((p) => p.fecha < mr.start).reduce((s, p) => s + p.monto, 0);
      const saldoCierreMes = saldoAntMes + cargoMes - pagosMes.reduce((s, p) => s + p.monto, 0);
      const mensual = { mes: nombreMes(mr.start), grupos: Array.from(gruposMap.values()), cargoMes, pagosMes, saldoAntMes, saldoCierreMes };
      return { key: `alumno:${a.id}`, mensual, nombre: a.nombre, comidasPeriodo, cargoPeriodo, pagoPeriodo, pagosPeriodo, pagosAlumno, saldoAnterior, saldoTotal, comidasExtracto, etiquetaPeriodoExtracto, itemsPeriodo, itemsTotal, ref: a };
    });
  }, [alumnos, cargos, pagos, pedidosCache, menus, rango.start, rango.end, etiquetaPeriodoDefault, ref]);

  const filasClientes = useMemo(() => {
    const esCliente = (c) => c.tipo === "pinzas" || c.tipo === "eventos" || c.tipo === "tortas" || c.tipo === "ocasional";
    const nombres = new Map();
    cargos.forEach((c) => {
      if (esCliente(c)) {
        const key = c.cliente.trim().toLowerCase();
        if (!nombres.has(key)) nombres.set(key, c.cliente.trim());
      }
    });
    return Array.from(nombres.entries()).map(([key, nombre]) => {
      const cargosCliente = cargos
        .filter((c) => esCliente(c) && c.cliente.trim().toLowerCase() === key)
        .slice()
        .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
      const pagosCliente = pagos.filter((p) => p.cliente && p.cliente.trim().toLowerCase() === key);
      const cargoTotal = cargosCliente.reduce((s, c) => s + c.monto, 0);
      const pagoTotal = pagosCliente.reduce((s, p) => s + p.monto, 0);
      const saldoTotal = cargoTotal - pagoTotal;
      return { key: `cliente:${key}`, nombre, cargoTotal, pagoTotal, pagosCliente, saldoTotal, trabajos: cargosCliente };
    });
  }, [cargos, pagos]);

  const totalesComedorPeriodo = filasAlumnos.reduce(
    (acc, f) => ({ cargo: acc.cargo + f.cargoPeriodo, pago: acc.pago + f.pagoPeriodo }),
    { cargo: 0, pago: 0 }
  );
  const deudaTotal =
    filasAlumnos.reduce((s, f) => s + Math.max(0, f.saldoTotal), 0) +
    filasClientes.reduce((s, f) => s + Math.max(0, f.saldoTotal), 0);

  return (
    <div>
      <Card>
        <div className="flex items-center justify-between mb-1">
          <div className="flex gap-2">
            <button
              onClick={() => setModo("semana")}
              className="text-xs px-3 py-1.5 rounded-full"
              style={{ background: modo === "semana" ? PALETTE.vino : "#0000000D", color: modo === "semana" ? PALETTE.chalk : PALETTE.cardText }}
            >
              Semana
            </button>
            <button
              onClick={() => setModo("mes")}
              className="text-xs px-3 py-1.5 rounded-full"
              style={{ background: modo === "mes" ? PALETTE.vino : "#0000000D", color: modo === "mes" ? PALETTE.chalk : PALETTE.cardText }}
            >
              Mes
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={irAnterior}><ChevronLeft size={18} /></button>
            <span className="text-xs w-32 text-center capitalize">{periodoLabel}</span>
            <button onClick={irSiguiente}><ChevronRight size={18} /></button>
          </div>
        </div>
        <div className="text-[10px] opacity-60 mt-1">La semana/mes de arriba aplica solo al comedor — pizza napolitana y eventos se muestran siempre completos, porque son trabajos puntuales.</div>
        <div className="flex flex-wrap gap-2 text-xs mt-3">
          <span className="px-2 py-1 rounded-full" style={{ background: `${PALETTE.mostaza}33`, color: "#5A4109" }}>
            A cobrar del comedor en el período: <b>{fmtMoneda(totalesComedorPeriodo.cargo)}</b>
          </span>
          <span className="px-2 py-1 rounded-full bg-black/5">
            Cobrado del comedor en el período: <b>{fmtMoneda(totalesComedorPeriodo.pago)}</b>
          </span>
          <span className="px-2 py-1 rounded-full" style={{ background: `${PALETTE.vino}1A`, color: PALETTE.vino }}>
            Deuda total pendiente (todo): <b>{fmtMoneda(deudaTotal)}</b>
          </span>
        </div>
      </Card>

      <Card>
        <div className="text-sm font-semibold">Comedor — estado por alumno</div>
        <div className="text-[10px] opacity-60 mb-3">«Extracto» es el resumen de deuda. «Mensual» envía el detalle completo de {nombreMes(getMonthRange(ref).start)} (comidas, pagos y total); cambiá el mes con las flechas de arriba.</div>
        <div className="space-y-3">
          {filasAlumnos.map((f) => {
            const mensaje = intentar(
              () => construirMensajeExtractoAlumno(f.nombre, f.etiquetaPeriodoExtracto, f.comidasExtracto, f.pagosAlumno.reduce((s, p) => s + p.monto, 0), f.saldoTotal),
              `📋 *Extracto — ${f.nombre}*\n\nTotal: ${fmtMoneda(f.saldoTotal)}`
            );
            const mensajeMensual = intentar(
              () => construirMensajeMensualAlumno(f.nombre, f.mensual.mes, f.mensual.grupos, f.mensual.cargoMes, f.mensual.pagosMes, f.mensual.saldoAntMes, f.mensual.saldoCierreMes),
              `📋 *Extracto de ${f.mensual.mes} — ${f.nombre}*\n\nTotal: ${fmtMoneda(f.mensual.saldoCierreMes)}`
            );
            const historialVisible = historialAbierto === f.key;
            return (
              <div key={f.key} className="border-b border-black/5 last:border-0 pb-3">
                <div className="flex items-center justify-between">
                  <button className="text-left" onClick={() => setHistorialAbierto(historialVisible ? null : f.key)}>
                    <div className="text-sm font-medium underline decoration-dotted">{f.nombre}</div>
                    <div className="text-xs opacity-60">
                      {f.comidasPeriodo} comida{f.comidasPeriodo === 1 ? "" : "s"} · {fmtMoneda(f.cargoPeriodo)} cargado · {fmtMoneda(f.pagoPeriodo)} pagado en el período
                    </div>
                  </button>
                  <div className="text-right">
                    <div className="text-sm font-semibold" style={{ color: f.saldoTotal > 0 ? PALETTE.vino : f.saldoTotal < 0 ? "#2E6B3E" : PALETTE.cardText }}>
                      {f.saldoTotal > 0 ? `Debe ${fmtMoneda(f.saldoTotal)}` : f.saldoTotal < 0 ? `A favor ${fmtMoneda(-f.saldoTotal)}` : "Al día"}
                    </div>
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => setHistorialAbierto(historialVisible ? null : f.key)} className="text-xs underline opacity-70">
                        Detalle
                      </button>
                      <button onClick={() => setPagoAbierto(pagoAbierto === f.key ? null : f.key)} className="text-xs underline opacity-70">
                        Pago
                      </button>
                      <a href={waLink(f.ref.telefono, mensaje)} target="_blank" rel="noopener noreferrer" className="text-xs underline opacity-70">
                        Extracto
                      </a>
                      <a href={waLink(f.ref.telefono, mensajeMensual)} target="_blank" rel="noopener noreferrer" className="text-xs underline" style={{ color: PALETTE.vino }}>
                        Mensual
                      </a>
                    </div>
                  </div>
                </div>
                {historialVisible && (
                  <div className="mt-2 space-y-1">
                    {f.itemsTotal.length === 0 && <div className="text-xs opacity-60">Sin comidas registradas todavía.</div>}
                    {f.itemsTotal.map((it, i) => (
                      <div key={i} className="text-xs opacity-70 flex justify-between">
                        <span>{fmtFechaCorta(it.fecha)} — {it.nombreOpcion}</span>
                        <span>{fmtMoneda(it.monto)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {pagoAbierto === f.key && (
                  <PagoForm
                    onGuardar={(monto, nota, fechaPago) => {
                      registrarPago({ alumnoId: f.ref.id, monto, fecha: fechaPago, nota });
                      setPagoAbierto(null);
                    }}
                  />
                )}
              </div>
            );
          })}
          {filasAlumnos.length === 0 && <div className="text-sm opacity-60">Sin alumnos cargados.</div>}
        </div>
      </Card>

      <Card>
        <div className="text-sm font-semibold mb-3">Ocasionales, tortas, pizza napolitana y eventos — estado por cliente</div>
        <div className="space-y-3">
          {filasClientes.map((f) => {
            const mensaje = intentar(
              () => construirMensajeExtractoCliente(f.nombre, f.trabajos.length, f.pagoTotal, f.saldoTotal),
              `📋 *Extracto — ${f.nombre}*\n\nTotal: ${fmtMoneda(f.saldoTotal)}`
            );
            const detalleVisible = detalleAbierto === f.key;
            return (
              <div key={f.key} className="border-b border-black/5 last:border-0 pb-3">
                <div className="flex items-center justify-between">
                  <button className="text-left min-w-0" onClick={() => setDetalleAbierto(detalleVisible ? null : f.key)}>
                    <div className="text-sm font-medium truncate underline decoration-dotted">{f.nombre}</div>
                    <div className="text-xs opacity-60">
                      {f.trabajos.length} trabajo{f.trabajos.length === 1 ? "" : "s"} · {fmtMoneda(f.cargoTotal)} en total · {fmtMoneda(f.pagoTotal)} pagado
                    </div>
                  </button>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold" style={{ color: f.saldoTotal > 0 ? PALETTE.vino : f.saldoTotal < 0 ? "#2E6B3E" : PALETTE.cardText }}>
                      {f.saldoTotal > 0 ? `Debe ${fmtMoneda(f.saldoTotal)}` : f.saldoTotal < 0 ? `A favor ${fmtMoneda(-f.saldoTotal)}` : "Al día"}
                    </div>
                    <div className="flex gap-2 justify-end flex-wrap">
                      <button onClick={() => setDetalleAbierto(detalleVisible ? null : f.key)} className="text-xs underline opacity-70">
                        Detalle
                      </button>
                      <button onClick={() => setPagoAbierto(pagoAbierto === f.key ? null : f.key)} className="text-xs underline opacity-70">
                        Pago
                      </button>
                      <a href={waLink(null, mensaje)} target="_blank" rel="noopener noreferrer" className="text-xs underline opacity-70">
                        Extracto
                      </a>
                    </div>
                  </div>
                </div>
                {detalleVisible && (
                  <div className="mt-2 space-y-1">
                    {f.trabajos.map((t) => (
                      <div key={t.id} className="text-xs opacity-70 flex justify-between">
                        <span>{fmtFechaCorta(t.fecha)} — {TIPO_CARGO_LABEL[t.tipo] || t.tipo}{t.detalle ? ` (${t.detalle})` : ""}</span>
                        <span>{fmtMoneda(t.monto)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {pagoAbierto === f.key && (
                  <PagoForm
                    onGuardar={(monto, nota, fechaPago) => {
                      registrarPago({ cliente: f.nombre, monto, fecha: fechaPago, nota });
                      setPagoAbierto(null);
                    }}
                  />
                )}
              </div>
            );
          })}
          {filasClientes.length === 0 && <div className="text-sm opacity-60">Todavía no hay ocasionales, tortas, pizza napolitana o eventos cargados.</div>}
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-1">
          <div className="text-sm font-semibold">Historial de pagos</div>
          <button
            onClick={() => setHistorialTodo(!historialTodo)}
            className="text-xs px-3 py-1.5 rounded-full"
            style={{ background: historialTodo ? PALETTE.vino : "#0000000D", color: historialTodo ? PALETTE.chalk : PALETTE.cardText }}
          >
            {historialTodo ? "Mostrando todo" : `Solo ${modo === "semana" ? "esta semana" : "este mes"}`}
          </button>
        </div>
        <input
          value={busquedaPago}
          onChange={(e) => setBusquedaPago(e.target.value)}
          placeholder="Buscar por nombre…"
          className="w-full px-3 py-2 rounded-lg text-sm bg-black/5 mt-2"
        />
        {(() => {
          const nombrePago = (p) => (p.alumnoId ? alumnos.find((a) => a.id === p.alumnoId)?.nombre || "Alumno eliminado" : p.cliente || "—");
          const claveGrupo = (p) => (p.alumnoId ? `alumno:${p.alumnoId}` : `cliente:${(p.cliente || "").trim().toLowerCase()}`);
          const lista = pagos
            .filter((p) => historialTodo || enRango(p.fecha))
            .filter((p) => !busquedaPago.trim() || nombrePago(p).toLowerCase().includes(busquedaPago.trim().toLowerCase()));
          const total = lista.reduce((s, p) => s + p.monto, 0);
          // Agrupa por persona: cada alumno o cliente aparece una sola vez, con todos sus pagos adentro.
          const mapa = new Map();
          lista.forEach((p) => {
            const key = claveGrupo(p);
            if (!mapa.has(key)) {
              const esAlumno = !!p.alumnoId;
              const fila = esAlumno ? filasAlumnos.find((f) => f.key === key) : filasClientes.find((f) => f.key === key);
              mapa.set(key, { key, esAlumno, nombre: nombrePago(p), fila, enPeriodo: [], ultimo: "" });
            }
            const g = mapa.get(key);
            g.enPeriodo.push(p);
            if (p.fecha > g.ultimo) g.ultimo = p.fecha;
          });
          const grupos = Array.from(mapa.values()).sort((a, b) => (a.ultimo < b.ultimo ? 1 : -1));
          const todosLosPagos = (g) => (g.fila ? (g.esAlumno ? g.fila.pagosAlumno : g.fila.pagosCliente) : g.enPeriodo);
          const movimientos = (g) => {
            const cargosItems = !g.fila
              ? []
              : g.esAlumno
              ? g.fila.itemsTotal.map((it) => ({ fecha: it.fecha, concepto: it.nombreOpcion, monto: it.monto, kind: "cargo" }))
              : g.fila.trabajos.map((t) => ({ fecha: t.fecha, concepto: `${TIPO_CARGO_LABEL[t.tipo] || t.tipo}${t.detalle ? ` (${t.detalle})` : ""}`, monto: t.monto, kind: "cargo" }));
            const pagosItems = todosLosPagos(g).map((pg) => ({ fecha: pg.fecha, concepto: `Pago${pg.nota ? ` — ${pg.nota}` : ""}`, monto: pg.monto, kind: "pago" }));
            const todos = [...cargosItems, ...pagosItems].sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : x.kind === y.kind ? 0 : x.kind === "cargo" ? -1 : 1));
            let acum = 0;
            return todos.map((m) => {
              acum += m.kind === "cargo" ? m.monto : -m.monto;
              return { ...m, acum };
            });
          };
          return (
            <>
              <div className="text-xs mt-2 mb-2 opacity-70">
                {grupos.length} persona{grupos.length === 1 ? "" : "s"} · {lista.length} pago{lista.length === 1 ? "" : "s"} · Total cobrado: <b>{fmtMoneda(total)}</b>
              </div>
              <div className="space-y-1">
                {grupos.map((g) => {
                  const abierto = personaAbierta === g.key;
                  const saldo = g.fila ? g.fila.saldoTotal : -todosLosPagos(g).reduce((s, p) => s + p.monto, 0);
                  const pagosPersona = todosLosPagos(g).slice().sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
                  const sumaPeriodo = g.enPeriodo.reduce((s, p) => s + p.monto, 0);
                  return (
                    <div key={g.key} className="border-b border-black/5 last:border-0 py-2">
                      <button className="w-full flex items-center justify-between gap-2 text-left" onClick={() => setPersonaAbierta(abierto ? null : g.key)}>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{abierto ? "▾" : "▸"} {g.nombre}</div>
                          <div className="text-xs opacity-60">
                            {g.enPeriodo.length} pago{g.enPeriodo.length === 1 ? "" : "s"} · último {fmtFechaCorta(g.ultimo)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-semibold" style={{ color: "#2E6B3E" }}>{fmtMoneda(sumaPeriodo)}</div>
                          <div className="text-[11px] opacity-70">{saldo > 0 ? `Debe ${fmtMoneda(saldo)}` : saldo < 0 ? `A favor ${fmtMoneda(-saldo)}` : "Al día"}</div>
                        </div>
                      </button>
                      {abierto && (
                        <div className="mt-2">
                          <div className="text-xs font-semibold mb-1">Pagos de {g.nombre} ({pagosPersona.length})</div>
                          {pagosPersona.map((p) => (
                            <PagoItem
                              key={p.id}
                              pago={p}
                              nombre={g.nombre}
                              telefono={p.alumnoId ? alumnos.find((a) => a.id === p.alumnoId)?.telefono : null}
                              saldo={saldo}
                              editarPago={editarPago}
                              quitarPago={quitarPago}
                            />
                          ))}
                          <div className="text-xs font-semibold mt-3 mb-1">Cuenta completa (comidas/trabajos y pagos)</div>
                          <div className="max-h-72 overflow-y-auto rounded-lg bg-black/5 p-2 space-y-1">
                            {movimientos(g).map((m, i) => (
                              <div key={i} className="text-[11px] flex items-start justify-between gap-2">
                                <span className="min-w-0">
                                  {fmtFechaCorta(m.fecha)} — {m.concepto}
                                </span>
                                <span className="shrink-0 text-right">
                                  <b>{m.kind === "cargo" ? "+" : "−"}{fmtMoneda(m.monto).replace("Gs. ", "")}</b>
                                  <span className="opacity-60"> · saldo {fmtMoneda(m.acum).replace("Gs. ", "")}</span>
                                </span>
                              </div>
                            ))}
                            {movimientos(g).length === 0 && <div className="text-[11px] opacity-60">Sin movimientos.</div>}
                          </div>
                          <div className="text-[10px] opacity-60 mt-1">«+» es lo que se cargó (comida o trabajo) y «−» lo que pagó. El saldo es lo que queda debiendo después de cada línea.</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {grupos.length === 0 && <div className="text-sm opacity-60 mt-2">No hay pagos registrados en este período.</div>}
            </>
          );
        })()}
      </Card>
    </div>
  );
}

// ================== CLIENTES (libreta + seguimiento) ==================
function claveCliente(n) {
  return (n || "").trim().toLowerCase();
}
function diasEntre(aISO, bISO) {
  return Math.round((new Date(bISO + "T12:00:00") - new Date(aISO + "T12:00:00")) / 86400000);
}
// Días que faltan para el próximo cumpleaños (mes y día de la fecha guardada)
function diasParaCumple(fechaISO, hoyISO) {
  if (!fechaISO) return null;
  const [, m, d] = fechaISO.split("-");
  const anio = Number(hoyISO.slice(0, 4));
  let prox = `${anio}-${m}-${d}`;
  if (prox < hoyISO) prox = `${anio + 1}-${m}-${d}`;
  return { dias: diasEntre(hoyISO, prox), fecha: prox };
}
function primerNombre(n) {
  return (n || "").trim().split(" ")[0] || "";
}

function FichaCliente({ cliente, extra, onGuardar, onQuitar, esManualSinPedidos }) {
  const [telefono, setTelefono] = useState(extra.telefono || cliente.telefonoAlumno || "");
  const [notas, setNotas] = useState(extra.notas || "");
  const [cumples, setCumples] = useState(extra.cumples || []);
  const [quien, setQuien] = useState("");
  const [fechaCumple, setFechaCumple] = useState("");
  const [guardado, setGuardado] = useState(false);

  return (
    <div className="mt-3 space-y-3">
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="p-2 rounded-lg bg-black/5">
          <div className="opacity-60">Pedidos</div>
          <div className="text-sm font-semibold">{cliente.pedidos.length}</div>
        </div>
        <div className="p-2 rounded-lg bg-black/5">
          <div className="opacity-60">Total comprado</div>
          <div className="text-sm font-semibold">{fmtMoneda(cliente.total)}</div>
        </div>
        <div className="p-2 rounded-lg bg-black/5">
          <div className="opacity-60">Último pedido</div>
          <div className="text-sm font-semibold">{cliente.ultimo ? fmtFechaCorta(cliente.ultimo) : "—"}</div>
        </div>
        <div className="p-2 rounded-lg bg-black/5">
          <div className="opacity-60">Sabores que más pide</div>
          <div className="text-sm font-semibold">{cliente.saboresTop.length ? cliente.saboresTop.join(", ") : "—"}</div>
        </div>
      </div>

      <div>
        <div className="text-xs font-semibold mb-1">Teléfono (WhatsApp)</div>
        <input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Ej: 0981 123 456" inputMode="tel" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
      </div>

      <div className="p-2 rounded-lg bg-black/5">
        <FacturaMini extra={extra} onGuardar={(patch) => onGuardar(patch)} />
      </div>

      <div>
        <div className="text-xs font-semibold mb-1">Cumpleaños a recordar</div>
        {cumples.map((c, i) => (
          <div key={i} className="flex items-center justify-between text-xs py-1 border-b border-black/5">
            <span>🎂 {c.quien || "Cumpleaños"} — {c.fecha.split("-").reverse().slice(0, 2).join("/")}</span>
            <button onClick={() => setCumples(cumples.filter((_, j) => j !== i))}><Trash2 size={13} style={{ color: PALETTE.vino }} /></button>
          </div>
        ))}
        <div className="flex gap-2 mt-1">
          <input value={quien} onChange={(e) => setQuien(e.target.value)} placeholder="¿De quién? (ej: Tomás)" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input type="date" value={fechaCumple} onChange={(e) => setFechaCumple(e.target.value)} className="px-2 py-2 rounded-lg text-sm bg-black/5" />
          <button
            onClick={() => {
              if (!fechaCumple) return;
              setCumples([...cumples, { quien: quien.trim(), fecha: fechaCumple }]);
              setQuien("");
              setFechaCumple("");
            }}
            className="px-3 py-2 rounded-lg"
            style={{ background: PALETTE.vino, color: PALETTE.chalk }}
          >
            <Plus size={16} />
          </button>
        </div>
        <div className="text-[10px] opacity-60 mt-1">Solo importan el día y el mes; el año puede ser cualquiera.</div>
      </div>

      <div>
        <div className="text-xs font-semibold mb-1">Notas (gustos, alergias, preferencias)</div>
        <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={3} placeholder="Ej: sin frutos secos, le gusta el chocolate…" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
      </div>

      <div className="flex gap-2">
        <button
          onClick={async () => {
            await onGuardar({ telefono: telefono.trim(), notas: notas.trim(), cumples });
            setGuardado(true);
            setTimeout(() => setGuardado(false), 2000);
          }}
          className="flex-1 py-2 rounded-lg text-sm font-semibold"
          style={{ background: PALETTE.vino, color: PALETTE.chalk }}
        >
          {guardado ? "Guardado ✓" : "Guardar ficha"}
        </button>
        {esManualSinPedidos && (
          <button onClick={onQuitar} className="px-3 py-2 rounded-lg text-sm bg-black/10">Eliminar</button>
        )}
      </div>

      <div>
        <div className="text-xs font-semibold mb-1">Historial de pedidos</div>
        {cliente.pedidos.length === 0 && <div className="text-xs opacity-60">Todavía sin pedidos.</div>}
        <div className="max-h-48 overflow-y-auto space-y-1">
          {cliente.pedidos
            .slice()
            .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
            .map((c) => (
              <div key={c.id} className="text-xs flex justify-between gap-2 opacity-80">
                <span className="min-w-0">{fmtFechaCorta(c.fecha)} — {TIPO_CARGO_LABEL[c.tipo] || c.tipo}{c.detalle ? ` (${c.detalle})` : ""}</span>
                <span className="shrink-0">{fmtMoneda(c.monto)}</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

function TabClientes({ cargos, tortas, alumnos, extras, guardarExtra, quitarExtra, pasarAAlumno }) {
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [abierto, setAbierto] = useState(null);
  const [diasDormido, setDiasDormido] = useState(60);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoTel, setNuevoTel] = useState("");
  const hoy = todayISO();

  const clientes = useMemo(() => {
    const mapa = new Map();
    const asegurar = (nombre) => {
      const key = claveCliente(nombre);
      if (!key) return null;
      if (!mapa.has(key)) mapa.set(key, { key, nombre: nombre.trim(), tipos: new Set(), pedidos: [], telefonoAlumno: "" });
      return mapa.get(key);
    };
    cargos.forEach((c) => {
      if (!c.cliente) return;
      const cl = asegurar(c.cliente);
      if (!cl) return;
      if (c.tipo === "tortas" || c.tipo === "pinzas" || c.tipo === "eventos") {
        cl.tipos.add(c.tipo);
        cl.pedidos.push(c);
      } else if (c.tipo === "ocasional") {
        cl.tipos.add("comedor");
      }
    });
    alumnos.forEach((a) => {
      const cl = asegurar(a.nombre);
      if (cl) {
        cl.tipos.add("comedor");
        cl.telefonoAlumno = a.telefono || "";
      }
    });
    Object.entries(extras).forEach(([key, ex]) => {
      if (!mapa.has(key) && ex.nombre) asegurar(ex.nombre);
    });
    return Array.from(mapa.values()).map((cl) => {
      const ex = extras[cl.key] || {};
      const fechas = cl.pedidos.map((p) => p.fecha).sort();
      const conteo = {};
      tortas
        .filter((t) => claveCliente(t.cliente) === cl.key && t.sabor)
        .forEach((t) => {
          const k = t.sabor.trim();
          conteo[k] = (conteo[k] || 0) + 1;
        });
      const saboresTop = Object.entries(conteo).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
      return {
        ...cl,
        telefono: ex.telefono || cl.telefonoAlumno || "",
        ultimo: fechas.length ? fechas[fechas.length - 1] : null,
        total: cl.pedidos.reduce((s, p) => s + p.monto, 0),
        saboresTop,
        cumples: ex.cumples || [],
        notas: ex.notas || "",
        ultimoContacto: ex.ultimoContacto || null,
        manualSinPedidos: !!ex.nombre && cl.pedidos.length === 0 && !cl.tipos.has("comedor"),
        prospecto: !!ex.prospecto,
        menuEnviado: ex.menuEnviado || null,
      };
    });
  }, [cargos, tortas, alumnos, extras]);

  // ---- Seguimiento ----
  const cumplesProximos = [];
  clientes.forEach((cl) => {
    cl.cumples.forEach((c) => {
      const r = diasParaCumple(c.fecha, hoy);
      if (r && r.dias <= 14) cumplesProximos.push({ cl, quien: c.quien, dias: r.dias, fecha: r.fecha });
    });
  });
  cumplesProximos.sort((a, b) => a.dias - b.dias);

  const dormidos = clientes
    .filter((cl) => cl.pedidos.length > 0 && cl.ultimo && diasEntre(cl.ultimo, hoy) >= diasDormido)
    .filter((cl) => !cl.ultimoContacto || diasEntre(cl.ultimoContacto, hoy) >= 30)
    .sort((a, b) => (a.ultimo < b.ultimo ? -1 : 1));

  const msgCumple = (x) => {
    const sabor = x.cl.saboresTop[0];
    return `¡Hola ${primerNombre(x.cl.nombre)}! 🎂 Se acerca el cumple de ${x.quien || "tu familia"} (${fmtFechaCorta(x.fecha)}). ¿Les preparamos una torta?${
      sabor ? ` La última vez eligieron ${sabor}, ¡podemos repetirla o probar algo nuevo!` : ""
    }`;
  };
  const msgDormido = (cl) => {
    const algo = cl.tipos.has("pinzas") && !cl.tipos.has("tortas") ? "una pizza napolitana para su evento" : "una torta o algo rico";
    return `¡Hola ${primerNombre(cl.nombre)}! 😊 Hace un tiempo que no preparamos ${algo} para ustedes. ¿Tienen alguna fecha especial por delante? Con gusto les armamos algo.`;
  };

  const FILTROS = [
    ["todos", "Todos"],
    ["sintel", "Sin teléfono"],
    ["tortas", "Tortas"],
    ["pinzas", "Pizza"],
    ["eventos", "Eventos"],
    ["comedor", "Comedor"],
  ];
  const lista = clientes
    .filter((cl) => (filtro === "todos" ? true : filtro === "sintel" ? !cl.telefono : cl.tipos.has(filtro)))
    .filter((cl) => {
      const q = busqueda.trim().toLowerCase();
      if (!q) return true;
      const digitos = q.replace(/\D/g, "");
      return cl.nombre.toLowerCase().includes(q) || (digitos.length >= 3 && (cl.telefono || "").replace(/\D/g, "").includes(digitos));
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  const descargar = (nombreArchivo, contenido, mime) => {
    const blob = new Blob([contenido], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const conTel = clientes.filter((cl) => cl.telefono);
  const exportarCSV = () => {
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const filas = [["Nombre", "Teléfono", "Tipo", "Notas"]].concat(
      clientes.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map((cl) => [
        cl.nombre, cl.telefono || "",
        [...cl.tipos].map((t) => ({ tortas: "Tortas", pinzas: "Pizza", eventos: "Eventos", comedor: "Comedor" }[t])).join(" / "),
        cl.notas || "",
      ])
    );
    descargar(`contactos-serafini-${todayISO()}.csv`, "\uFEFF" + filas.map((f) => f.map(esc).join(",")).join("\r\n"), "text/csv;charset=utf-8");
  };
  const exportarVCF = () => {
    const tarjetas = conTel
      .slice()
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((cl) => {
        const num = normalizarTelefono(cl.telefono);
        return `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${cl.nombre}\r\nN:;${cl.nombre};;;\r\nTEL;TYPE=CELL:+${num}\r\nEND:VCARD`;
      });
    descargar(`contactos-serafini-${todayISO()}.vcf`, tarjetas.join("\r\n") + "\r\n", "text/vcard;charset=utf-8");
  };

  const agregarManual = async () => {
    const nombre = nuevoNombre.trim();
    if (!nombre) return;
    await guardarExtra(claveCliente(nombre), { nombre, telefono: nuevoTel.trim() });
    setNuevoNombre("");
    setNuevoTel("");
  };

  return (
    <div>
      <Card>
        <div className="text-sm font-semibold mb-1">A quién escribirle hoy</div>
        <div className="text-xs opacity-60 mb-3">Los mensajes los mandás vos con un toque; la app solo te recuerda y te deja el texto armado.</div>

        <div className="text-xs font-semibold mb-1">🎂 Cumpleaños en los próximos 14 días</div>
        {cumplesProximos.length === 0 && <div className="text-xs opacity-60 mb-3">Ninguno por ahora. Cargá los cumples en la ficha de cada cliente.</div>}
        <div className="space-y-1 mb-3">
          {cumplesProximos.map((x, i) => (
            <div key={i} className="flex items-center justify-between gap-2 py-1.5 border-b border-black/5 last:border-0">
              <div className="min-w-0 text-sm">
                <span className="font-medium">{x.cl.nombre}</span>
                <span className="text-xs opacity-60"> · {x.quien || "cumple"} · {x.dias === 0 ? "¡hoy!" : x.dias === 1 ? "mañana" : `en ${x.dias} días`}</span>
              </div>
              <a
                href={waLink(x.cl.telefono, msgCumple(x))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => guardarExtra(x.cl.key, { ultimoContacto: hoy, nombre: extras[x.cl.key]?.nombre })}
                className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-full shrink-0"
                style={{ background: PALETTE.vino, color: PALETTE.chalk }}
              >
                <MessageCircle size={13} /> Escribir
              </a>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between mb-1">
          <div className="text-xs font-semibold">💤 Clientes que hace tiempo no piden</div>
          <select value={diasDormido} onChange={(e) => setDiasDormido(Number(e.target.value))} className="text-xs px-2 py-1 rounded bg-black/5">
            <option value={30}>30+ días</option>
            <option value={60}>60+ días</option>
            <option value={90}>90+ días</option>
            <option value={180}>6+ meses</option>
          </select>
        </div>
        {dormidos.length === 0 && <div className="text-xs opacity-60">Nadie por ahora.</div>}
        <div className="space-y-1">
          {dormidos.slice(0, 10).map((cl) => (
            <div key={cl.key} className="flex items-center justify-between gap-2 py-1.5 border-b border-black/5 last:border-0">
              <div className="min-w-0 text-sm">
                <span className="font-medium">{cl.nombre}</span>
                <span className="text-xs opacity-60"> · último pedido hace {diasEntre(cl.ultimo, hoy)} días</span>
              </div>
              <a
                href={waLink(cl.telefono, msgDormido(cl))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => guardarExtra(cl.key, { ultimoContacto: hoy, nombre: extras[cl.key]?.nombre })}
                className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-full shrink-0"
                style={{ background: PALETTE.vino, color: PALETTE.chalk }}
              >
                <MessageCircle size={13} /> Escribir
              </a>
            </div>
          ))}
        </div>
        {dormidos.length > 10 && <div className="text-[11px] opacity-60 mt-1">Y {dormidos.length - 10} más. Al escribirle a alguien, se saca de la lista por 30 días.</div>}
        {dormidos.length > 0 && dormidos.length <= 10 && <div className="text-[11px] opacity-60 mt-1">Al escribirle a alguien, se saca de esta lista por 30 días.</div>}
      </Card>

      <Card>
        <div className="text-sm font-semibold mb-1">Libreta de contactos ({lista.length})</div>
        <div className="text-xs opacity-60 mb-2">
          Acá están todos: alumnos del comedor, ocasionales, tortas, pizza y eventos. Se guarda en la nube, así que se ve igual desde cualquier teléfono o computadora con el link de la app.
        </div>
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre o teléfono…" className="w-full px-3 py-2 rounded-lg text-sm bg-black/5" />
        <div className="flex flex-wrap gap-2 mt-2">
          <button onClick={exportarVCF} className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full bg-black/10"><Download size={13} /> Bajar contactos al teléfono (.vcf) · {conTel.length}</button>
          <button onClick={exportarCSV} className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full bg-black/10"><Download size={13} /> Planilla (.csv)</button>
        </div>
        <div className="flex flex-wrap gap-2 mt-2 mb-3">
          {FILTROS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFiltro(id)}
              className="text-xs px-3 py-1.5 rounded-full"
              style={{ background: filtro === id ? PALETTE.vino : "#0000000D", color: filtro === id ? PALETTE.chalk : PALETTE.cardText }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="space-y-1">
          {lista.map((cl) => {
            const abiertoAhora = abierto === cl.key;
            return (
              <div key={cl.key} className="border-b border-black/5 last:border-0 py-2">
                <button className="w-full flex items-center justify-between text-left gap-2" onClick={() => setAbierto(abiertoAhora ? null : cl.key)}>
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{cl.nombre}</div>
                    <div className="text-xs opacity-60">
                      {cl.prospecto && cl.pedidos.length === 0 && !cl.tipos.has("comedor")
                        ? `Prueba de menú · enviado ${fmtFechaCorta(cl.menuEnviado || hoy)}`
                        : [...cl.tipos].map((t) => ({ tortas: "Tortas", pinzas: "Pizza", eventos: "Eventos", comedor: "Comedor" }[t])).join(" · ") || "Sin pedidos aún"}
                      {cl.ultimo ? ` · último ${fmtFechaCorta(cl.ultimo)}` : ""}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs opacity-70">{cl.total > 0 ? fmtMoneda(cl.total) : ""}</div>
                </button>
                {abiertoAhora && (
                  <>
                    <div className="mt-2">
                      <a
                        href={waLink(cl.telefono, `¡Hola ${primerNombre(cl.nombre)}! `)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full"
                        style={{ background: PALETTE.vino, color: PALETTE.chalk }}
                      >
                        <MessageCircle size={13} /> WhatsApp
                      </a>
                      {!cl.telefono && <span className="text-xs opacity-60 ml-2">Sin teléfono cargado</span>}
                      {cl.prospecto && !cl.tipos.has("comedor") && (
                        <button
                          onClick={async () => {
                            await pasarAAlumno(cl.nombre, "", cl.telefono || "");
                            await guardarExtra(cl.key, { prospecto: false, nombre: extras[cl.key]?.nombre });
                          }}
                          className="ml-2 text-xs px-3 py-1.5 rounded-full"
                          style={{ background: `${PALETTE.mostaza}`, color: "#2A1B05" }}
                        >
                          Pasar a alumno del comedor
                        </button>
                      )}
                    </div>
                    <FichaCliente
                      key={cl.key}
                      cliente={cl}
                      extra={extras[cl.key] || {}}
                      onGuardar={(patch) => guardarExtra(cl.key, { ...patch, nombre: extras[cl.key]?.nombre })}
                      onQuitar={() => { quitarExtra(cl.key); setAbierto(null); }}
                      esManualSinPedidos={cl.manualSinPedidos}
                    />
                  </>
                )}
              </div>
            );
          })}
          {lista.length === 0 && <div className="text-sm opacity-60">No hay clientes para mostrar.</div>}
        </div>
      </Card>

      <Card>
        <div className="text-sm font-semibold mb-2">Agregar un contacto nuevo</div>
        <div className="text-xs opacity-60 mb-2">Para alguien que todavía no pidió nada (una consulta, un contacto de una amiga…).</div>
        <div className="flex gap-2">
          <input value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Nombre" className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <input value={nuevoTel} onChange={(e) => setNuevoTel(e.target.value)} placeholder="Teléfono" inputMode="tel" className="w-32 px-3 py-2 rounded-lg text-sm bg-black/5" />
          <button onClick={agregarManual} className="px-3 py-2 rounded-lg" style={{ background: PALETTE.vino, color: PALETTE.chalk }}>
            <Plus size={16} />
          </button>
        </div>
      </Card>
    </div>
  );
}

export { PALETTE, DIAS, DIA_LABEL, getWeekRange, menuParaSemana, fmtMoneda, fmtRango, fmtFecha, todayISO, addDays, waLink, useGoogleFonts };
