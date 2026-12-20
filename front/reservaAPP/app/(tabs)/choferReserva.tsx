import React from "react";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import ListaViajesChofer, { ViajeChofer } from "@/components/chofer/ListaViajesChofer";
import { formatDate, formatTime } from "@/utils/dateFormatter";

const confirmar = (v: ViajeChofer) =>
  router.push({
    pathname: "/pantallas/confirmarReserva",
    params: {
      id: v.id,
      origen: v.origenLocalidad,
      destino: v.destinoLocalidad,
      fecha: formatDate(v.fechaViaje),
      hora: formatTime(v.horarioSalida),
    },
  });

const verPasajeros = (v: ViajeChofer) =>
  router.push({
    pathname: "/pantallas/choferListaPasajeros",
    params: { id: v.id, origen: v.origenLocalidad, destino: v.destinoLocalidad },
  });

export default function ChoferReserva() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (userInfo?.perfil !== "usuarioChofer") return <Redirect href="/(tabs)" />;
  return (
    <ListaViajesChofer
      kicker="Confirmar reservas"
      // Los viajes ya realizados no se pueden confirmar (igual que antes): solo se ven sus pasajeros.
      onPress={(v, realizado) => (realizado ? verPasajeros(v) : confirmar(v))}
      acciones={(v, realizado) =>
        realizado
          ? [{ icon: "people-outline", label: "Ver pasajeros", onPress: () => verPasajeros(v) }]
          : [{ icon: "checkmark-done-outline", label: "Confirmar reservas", onPress: () => confirmar(v) }]
      }
    />
  );
}
