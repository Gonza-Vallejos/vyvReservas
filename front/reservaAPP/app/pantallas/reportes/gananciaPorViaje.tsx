import React from "react";
import { GuardiaReportes, ListaGanancias } from "@/components/stats/Reportes";

export default function GananciaPorViaje() {
  return <GuardiaReportes>{(empresaId) => <ListaGanancias empresaId={empresaId} ordenInicial="neto" />}</GuardiaReportes>;
}
