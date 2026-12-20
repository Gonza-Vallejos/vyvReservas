import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, Alert, Platform } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { useAsyncData } from "@/hooks/useAsyncData";
import { Badge, Button, Card, ScreenContainer } from "@/components/ui";
import { obtenerComprobante, type Comprobante } from "@/services/ventaService";
import { generarHTMLComprobante, fechaCorta, horaCorta } from "@/utils/imprimirComprobante";
import { formatPrecio } from "@/utils/fechas";

/** Comprobante de pago de una reserva del cliente (pagada online o en mostrador). */
export default function ComprobanteScreen() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  return <ComprobanteContenido />;
}

function ComprobanteContenido() {
  const { reservaId } = useLocalSearchParams<{ reservaId: string }>();
  const [descargando, setDescargando] = useState(false);

  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const success = useThemeColor({}, "success");
  const primary = useThemeColor({}, "primary");
  const warning = useThemeColor({}, "warning");
  const borde = useThemeColor({}, "surfaceElevated");

  const cargar = useCallback(() => obtenerComprobante(Number(reservaId)), [reservaId]);
  const { data: c, loading, error, refetch } = useAsyncData<Comprobante>({
    fetchFn: cargar,
    dependencies: [reservaId],
    enabled: !!reservaId,
  });

  const descargar = async () => {
    if (!c) return;
    const html = generarHTMLComprobante(c);
    setDescargando(true);
    try {
      if (Platform.OS === "web") {
        const ventana = window.open("", "_blank");
        if (ventana) {
          ventana.document.write(html);
          ventana.document.close();
          ventana.onload = () => ventana.print();
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Comprobante de pago" });
      }
    } catch {
      Alert.alert("Error", "No se pudo generar el comprobante.");
    } finally {
      setDescargando(false);
    }
  };

  const Fila = ({ etiqueta, valor, fuerte }: { etiqueta: string; valor: string; fuerte?: boolean }) => (
    <View style={styles.fila}>
      <Text style={[styles.etiqueta, { color: textSecondary }]}>{etiqueta}</Text>
      <Text style={[fuerte ? styles.valorFuerte : styles.valor, { color: text }]}>{valor}</Text>
    </View>
  );

  return (
    <ScreenContainer loading={loading} error={error} onRetry={refetch} refreshing={loading} onRefresh={refetch} scrollEnabled>
      {c && (
        <View style={styles.contenido}>
          <Card>
            <View style={styles.estado}>
              <View style={[styles.icono, { backgroundColor: `${success}15` }]}>
                <Ionicons name="checkmark-circle-outline" size={36} color={success} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.titulo, { color: text }]}>Pago registrado</Text>
                <Text style={[styles.sub, { color: textSecondary }]}>
                  {c.medioPago === "online" ? "Pagaste con Mercado Pago" : "Pagaste en mostrador"} el {fechaCorta(c.fechaPago)}
                </Text>
              </View>
            </View>
            <View style={[styles.totalCaja, { backgroundColor: borde }]}>
              <Text style={[styles.sub, { color: textSecondary }]}>Total pagado</Text>
              <Text style={[styles.total, { color: text }]}>{formatPrecio(c.total)}</Text>
            </View>
          </Card>

          <Card>
            <Text style={[styles.seccion, { color: text }]}>Viaje</Text>
            <View style={styles.ruta}>
              <Ionicons name="location" size={18} color={primary} />
              <Text style={[styles.rutaTexto, { color: text }]}>{c.viaje.origenLocalidad}</Text>
              <Ionicons name="arrow-forward" size={16} color={textSecondary} />
              <Ionicons name="location" size={18} color={warning} />
              <Text style={[styles.rutaTexto, { color: text }]}>{c.viaje.destinoLocalidad}</Text>
            </View>
            <Fila etiqueta="Fecha" valor={fechaCorta(c.viaje.fechaViaje)} />
            <Fila etiqueta="Salida" valor={`${horaCorta(c.viaje.horarioSalida)} hs`} />
            {!!c.empresa?.nombre && <Fila etiqueta="Empresa" valor={c.empresa.nombre} />}
          </Card>

          <Card>
            <View style={styles.cabeceraSeccion}>
              <Text style={[styles.seccion, { color: text }]}>Pasajeros</Text>
              <Badge variant="neutral">{c.pasajeros.length}</Badge>
            </View>
            {c.pasajeros.map((p, i) => (
              <View key={`${p.dni}-${i}`} style={[styles.pasajero, i > 0 && { borderTopWidth: 1, borderTopColor: borde }]}>
                <Text style={[styles.nombre, { color: text }]}>
                  {p.nombre} {p.apellido}
                </Text>
                <Text style={[styles.sub, { color: textSecondary }]}>
                  DNI {p.dni}
                  {p.numeroAsiento ? ` · Asiento ${p.numeroAsiento}` : ""}
                </Text>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={[styles.seccion, { color: text }]}>Pago</Text>
            <Fila etiqueta="Reserva N°" valor={String(c.reservaId)} />
            <Fila etiqueta="Forma de pago" valor={c.formaPago} />
            {!!c.operacion && <Fila etiqueta="Operación N°" valor={c.operacion} />}
            <Fila etiqueta="Subtotal" valor={formatPrecio(c.subTotal)} />
            {!!c.descuento && <Fila etiqueta="Descuento" valor={`-${formatPrecio(c.descuento)}`} />}
            <Fila etiqueta="Total" valor={formatPrecio(c.total)} fuerte />
          </Card>

          <Button variant="primary" size="lg" fullWidth icon="download-outline" loading={descargando} onPress={descargar}>
            Descargar PDF
          </Button>
          <Text style={[styles.nota, { color: textSecondary }]}>Comprobante de pago. No válido como factura.</Text>
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 12 },
  flex: { flex: 1 },
  estado: { flexDirection: "row", alignItems: "center", gap: 12 },
  icono: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  titulo: { fontSize: 18, fontWeight: "700" },
  sub: { fontSize: 13, marginTop: 2 },
  totalCaja: { marginTop: 14, borderRadius: 12, padding: 12, alignItems: "center" },
  total: { fontSize: 26, fontWeight: "800", marginTop: 2 },
  seccion: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
  cabeceraSeccion: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  ruta: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 8 },
  rutaTexto: { fontSize: 15, fontWeight: "600" },
  fila: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, gap: 12 },
  etiqueta: { fontSize: 14 },
  valor: { fontSize: 14, flexShrink: 1, textAlign: "right" },
  valorFuerte: { fontSize: 15, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  pasajero: { paddingVertical: 8 },
  nombre: { fontSize: 15, fontWeight: "700" },
  nota: { fontSize: 12, textAlign: "center" },
});
