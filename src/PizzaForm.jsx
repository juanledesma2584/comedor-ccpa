import React, { useState, useEffect } from "react";
import { Check, Loader2, ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { PALETTE, fmtMoneda, fmtFecha, todayISO, addDays, useGoogleFonts } from "./App.jsx";

// Página pública para pedir pizzas para un evento: elegir fecha libre, sabores y cantidades.
// Lo que se envía queda como «solicitud» para que Ale lo confirme (no agenda nada solo).

async function leer(key) {
  try {
    const res = await window.storage.get(key, false);
    return res ? JSON.parse(res.value) : null;
  } catch (e) {
    return null;
  }
}

const NOMBRES_DIA = ["L", "M", "M", "J", "V", "S", "D"];

export function Calendario({ valor, onElegir, ocupadas, minimo }) {
  const hoy = todayISO();
  const [mes, setMes] = useState((valor || minimo || hoy).slice(0, 7)); // "YYYY-MM"
  const [anio, m] = mes.split("-").map(Number);
  const primero = new Date(anio, m - 1, 1, 12);
  const offset = (primero.getDay() + 6) % 7; // lunes = 0
  const diasMes = new Date(anio, m, 0).getDate();
  const celdas = [];
  for (let i = 0; i < offset; i++) celdas.push(null);
  for (let d = 1; d <= diasMes; d++) celdas.push(`${anio}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  const nombreMes = primero.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  const irMes = (delta) => {
    const d = new Date(anio, m - 1 + delta, 1, 12);
    setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <button onClick={() => irMes(-1)} aria-label="Mes anterior"><ChevronLeft size={20} /></button>
        <div className="text-sm font-semibold capitalize">{nombreMes}</div>
        <button onClick={() => irMes(1)} aria-label="Mes siguiente"><ChevronRight size={20} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] opacity-60 mb-1">
        {NOMBRES_DIA.map((d, i) => <div key={i}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {celdas.map((iso, i) => {
          if (!iso) return <div key={i} />;
          const antes = iso < minimo;
          const ocupado = ocupadas.includes(iso);
          const bloqueado = antes || ocupado;
          const elegido = valor === iso;
          return (
            <button
              key={iso}
              disabled={bloqueado}
              onClick={() => onElegir(iso)}
              className="relative aspect-square rounded-lg text-sm flex items-center justify-center"
              style={{
                background: elegido ? PALETTE.vino : bloqueado ? "transparent" : "#0000000D",
                color: elegido ? PALETTE.chalk : PALETTE.cardText,
                border: elegido ? `2px solid ${PALETTE.mostaza}` : bloqueado ? "1px dashed #00000033" : "1px solid #0000002A",
                opacity: bloqueado ? 0.45 : 1,
                textDecoration: ocupado ? "line-through" : "none",
              }}
            >
              {elegido ? <Check size={16} /> : Number(iso.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="text-[11px] opacity-70 mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <span>▢ Libre</span>
        <span style={{ textDecoration: "line-through" }}>12 Ocupado</span>
        <span>┄ No disponible (muy pronto o pasado)</span>
      </div>
    </div>
  );
}

export default function PizzaForm() {
  useGoogleFonts();
  const [estado, setEstado] = useState("cargando"); // cargando | form | enviado | error
  const [catalogo, setCatalogo] = useState(null);
  const [ocupadas, setOcupadas] = useState([]);
  const [fecha, setFecha] = useState("");
  const [cantidades, setCantidades] = useState({}); // id -> n
  const [nombre, setNombre] = useState("");
  const [tel, setTel] = useState("");
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [claveEnvio] = useState(() => Math.random().toString(36).slice(2, 10));

  useEffect(() => {
    (async () => {
      const [cat, disp] = await Promise.all([leer("catalogo-pizza"), leer("disponibilidad-pizza")]);
      if (!cat || !(cat.sabores || []).length) {
        setError("Por ahora no hay pedidos de pizza disponibles. Escribile a Ale por WhatsApp.");
        setEstado("error");
        return;
      }
      setCatalogo(cat);
      setOcupadas((disp && disp.ocupadas) || []);
      setEstado("form");
    })();
  }, []);

  if (estado === "cargando") {
    return (
      <Contenedor>
        <div className="flex justify-center py-10" style={{ color: PALETTE.chalk }}><Loader2 className="animate-spin" /></div>
      </Contenedor>
    );
  }
  if (estado === "error") {
    return (
      <Contenedor>
        <div className="p-4 rounded-2xl text-sm" style={{ background: PALETTE.card, color: PALETTE.cardText }}>{error}</div>
      </Contenedor>
    );
  }

  const sabores = catalogo.sabores;
  const minimoFecha = addDays(todayISO(), Number(catalogo.anticipacion) || 0);
  const items = sabores.filter((s) => (cantidades[s.id] || 0) > 0).map((s) => ({ id: s.id, nombre: s.nombre, precio: Number(s.precio) || 0, cantidad: cantidades[s.id] }));
  const totalPizzas = items.reduce((a, i) => a + i.cantidad, 0);
  const total = items.reduce((a, i) => a + i.precio * i.cantidad, 0);
  const faltaPrecio = items.some((i) => !i.precio);
  const minimoPizzas = Number(catalogo.minimo) || 0;
  const puedeEnviar = fecha && totalPizzas > 0 && totalPizzas >= minimoPizzas && nombre.trim() && !enviando;

  const cambiar = (id, delta) => setCantidades((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) + delta) }));

  const enviar = async () => {
    setEnviando(true);
    setError("");
    try {
      const valor = {
        tipo: "pizza",
        fecha,
        items,
        totalPizzas,
        total,
        nombre: nombre.trim(),
        telefono: tel.trim(),
        nota: nota.trim(),
        enviado: new Date().toISOString(),
        estado: "pendiente",
      };
      await window.storage.set(`solicitud:pizza:${claveEnvio}`, JSON.stringify(valor), false);
      setEstado("enviado");
    } catch (e) {
      setError("No se pudo enviar. Revisá tu conexión e intentá de nuevo.");
    }
    setEnviando(false);
  };

  if (estado === "enviado") {
    return (
      <Contenedor>
        <div className="p-5 rounded-2xl text-center" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
          <div className="flex justify-center mb-2"><Check size={36} style={{ color: PALETTE.vino }} /></div>
          <div className="text-lg font-semibold mb-1">¡Solicitud enviada!</div>
          <div className="text-sm opacity-80">
            Ale recibió tu pedido de {totalPizzas} pizza{totalPizzas === 1 ? "" : "s"} para el {fmtFecha(fecha)}. Te va a confirmar la fecha por WhatsApp.
          </div>
          <div className="text-xs opacity-60 mt-3">La fecha queda reservada recién cuando Ale te confirme.</div>
          <button onClick={() => setEstado("form")} className="mt-4 text-sm underline">Volver a editar</button>
        </div>
      </Contenedor>
    );
  }

  return (
    <Contenedor>
      <div className="p-4 rounded-2xl mb-4" style={{ background: PALETTE.mostaza, color: "#2A1B05" }}>
        <div className="text-base font-semibold">Pizza napolitana para tu evento</div>
        <div className="text-xs mt-1 opacity-80">1. Elegí la fecha · 2. Armá tu pedido · 3. Dejá tus datos</div>
      </div>

      <div className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
        <div className="text-sm font-semibold mb-2">1. Fecha del evento</div>
        <Calendario valor={fecha} onElegir={setFecha} ocupadas={ocupadas} minimo={minimoFecha} />
        {fecha && <div className="text-sm mt-3">Elegiste: <b className="capitalize">{fmtFecha(fecha)}</b></div>}
      </div>

      <div className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
        <div className="text-sm font-semibold mb-2">2. Tus pizzas</div>
        <div className="space-y-2">
          {sabores.map((s) => {
            const n = cantidades[s.id] || 0;
            return (
              <div key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl" style={{ background: n > 0 ? `${PALETTE.mostaza}44` : "#0000000D", border: n > 0 ? `2px solid ${PALETTE.mostaza}` : "2px solid transparent" }}>
                <div className="min-w-0">
                  <div className="text-sm font-medium">{s.nombre}</div>
                  <div className="text-xs opacity-70">{Number(s.precio) ? `${fmtMoneda(s.precio)} c/u` : "Precio a consultar"}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => cambiar(s.id, -1)} className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "#00000018" }} aria-label="Menos"><Minus size={16} /></button>
                  <span className="w-6 text-center text-sm font-semibold">{n}</span>
                  <button onClick={() => cambiar(s.id, 1)} className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: PALETTE.vino, color: PALETTE.chalk }} aria-label="Más"><Plus size={16} /></button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 text-sm">
          Total: <b>{totalPizzas} pizza{totalPizzas === 1 ? "" : "s"}</b>
          {total > 0 && <> · <b>{fmtMoneda(total)}</b></>}
        </div>
        {faltaPrecio && totalPizzas > 0 && <div className="text-xs opacity-70 mt-1">Algunos sabores no tienen precio cargado: Ale te lo confirma.</div>}
        {minimoPizzas > 0 && totalPizzas < minimoPizzas && <div className="text-xs mt-1" style={{ color: PALETTE.vino }}>El pedido mínimo es de {minimoPizzas} pizzas.</div>}
      </div>

      <div className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
        <div className="text-sm font-semibold mb-2">3. Tus datos</div>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre" className="w-full px-3 py-3 rounded-xl text-sm bg-black/5 mb-2" />
        <input value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Tu WhatsApp (para confirmarte)" inputMode="tel" className="w-full px-3 py-3 rounded-xl text-sm bg-black/5 mb-2" />
        <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={3} placeholder="Lugar, horario, ocasión, cuántas personas… (opcional)" className="w-full px-3 py-3 rounded-xl text-sm bg-black/5" />
      </div>

      <div className="p-3 rounded-2xl mb-3 text-xs" style={{ background: PALETTE.bgSoft, color: PALETTE.chalkMuted }}>
        Para personalizaciones o consultas especiales, escribile directamente a Ale por WhatsApp.
      </div>

      {error && <div className="text-sm mb-2" style={{ color: PALETTE.mostaza }}>{error}</div>}
      <button
        onClick={enviar}
        disabled={!puedeEnviar}
        className="w-full py-3 rounded-xl text-base font-semibold"
        style={{ background: PALETTE.mostaza, color: "#2A1B05", opacity: puedeEnviar ? 1 : 0.5 }}
      >
        {enviando ? "Enviando…" : !fecha ? "Elegí una fecha" : totalPizzas === 0 ? "Elegí al menos una pizza" : !nombre.trim() ? "Escribí tu nombre" : "Enviar solicitud"}
      </button>
    </Contenedor>
  );
}

function Contenedor({ children }) {
  return (
    <div style={{ background: PALETTE.bg, fontFamily: "'Work Sans', sans-serif", minHeight: "100vh" }} className="pb-10">
      <div className="max-w-xl mx-auto px-4 pt-6">
        <div className="text-center mb-5">
          <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: PALETTE.mostaza }} className="text-3xl font-bold">Serafini</div>
          <div style={{ color: PALETTE.chalkMuted }} className="text-xs tracking-wide uppercase mt-1">Pizza napolitana · Eventos</div>
        </div>
        {children}
      </div>
    </div>
  );
}
