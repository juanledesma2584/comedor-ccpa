import React, { useState, useEffect } from "react";
import { Check, Loader2 } from "lucide-react";
import { PALETTE, DIAS, DIA_LABEL, getWeekRange, menuParaSemana, fmtMoneda, fmtRango, useGoogleFonts } from "./App.jsx";

// Página pública y simple para que cada familia marque el menú de la semana.
// No es la app de Ale: solo ve el nombre de SU hijo/a (por el token del link) y el menú.
// Lo que envían se guarda como "pedido recibido" y Ale lo revisa y aprueba en la app.

async function leer(key) {
  try {
    const res = await window.storage.get(key, false);
    return res ? JSON.parse(res.value) : null;
  } catch (e) {
    return null;
  }
}

export default function PedidoForm() {
  useGoogleFonts();
  const params = new URLSearchParams(window.location.search);
  const semana = params.get("s") || "";
  const token = params.get("t") || "";

  const [estado, setEstado] = useState("cargando"); // cargando | form | enviado | error
  const [mensajeError, setMensajeError] = useState("");
  const [alumno, setAlumno] = useState(null);
  const [plantilla, setPlantilla] = useState(null);
  const [elecciones, setElecciones] = useState({}); // dia -> { idx, nombre } | { ausente: true }
  const [enviando, setEnviando] = useState(false);
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [telNuevo, setTelNuevo] = useState("");
  const [claveEnvio] = useState(() => Math.random().toString(36).slice(2, 10));
  const general = token === "nuevo";

  const rango = /^\d{4}-\d{2}-\d{2}$/.test(semana) ? getWeekRange(semana) : null;
  const semanaValida = rango && rango.start === semana;

  useEffect(() => {
    (async () => {
      if (!semanaValida || !token) {
        setMensajeError("Este link no es válido. Pedile a Ale que te lo envíe de nuevo.");
        setEstado("error");
        return;
      }
      if (general) {
        // Link general: no identifica a nadie, solo muestra el menú; el nombre se pide al final.
        const menusG = await leer("menus-semanales");
        setAlumno({ nombre: "", id: null });
        setPlantilla(menuParaSemana(menusG || {}, semana));
        setEstado("form");
        return;
      }
      const [alumnos, menus, previo, extras] = await Promise.all([
        leer("alumnos"),
        leer("menus-semanales"),
        leer(`pedidoweb:${semana}:${token}`),
        leer("clientes-extra"),
      ]);
      // Puede ser un alumno o un contacto de prueba (que todavía no es alumno)
      const a =
        (alumnos || []).find((x) => x.token === token) ||
        Object.values(extras || {}).find((x) => x.token && x.token === token && x.nombre);
      if (!a) {
        setMensajeError("Este link no es válido. Pedile a Ale que te lo envíe de nuevo.");
        setEstado("error");
        return;
      }
      setAlumno(a);
      setPlantilla(menuParaSemana(menus || {}, semana));
      if (previo && previo.elecciones) setElecciones(previo.elecciones);
      setEstado("form");
    })();
  }, []);

  const diasConMenu = plantilla ? DIAS.filter((d) => (plantilla[d] || []).length > 0) : [];
  const respondidos = diasConMenu.filter((d) => elecciones[d]).length;

  const elegir = (dia, valor) => setElecciones((prev) => ({ ...prev, [dia]: valor }));
  const limpiar = (dia) =>
    setElecciones((prev) => {
      const n = { ...prev };
      delete n[dia];
      return n;
    });

  const enviar = async () => {
    setEnviando(true);
    try {
      const soloDiasValidos = {};
      diasConMenu.forEach((d) => {
        if (elecciones[d]) soloDiasValidos[d] = elecciones[d];
      });
      const valor = {
        tipo: "pedidoweb",
        token,
        alumnoId: alumno.id || null,
        ...(general ? { nombreNuevo: nombreNuevo.trim(), telefonoNuevo: telNuevo.trim() } : {}),
        semana,
        elecciones: soloDiasValidos,
        enviado: new Date().toISOString(),
        estado: "pendiente",
      };
      const claveGuardado = general ? `pedidoweb:${semana}:nuevo-${claveEnvio}` : `pedidoweb:${semana}:${token}`;
      await window.storage.set(claveGuardado, JSON.stringify(valor), false);
      setEstado("enviado");
    } catch (e) {
      setMensajeError("No se pudo enviar. Revisá tu conexión e intentá de nuevo.");
    }
    setEnviando(false);
  };

  const Contenedor = ({ children }) => (
    <div style={{ background: PALETTE.bg, fontFamily: "'Work Sans', sans-serif", minHeight: "100vh" }} className="pb-10">
      <div className="max-w-xl mx-auto px-4 pt-6">
        <div className="text-center mb-5">
          <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", color: PALETTE.mostaza }} className="text-3xl font-bold">
            Serafini
          </div>
          <div style={{ color: PALETTE.chalkMuted }} className="text-xs tracking-wide uppercase mt-1">
            Comedor CCPA
          </div>
        </div>
        {children}
      </div>
    </div>
  );

  if (estado === "cargando") {
    return (
      <Contenedor>
        <div className="flex justify-center py-10" style={{ color: PALETTE.chalk }}>
          <Loader2 className="animate-spin" />
        </div>
      </Contenedor>
    );
  }

  if (estado === "error") {
    return (
      <Contenedor>
        <div className="p-4 rounded-2xl text-sm" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
          {mensajeError}
        </div>
      </Contenedor>
    );
  }

  if (estado === "enviado") {
    return (
      <Contenedor>
        <div className="p-5 rounded-2xl text-center" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
          <div className="flex justify-center mb-2"><Check size={36} style={{ color: PALETTE.vino }} /></div>
          <div className="text-lg font-semibold mb-1">¡Listo, pedido enviado!</div>
          <div className="text-sm opacity-80">
            Ale ya recibió lo que elegiste{general ? "" : ` para ${alumno.nombre}`}. Si te equivocaste, podés tocar «Volver a editar» y enviarlo de nuevo.
          </div>
          <button onClick={() => setEstado("form")} className="mt-4 text-sm underline">
            Volver a editar
          </button>
        </div>
      </Contenedor>
    );
  }

  return (
    <Contenedor>
      <div className="p-4 rounded-2xl mb-4" style={{ background: PALETTE.mostaza, color: "#2A1B05" }}>
        <div className="text-base font-semibold">{general ? "Menú de la semana" : `Menú para ${alumno.nombre}`}</div>
        <div className="text-sm capitalize">Semana: {fmtRango(rango.start, rango.end)}</div>
        <div className="text-xs mt-1 opacity-80">Tocá una opción por cada día. Si no viene, tocá «No viene».</div>
      </div>

      {diasConMenu.length === 0 && (
        <div className="p-4 rounded-2xl text-sm" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
          Esta semana todavía no tiene menú cargado. Probá de nuevo más tarde.
        </div>
      )}

      {diasConMenu.map((dia) => {
        const ops = plantilla[dia];
        const sel = elecciones[dia];
        return (
          <div key={dia} className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
            <div className="text-sm font-semibold mb-2">{DIA_LABEL[dia]}</div>
            <div className="space-y-2">
              {ops.map((op, i) => {
                const activo = sel && !sel.ausente && sel.idx === i;
                return (
                  <button
                    key={i}
                    onClick={() => (activo ? limpiar(dia) : elegir(dia, { idx: i, nombre: op.nombre }))}
                    className="w-full text-left px-3 py-3 rounded-xl flex items-center gap-3"
                    style={{
                      background: activo ? PALETTE.vino : "#0000000D",
                      color: activo ? PALETTE.chalk : PALETTE.cardText,
                      border: activo ? `2px solid ${PALETTE.mostaza}` : "2px solid transparent",
                    }}
                  >
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                      style={{ background: activo ? PALETTE.chalk : "#00000018", color: activo ? PALETTE.vino : PALETTE.cardText }}
                    >
                      {activo ? <Check size={14} /> : i + 1}
                    </span>
                    <span className="flex-1 text-sm">{op.nombre}</span>
                    {op.precio ? <span className="text-xs opacity-80 shrink-0">{fmtMoneda(op.precio)}</span> : null}
                  </button>
                );
              })}
              <button
                onClick={() => (sel && sel.ausente ? limpiar(dia) : elegir(dia, { ausente: true }))}
                className="w-full text-left px-3 py-3 rounded-xl flex items-center gap-3"
                style={{
                  background: sel && sel.ausente ? PALETTE.cardText : "#0000000D",
                  color: sel && sel.ausente ? PALETTE.chalk : PALETTE.cardText,
                  border: sel && sel.ausente ? `2px solid ${PALETTE.mostaza}` : "2px solid transparent",
                }}
              >
                <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold" style={{ background: sel && sel.ausente ? PALETTE.chalk : "#00000018", color: sel && sel.ausente ? PALETTE.cardText : PALETTE.cardText }}>
                  {sel && sel.ausente ? <Check size={14} /> : "✕"}
                </span>
                <span className="flex-1 text-sm">No viene</span>
              </button>
            </div>
          </div>
        );
      })}

      {diasConMenu.length > 0 && (
        <>
          {general && (
            <div className="p-4 rounded-2xl mb-3" style={{ background: PALETTE.card, color: PALETTE.cardText }}>
              <div className="text-sm font-semibold mb-2">¿Para quién es?</div>
              <input
                value={nombreNuevo}
                onChange={(e) => setNombreNuevo(e.target.value)}
                placeholder="Nombre de quien va a comer"
                className="w-full px-3 py-3 rounded-xl text-sm bg-black/5 mb-2"
              />
              <input
                value={telNuevo}
                onChange={(e) => setTelNuevo(e.target.value)}
                placeholder="Tu WhatsApp (opcional, para avisarte)"
                inputMode="tel"
                className="w-full px-3 py-3 rounded-xl text-sm bg-black/5"
              />
            </div>
          )}
          {mensajeError && <div className="text-sm mb-2" style={{ color: PALETTE.mostaza }}>{mensajeError}</div>}
          <button
            onClick={enviar}
            disabled={enviando || respondidos === 0 || (general && !nombreNuevo.trim())}
            className="w-full py-3 rounded-xl text-base font-semibold"
            style={{ background: PALETTE.mostaza, color: "#2A1B05", opacity: enviando || respondidos === 0 || (general && !nombreNuevo.trim()) ? 0.5 : 1 }}
          >
            {enviando ? "Enviando…" : general && !nombreNuevo.trim() ? "Escribí el nombre para enviar" : `Enviar pedido (${respondidos} de ${diasConMenu.length} días)`}
          </button>
        </>
      )}
    </Contenedor>
  );
}
