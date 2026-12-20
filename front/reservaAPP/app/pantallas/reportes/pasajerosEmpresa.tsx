import React from "react";
import { GuardiaReportes, ListaPasajerosEmpresa } from "@/components/stats/Reportes";

export default function PasajerosEmpresa() {
  return <GuardiaReportes>{(empresaId) => <ListaPasajerosEmpresa empresaId={empresaId} />}</GuardiaReportes>;
}
