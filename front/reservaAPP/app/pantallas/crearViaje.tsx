import React from "react";
import { Redirect } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import ViajeForm from "@/components/forms/ViajeForm";

export default function CrearViaje() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (!["usuarioMostrador", "usuarioEmpresa"].includes(userInfo.perfil)) return <Redirect href="/(tabs)" />;
  return <ViajeForm />;
}
