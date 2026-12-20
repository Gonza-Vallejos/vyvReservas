import React from "react";
import { View, StyleSheet, ViewStyle } from "react-native";
import { useThemeColor } from "../Themed";

/**
 * Franja del color del encabezado que continúa debajo de él. Lo que va
 * después puede subirse con `marginTop` negativo para "montarse" encima,
 * como las tarjetas de resumen de las apps de billetera.
 */
export default function HeaderBand({ children, style }: { children?: React.ReactNode; style?: ViewStyle }) {
  const header = useThemeColor({}, "header");
  return <View style={[styles.band, { backgroundColor: header }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  band: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 20 },
});
