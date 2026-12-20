import React from "react";
import { GuardiaReportes, ListaGanancias } from "@/components/stats/Reportes";

export default function GananciaTotal() {
  return <GuardiaReportes>{(empresaId) => <ListaGanancias empresaId={empresaId} ordenInicial="fecha" />}</GuardiaReportes>;
}
