import React from 'react';
import { Platform, View, useColorScheme } from 'react-native';
import { Tabs, Redirect } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import Colors from '@/constants/Colors';

type IconName = keyof typeof Ionicons.glyphMap;

/** Ícono de cada pestaña: [sin seleccionar, seleccionada]. */
const ICONOS: Record<string, [IconName, IconName]> = {
  index: ["home-outline", "home"],
  viajes: ["search-outline", "search"],
  reserva: ["ticket-outline", "ticket"],
  perfil: ["person-outline", "person"],
  usuarios: ["people-outline", "people"],
  empresaUsuarios: ["people-outline", "people"],
  choferViajes: ["map-outline", "map"],
  listarViajes: ["map-outline", "map"],
  choferReserva: ["reader-outline", "reader"],
  listarReservas: ["ticket-outline", "ticket"],
  listarTransportes: ["bus-outline", "bus"],
  crearEmpresa: ["add-circle-outline", "add-circle"],
  listarEmpresas: ["business-outline", "business"],
};

export default function TabLayout() {
  const { isLoggedIn, isLoading, userInfo } = useAuth();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];

  if (isLoading) return null;
  if (!isLoggedIn) return <Redirect href="/login" />;

  return (
    <Tabs
      screenOptions={({ route }) => ({
        tabBarShowLabel: true,
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopWidth: 0,
          height: Platform.OS === "ios" ? 88 : 68,
          paddingBottom: Platform.OS === "ios" ? 26 : 10,
          paddingTop: 8,
          elevation: 12,
          shadowColor: "#0F172A",
          shadowOpacity: 0.08,
          shadowOffset: { width: 0, height: -3 },
          shadowRadius: 10,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          marginTop: 4,
        },
        tabBarIcon: ({ color, focused }) => {
          const [outline, filled] = ICONOS[route.name] ?? ["ellipse-outline", "ellipse"];
          return (
            <View
              style={{
                width: 56,
                height: 30,
                borderRadius: 15,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: focused ? `${theme.primary}1F` : "transparent",
              }}
            >
              <Ionicons name={focused ? filled : outline} size={22} color={color} />
            </View>
          );
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Inicio" }} />

      <Tabs.Screen
        name="viajes"
        options={{
          title: "Viajes",
          href:
            userInfo?.perfil === "usuarioCliente" ||
            userInfo?.perfil === "cliente" ||
            userInfo?.perfil_id === 2
              ? undefined
              : null,
          lazy: true,
        }}
      />

      <Tabs.Screen
        name="reserva"
        options={{
          title: "Mis Reservas",
          href:
            userInfo?.perfil === "usuarioCliente" ||
            userInfo?.perfil === "cliente" ||
            userInfo?.perfil_id === 2
              ? undefined
              : null,
          lazy: true,
        }}
      />

      <Tabs.Screen
        name="perfil"
        options={{
          title: "Perfil",
          href:
            userInfo?.perfil === "usuarioCliente" ||
            userInfo?.perfil === "cliente" ||
            userInfo?.perfil_id === 2
              ? undefined
              : null,
          lazy: true,
        }}
      />

      <Tabs.Screen
        name="crearEmpresa"
        options={{
          title: "Nueva Empresa",
          href: userInfo?.perfil === "usuarioAdministrador" ? undefined : null,
          lazy: true,
        }}
      />

      <Tabs.Screen
        name="listarEmpresas"
        options={{
          title: "Ver Empresas",
          href: userInfo?.perfil === "usuarioAdministrador" ? undefined : null,
          lazy: true,
        }}
      />

      <Tabs.Screen
        name="usuarios"
        options={{
          title: "Usuarios",
          href: userInfo?.perfil === "usuarioAdministrador" ? undefined : null,
          lazy: true,
        }}
      />

      <Tabs.Screen
        name="choferViajes"
        options={{
          title: "Viajes",
          href: userInfo?.perfil === "usuarioChofer" ? undefined : null,
          lazy: true,
        }}
      />
      <Tabs.Screen
        name="choferReserva"
        options={{
          title: "Reservas",
          href: userInfo?.perfil === "usuarioChofer" ? undefined : null,
          lazy: true,
        }}
      />
      <Tabs.Screen
        name="listarViajes"
        options={{
          title: "Viajes",
          href:
            userInfo?.perfil === "usuarioEmpresa" ||
            userInfo?.perfil === "usuarioMostrador"
              ? undefined
              : null,
          lazy: true,
        }}
      />
      <Tabs.Screen
        name="listarReservas"
        options={{
          title: "Reservas",
          href:
            userInfo?.perfil === "usuarioEmpresa" ||
            userInfo?.perfil === "usuarioMostrador"
              ? undefined
              : null,
          lazy: true,
        }}
      />
      <Tabs.Screen
        name="listarTransportes"
        options={{
          title: "Transportes",
          href:
            userInfo?.perfil === "usuarioEmpresa" ||
            userInfo?.perfil === "usuarioMostrador"
              ? undefined
              : null,
          lazy: true,
        }}
      />
      <Tabs.Screen
        name="empresaUsuarios"
        options={{
          title: "Usuarios",
          href: userInfo?.perfil === "usuarioEmpresa" ? undefined : null,
          lazy: true,
        }}
      />
    </Tabs>
  );
}
