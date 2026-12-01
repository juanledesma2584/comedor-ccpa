import React from "react";
import ReactDOM from "react-dom/client";
import ComedorApp from "./App.jsx";
import PedidoForm from "./PedidoForm.jsx";
import { installStorage } from "./storage.js";
import "./index.css";

installStorage();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {new URLSearchParams(window.location.search).get("pedido") === "1" ? <PedidoForm /> : <ComedorApp />}
  </React.StrictMode>
);
