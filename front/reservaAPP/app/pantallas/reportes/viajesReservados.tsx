import React from "react";
import { GuardiaReportes, ListaViajesReservados } from "@/components/stats/Reportes";

export default function ViajesReservados() {
  return <GuardiaReportes>{(empresaId) => <ListaViajesReservados empresaId={empresaId} />}</GuardiaReportes>;
}
