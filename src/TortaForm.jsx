import React, { useState, useEffect } from "react";
import { Check, Loader2, Minus, Plus, MessageCircle } from "lucide-react";
import { PALETTE, fmtMoneda, fmtFecha, todayISO, addDays, useGoogleFonts, waLink } from "./App.jsx";
import { Calendario } from "./PizzaForm.jsx";

// Página pública para pedir una torta: fecha libre, masa, relleno, color del decorado y peso.
// Lo que se envía queda como «solicitud» que Ale confirma (no agenda nada solo).

async function leer(key) {
  try {
    const res = await window.storage.get(key, false);
    return res ? JSON.parse(res.value) : null;
  } catch (e) {
    return null;
  }
}

function Opciones({ titulo, lista, valor, onElegir, extra }) {
  if (!lista || lista.length === 0) return null;
  return (
    <div className="mb-3">
      <div className="text-xs font-semibold mb-1">{titulo}</div>
      <div className="space-y-2">
        {lista.map((o) => {
          const activo = valor === o.nombre;
          return (
            <button
              key={o.id}
              onClick={() => onElegir(activo ? "" : o.nombre)}
              className="w-full text-left px-3 py-3 rounded-xl flex items-center gap-3 text-sm"
              style={{
                background: activo ? PALETTE.vino : "#0000000D",
                color: activo ? PALETTE.chalk : PALETTE.cardText,
                border: activo ? `2px solid ${PALETTE.mostaza}` : "2px solid transparent",
              }}
            >
              <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ background: activo ? PALETTE.chalk : "#00000018", color: activo ? PALETTE.vino : PALETTE.cardText }}>
                {activo ? <Check size={14} /> : null}
              </span>
              <span className="flex-1">{o.nombre}</span>
              {extra && extra(o) ? <span className="text-xs opacity-80 shrink-0">{extra(o)}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function TortaForm() {
  useGoogleFonts();
  const [estado, setEstado] = useState("cargando");
  const [catalogo, setCatalogo] = useState(null);
  const [ocupadas, setOcupadas] = useState([]);
  const [fecha, setFecha] = useState("");
  const [masa, setMasa] = useState("");
  const [relleno, setRelleno] = useState("");
  const [color, setColor] = useState("");
  const [kg, setKg] = useState(2);
  const [nombre, setNombre] = useState("");
  const [tel, setTel] = useState("");
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [claveEnvio] = useState(() => Math.random().toString(36).slice(2, 10));

  useEffect(() => {
    (async () => {
      const [cat, disp] = await Promise.all([leer("catalogo-tortas"), leer("disponibilidad-tortas")]);
      const hayPrecio = cat && (Number(cat.precioKg) || Number(cat.precio1kg) || (cat.masas || []).some((m) => Number(m.precioKg) || Number(m.precio1kg)));
      if (!hayPrecio) {
        setError("Por ahora no hay pedidos de tortas disponibles por acá. Escribile a Ale por WhatsApp.");
        setEstado("error");
        return;
      }
      setCatalogo(cat);
      setOcupadas((disp && disp.ocupadas) || []);
      setKg(Math.max(2, Number(cat.minimoKg) || 2));
      setEstado("form");
    })();
  }, []);

  if (estado === "cargando") {
    return <Contenedor><div className="flex justify-center py-10" style={{ color: PALETTE.chalk }}><Loader2 className="animate-spin" /></div></Contenedor>;
  }
  if (estado === "error") {
    return <Contenedor><div className="p-4 rounded-2xl text-sm" style={{ background: PALETTE.card, color: PALETTE.cardText }}>{error}</div></Contenedor>;
  }

  const minKg = Math.max(2, Number(catalogo.minimoKg) || 2);
  const masaObj = (catalogo.masas || []).find((m) => m.nombre === masa);
  const hayMasas = (catalogo.masas || []).length > 0;
  // Precio de la masa elegida; si no tiene el suyo, vale el general.
  const preciosDe = (m) => ({ kg: Number((m && m.precioKg) || 0) || Number(catalogo.precioKg) || 0, uno: Number((m && m.precio1kg) || 0) || Number(catalogo.precio1kg) || 0 });
  const { kg: precioKg, uno: precio1 } = preciosDe(masaObj);
  const puede1 = precio1 > 0;
  const minimoPermitido = puede1 ? 1 : minKg;
  const kgValido = kg === 1 ? puede1 : kg >= minKg && precioKg > 0;
  const total = kg === 1 ? precio1 : kg * precioKg;
  const elegirMasa = (v) => {
    setMasa(v);
    const m = (catalogo.masas || []).find((x) => x.nombre === v);
    if (kg === 1 && !(preciosDe(m).uno > 0)) setKg(minKg);
  };
  const precioPorKgAplicado = kg === 1 ? precio1 : precioKg;
  const minimoFecha = addDays(todayISO(), Number(catalogo.anticipacion) || 0);
  const falta = (l, v) => (l || []).length > 0 && !v;
  const puedeEnviar = fecha && kgValido && nombre.trim() && !falta(catalogo.masas, masa) && !falta(catalogo.rellenos, relleno) && !falta(catalogo.colores, color) && !enviando;

  const cambiarKg = (d) => {
    let n = kg + d;
    if (d > 0 && kg === 1) n = minKg;
    else if (d < 0 && kg === minKg && puede1) n = 1;
    else if (d < 0 && n < minKg) n = minKg;
    if (n === 1 && !puede1) n = minKg;
    setKg(Math.max(1, n));
  };

  const enviar = async () => {
    setEnviando(true);
    setError("");
    try {
      const valor = {
        tipo: "torta", fecha, masa, relleno, color, pesoKg: kg, precioKg: precioPorKgAplicado, total,
        nombre: nombre.trim(), telefono: tel.trim(), nota: nota.trim(),
        enviado: new Date().toISOString(), estado: "pendiente",
      };
      await window.storage.set(`solicitud:torta:${claveEnvio}`, JSON.stringify(valor), false);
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
          <div className="text-sm opacity-80">Ale recibió tu pedido de torta de {kg} kg para el {fmtFecha(fecha)}. Te va a confirmar por WhatsApp.</div>
          <div className="text-xs opacity-60 mt-3">La fecha queda reservada recién cuando Ale te confirme.</div>
          <button onClick={() => setEstado("form")} className="mt-4 text-sm underline">Volver a editar</button>
        </div>
      </Contenedor>
    );
  }

  const waAle = catalogo.whatsapp ? waLink(catalogo.whatsapp, "Hola Ale! Quiero consultarte por una torta con una personalización especial 🎂") : "";

  return (
    <Contenedor>
      <div className="p-4 rounded-2xl mb-4" style={{ background: PALETTE.mostaza, color: "#2A1B05" }}>
        <div className="text-base font-semibold">Armá tu torta</div>
        <div className="text-xs mt-1 opacity-80">1. Fecha · 2. Tu torta · 3. Tus datos</div>
        {(Number(catalogo.anticipacion) || 0) > 0 && <div className="text-xs mt-1 opacity-80">Pedí con al menos {catalogo.anticipacion} días de anticipación.</div>}
      </div>

      <div className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
        <div className="text-sm font-semibold mb-2">1. Fecha de entrega</div>
        <Calendario valor={fecha} onElegir={setFecha} ocupadas={ocupadas} minimo={minimoFecha} />
        {fecha && <div className="text-sm mt-3">Elegiste: <b className="capitalize">{fmtFecha(fecha)}</b></div>}
      </div>

      <div className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
        <div className="text-sm font-semibold mb-2">2. Tu torta</div>
        <Opciones titulo="Masa" lista={catalogo.masas} valor={masa} onElegir={elegirMasa} extra={(o) => (preciosDe(o).kg ? `${fmtMoneda(preciosDe(o).kg)} por kg` : "")} />
        <Opciones titulo="Relleno" lista={catalogo.rellenos} valor={relleno} onElegir={setRelleno} />
        <Opciones titulo="Color del decorado" lista={catalogo.colores} valor={color} onElegir={setColor} />
        <div className="text-xs font-semibold mb-1">Peso</div>
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/5">
          <div>
            <div className="text-sm font-medium">{kg} kg</div>
            <div className="text-xs opacity-70">
              {hayMasas && !masa ? "Elegí la masa para ver el precio" : kg === 1 ? "Precio especial de 1 kg" : `${fmtMoneda(precioKg)} por kg`}
              {minKg > 1 ? ` · desde ${minKg} kg a precio por kg` : ""}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => cambiarKg(-1)} disabled={kg <= minimoPermitido} className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "#00000018", opacity: kg <= minimoPermitido ? 0.4 : 1 }} aria-label="Menos kilos"><Minus size={16} /></button>
            <span className="w-6 text-center text-sm font-semibold">{kg}</span>
            <button onClick={() => cambiarKg(1)} className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: PALETTE.vino, color: PALETTE.chalk }} aria-label="Más kilos"><Plus size={16} /></button>
          </div>
        </div>
        <div className="mt-3 text-sm">Total: <b>{hayMasas && !masa ? "—" : fmtMoneda(total)}</b></div>
      </div>

      <div className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
        <div className="text-sm font-semibold mb-2">3. Tus datos</div>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre" className="w-full px-3 py-3 rounded-xl text-sm bg-black/5 mb-2" />
        <input value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Tu WhatsApp (para confirmarte)" inputMode="tel" className="w-full px-3 py-3 rounded-xl text-sm bg-black/5 mb-2" />
        <textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={3} placeholder="Cumpleañero/a, texto o dedicatoria, hora de entrega… (opcional)" className="w-full px-3 py-3 rounded-xl text-sm bg-black/5" />
      </div>

      <div className="p-3 rounded-2xl mb-3 text-xs" style={{ background: PALETTE.bgSoft, color: PALETTE.chalkMuted }}>
        <div className="mb-2">¿Querés algo más personalizado (otro sabor, figuras, tema)? Escribile directamente a Ale.</div>
        {waAle && (
          <a href={waAle} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold" style={{ background: PALETTE.chalk, color: PALETTE.cardText }}>
            <MessageCircle size={15} /> Para más personalizaciones, contactar por WhatsApp
          </a>
        )}
      </div>

      {error && <div className="text-sm mb-2" style={{ color: PALETTE.mostaza }}>{error}</div>}
      <button onClick={enviar} disabled={!puedeEnviar} className="w-full py-3 rounded-xl text-base font-semibold" style={{ background: PALETTE.mostaza, color: "#2A1B05", opacity: puedeEnviar ? 1 : 0.5 }}>
        {enviando ? "Enviando…" : !fecha ? "Elegí una fecha" : falta(catalogo.masas, masa) ? "Elegí la masa" : falta(catalogo.rellenos, relleno) ? "Elegí el relleno" : falta(catalogo.colores, color) ? "Elegí el color" : !nombre.trim() ? "Escribí tu nombre" : "Enviar solicitud"}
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
          <div style={{ color: PALETTE.chalkMuted }} className="text-xs tracking-wide uppercase mt-1">Tortas · Pastelería</div>
        </div>
        {children}
      </div>
    </div>
  );
}
