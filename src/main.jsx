import React from "react";
import ReactDOM from "react-dom/client";
import ComedorApp from "./App.jsx";
import PedidoForm from "./PedidoForm.jsx";
import PizzaForm from "./PizzaForm.jsx";
import { installStorage } from "./storage.js";
import "./index.css";

installStorage();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {(() => {
      const modo = new URLSearchParams(window.location.search).get("pedido");
      if (modo === "1") return <PedidoForm />;
      if (modo === "pizza") return <PizzaForm />;
      return <ComedorApp />;
    })()}
  </React.StrictMode>
);
