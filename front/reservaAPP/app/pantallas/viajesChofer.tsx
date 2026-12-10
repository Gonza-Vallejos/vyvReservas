import React, { useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { formatDate, formatTime } from "@/utils/dateFormatter";

interface Viaje {
  id: number;
  origenLocalidad: string;
  destinoLocalidad: string;
  fechaViaje: string;
  horarioSalida: string;
  precio: number;
}

export default function ChoferListaViajes() {
  const { viajes } = useLocalSearchParams();
  const router = useRouter();
  const { isLoading, logout, userInfo } = useAuth();

  // Convertimos el string de JSON a un array real
  let listaViajes: Viaje[] = [];

  try {
    listaViajes = viajes ? JSON.parse(viajes as string) : [];
  } catch (error) {
    console.error("Error al parsear los viajes:", error);
  }


  useEffect(() => {
    if (!isLoading) {
      if (!userInfo) {
        router.replace("/login");
      } else if (
        userInfo.perfil !== "usuarioMostrador" &&
        userInfo.perfil !== "usuarioChofer" &&
        userInfo.perfil !== "usuarioEmpresa"
      ) {
        router.replace("/(tabs)");
      }
    }
  }, [isLoading, userInfo]);

  if (isLoading || !userInfo) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Viajes asignados</Text>
      <FlatList
        data={listaViajes}
        keyExtractor={(_, index) => index.toString()}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text>Origen: {item.origenLocalidad}</Text>
            <Text>Destino: {item.destinoLocalidad}</Text>
            <Text>Fecha: {formatDate(item.fechaViaje)}</Text>
            <Text>Horario: {formatTime(item.horarioSalida)}</Text>
          </View>
        )}
        ListEmptyComponent={<Text>No hay viajes disponibles.</Text>}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: "#fff",
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 15,
  },
  card: {
    padding: 10,
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 5,
    marginBottom: 10,
  },
});
