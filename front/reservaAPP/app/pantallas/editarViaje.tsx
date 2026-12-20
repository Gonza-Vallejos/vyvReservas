import React from "react";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import ViajeForm from "@/components/forms/ViajeForm";

export default function EditarViaje() {
  const { userInfo, isLoading } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (!["usuarioMostrador", "usuarioEmpresa"].includes(userInfo.perfil)) return <Redirect href="/(tabs)" />;
  return <ViajeForm viajeId={Number(id)} />;
}
