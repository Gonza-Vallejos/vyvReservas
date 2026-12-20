import React from "react";
import { GuardiaReportes, ListaReservasSinPago } from "@/components/stats/Reportes";

export default function ClientesVentasNoConfirmadas() {
  return <GuardiaReportes>{(empresaId) => <ListaReservasSinPago empresaId={empresaId} />}</GuardiaReportes>;
}
