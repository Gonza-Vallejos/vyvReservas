import React, { useState } from "react";
import { Alert, Platform, Text, StyleSheet } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { Button, ChipGroup, FeedbackBanner, FormScreen, FormSection, InputField } from "@/components/ui";
import { crearVenta } from "@/services/ventaService";

type Forma = "Efectivo" | "Transferencia" | "Tarjeta de débito" | "Tarjeta de crédito" | "Otra";
const FORMAS: Forma[] = ["Efectivo", "Transferencia", "Tarjeta de débito", "Tarjeta de crédito", "Otra"];

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

export default function VentaReserva() {
  const { isLoading, userInfo } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (!["usuarioChofer", "usuarioMostrador"].includes(userInfo.perfil)) return <Redirect href="/(tabs)" />;
  return <VentaReservaContenido />;
}

function VentaReservaContenido() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const textSecondary = useThemeColor({}, "textSecondary");
  const [forma, setForma] = useState<Forma>("Efectivo");
  const [otra, setOtra] = useState("");
  const [errorOtra, setErrorOtra] = useState("");
  const [errorApi, setErrorApi] = useState("");
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setErrorApi("");
    const formaPago = forma === "Otra" ? otra.trim() : forma;
    if (!formaPago) {
      setErrorOtra("Indicá la forma de pago");
      return;
    }
    setGuardando(true);
    try {
      // Cantidad de pasajes, total, fecha y hora los calcula el servidor.
      await crearVenta({ reserva_id: Number(id), formaPago, descuento: 0 });
      avisar("Cobro registrado", "La reserva quedó confirmada.");
      if (router.canGoBack()) router.back();
      else router.replace("/(tabs)/choferReserva");
    } catch (err: any) {
      const data = err?.response?.data;
      setErrorApi(
        err?.response?.status === 403
          ? "Tu usuario no tiene permiso para registrar cobros."
          : data?.errors?.[0]?.msg || data?.message || "No se pudo registrar el cobro. Intentá de nuevo."
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <FormScreen
      footer={
        <Button variant="primary" size="lg" fullWidth loading={guardando} onPress={guardar}>
          Confirmar cobro
        </Button>
      }
    >
      {!!errorApi && <FeedbackBanner type="error" message={errorApi} onDismiss={() => setErrorApi("")} />}

      <FormSection titulo={`Reserva #${id}`} descripcion="El total se calcula solo según los pasajeros de la reserva.">
        <Text style={[styles.label, { color: textSecondary }]}>¿Cómo pagó?</Text>
        <ChipGroup<Forma>
          value={forma}
          onChange={(f) => {
            setForma(f);
            setErrorOtra("");
          }}
          options={FORMAS.map((f) => ({ key: f, label: f }))}
        />
        {forma === "Otra" && (
          <InputField
            label="Forma de pago"
            icon="wallet-outline"
            placeholder="Ej: Mercado Pago"
            maxLength={50}
            value={otra}
            onChangeText={(v) => {
              setOtra(v);
              setErrorOtra("");
            }}
            error={errorOtra}
            containerStyle={{ marginTop: 14 }}
            required
          />
        )}
      </FormSection>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "700", marginBottom: 8 },
});
