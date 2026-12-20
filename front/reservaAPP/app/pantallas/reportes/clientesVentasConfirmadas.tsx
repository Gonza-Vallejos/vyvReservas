import React from "react";
import { GuardiaReportes, ListaClientes } from "@/components/stats/Reportes";

export default function ClientesVentasConfirmadas() {
  return <GuardiaReportes>{(empresaId) => <ListaClientes empresaId={empresaId} ordenInicial="monto" />}</GuardiaReportes>;
}
