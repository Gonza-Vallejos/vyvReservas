import React from "react";
import { GuardiaReportes, ListaViajesPorTransporte } from "@/components/stats/Reportes";

export default function ViajesTransportes() {
  return <GuardiaReportes>{(empresaId) => <ListaViajesPorTransporte empresaId={empresaId} />}</GuardiaReportes>;
}
