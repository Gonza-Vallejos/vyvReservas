import React from "react";
import { GuardiaReportes, ListaClientes } from "@/components/stats/Reportes";

export default function ClienteMasReservas() {
  return <GuardiaReportes>{(empresaId) => <ListaClientes empresaId={empresaId} ordenInicial="reservas" />}</GuardiaReportes>;
}
