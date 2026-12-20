import React from "react";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import ListaViajesChofer, { ViajeChofer } from "@/components/chofer/ListaViajesChofer";

const verPasajeros = (v: ViajeChofer) =>
  router.push({
    pathname: "/pantallas/choferListaPasajeros",
    params: { id: v.id, origen: v.origenLocalidad, destino: v.destinoLocalidad },
  });

const verRecorrido = (v: ViajeChofer) =>
  router.push({
    pathname: "/pantallas/recorridoViaje" as any,
    params: { id: String(v.id), origen: v.origenLocalidad, destino: v.destinoLocalidad },
  });

export default function ChoferViajes() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (userInfo?.perfil !== "usuarioChofer") return <Redirect href="/(tabs)" />;
  return (
    <ListaViajesChofer
      kicker="Mis viajes"
      onPress={(v) => verPasajeros(v)}
      acciones={(v) => [
        { icon: "people-outline", label: "Pasajeros", onPress: () => verPasajeros(v) },
        { icon: "map-outline", label: "Recorrido", onPress: () => verRecorrido(v) },
      ]}
    />
  );
}
