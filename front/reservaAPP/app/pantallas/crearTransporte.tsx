import React from "react";
import { Redirect } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import TransporteForm from "@/components/forms/TransporteForm";

export default function CrearTransporte() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (!["usuarioMostrador", "usuarioEmpresa"].includes(userInfo.perfil)) return <Redirect href="/(tabs)" />;
  return <TransporteForm />;
}
