import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, Linking, Pressable } from "react-native";
import { Redirect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "../Themed";
import { Card, ListRow } from "@/components/ui";
import ReporteBase, { NOTA_PAGOS, OrdenReporte, ResumenFila } from "./ReporteBase";
import {
  obtenerGananciaTotalPorEmpresa,
  obtenerClientesConMasReservasPorEmpresa,
  obtenerViajesMasReservadosPorEmpresa,
  obtenerViajesPorTransporteDeEmpresa,
  obtenerPasajerosPorEmpresa,
  obtenerUsuariosConReservasSinVenta,
} from "@/services/reportesService";
import { formatDate, formatTime } from "@/utils/dateFormatter";
import { claveViaje, diaDe, formatPrecio } from "@/utils/fechas";

const n = (x: unknown) => Number(x) || 0;
const plural = (c: number, uno: string, varios: string) => `${c.toLocaleString("es-AR")} ${c === 1 ? uno : varios}`;
const ruta = (v: any) => `${v?.origenLocalidad ?? "?"} → ${v?.destinoLocalidad ?? "?"}`;
const cuando = (v: any) => [formatDate(v?.fechaViaje), v?.horarioSalida ? `${formatTime(v.horarioSalida)} hs` : ""].filter(Boolean).join(" · ");
const nombre = (u: any) => [u?.nombre, u?.apellido].filter(Boolean).join(" ") || u?.usuario || "Sin nombre";

/** Solo el dueño de la empresa ve los reportes. */
export function useEmpresaReportes(): { permitido: boolean | null; empresaId: number } {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return { permitido: null, empresaId: 0 };
  return { permitido: userInfo?.perfil === "usuarioEmpresa", empresaId: Number(userInfo?.empresa_id) };
}

export function GuardiaReportes({ children }: { children: (empresaId: number) => React.ReactNode }) {
  const { permitido, empresaId } = useEmpresaReportes();
  if (permitido === null) return null;
  if (!permitido) return <Redirect href="/(tabs)" />;
  return <>{children(empresaId)}</>;
}

/* ----------------------------- Ganancias ----------------------------- */

const ORDEN_GANANCIA: OrdenReporte<any>[] = [
  { key: "neto", label: "Mayor ganancia", comparar: (a, b) => n(b.totalGanancia) - n(a.totalGanancia) },
  { key: "fecha", label: "Más recientes", comparar: (a, b) => claveViaje(b).localeCompare(claveViaje(a)) },
  { key: "pagos", label: "Más pagos", comparar: (a, b) => n(b.cantidadPagos) - n(a.cantidadPagos) },
];

export function ListaGanancias({ empresaId, ordenInicial }: { empresaId: number; ordenInicial: "neto" | "fecha" }) {
  const primary = useThemeColor({}, "primary");
  const ordenes = ordenInicial === "fecha" ? [ORDEN_GANANCIA[1], ORDEN_GANANCIA[0], ORDEN_GANANCIA[2]] : ORDEN_GANANCIA;
  const cargar = useCallback(async () => (await obtenerGananciaTotalPorEmpresa(empresaId))?.viajes ?? [], [empresaId]);
  return (
    <ReporteBase<any>
      cargar={cargar}
      clave={(v) => v.id}
      textos={(v) => [v.origenLocalidad, v.destinoLocalidad, v.MedioTransporte?.nombre, v.MedioTransporte?.patente, formatDate(v.fechaViaje)]}
      placeholder="Buscar por ciudad, transporte o patente"
      dia={(v) => diaDe(v)}
      ordenes={ordenes}
      resumen={(vs) => {
        const recaudado = vs.reduce((s, v) => s + n(v.totalRecaudado), 0);
        const neto = vs.reduce((s, v) => s + n(v.totalGanancia), 0);
        return (
          <ResumenFila
            datos={[
              { etiqueta: "Recaudado", valor: formatPrecio(recaudado) },
              { etiqueta: "Neto empresa", valor: formatPrecio(neto) },
              { etiqueta: "Pagos", valor: vs.reduce((s, v) => s + n(v.cantidadPagos), 0).toLocaleString("es-AR") },
            ]}
          />
        );
      }}
      render={(v) => (
        <Card padded={false} style={styles.card}>
          <ListRow
            icon="cash"
            iconColor={primary}
            title={ruta(v)}
            subtitle={[cuando(v), v.MedioTransporte?.nombre].filter(Boolean).join(" · ")}
            meta={`Recaudado ${formatPrecio(v.totalRecaudado)}`}
            right={formatPrecio(v.totalGanancia)}
            rightSub={plural(n(v.cantidadPagos), "pago", "pagos")}
            last
          />
        </Card>
      )}
      vacio={{ icono: "cash-outline", titulo: "Todavía no hay pagos", descripcion: "Cuando los clientes paguen sus reservas vas a ver la ganancia de cada viaje." }}
      nota={NOTA_PAGOS}
    />
  );
}

/* ------------------------------ Clientes ----------------------------- */

const ORDEN_CLIENTES: OrdenReporte<any>[] = [
  { key: "reservas", label: "Más reservas", comparar: (a, b) => n(b.cantidadReservas) - n(a.cantidadReservas) || n(b.totalGastado) - n(a.totalGastado) },
  { key: "monto", label: "Mayor monto", comparar: (a, b) => n(b.totalGastado) - n(a.totalGastado) },
  { key: "nombre", label: "Nombre", comparar: (a, b) => nombre(a.Usuario).localeCompare(nombre(b.Usuario)) },
];

export function ListaClientes({ empresaId, ordenInicial }: { empresaId: number; ordenInicial: "reservas" | "monto" }) {
  const primary = useThemeColor({}, "primary");
  const textSecondary = useThemeColor({}, "textSecondary");
  const ordenes = ordenInicial === "monto" ? [ORDEN_CLIENTES[1], ORDEN_CLIENTES[0], ORDEN_CLIENTES[2]] : ORDEN_CLIENTES;
  const cargar = useCallback(() => obtenerClientesConMasReservasPorEmpresa(empresaId), [empresaId]);
  return (
    <ReporteBase<any>
      cargar={cargar}
      clave={(c) => c.usuarios_id}
      textos={(c) => [c.Usuario?.nombre, c.Usuario?.apellido, c.Usuario?.email, c.Usuario?.usuario]}
      placeholder="Buscar por nombre, email o usuario"
      ordenes={ordenes}
      resumen={(cs) => (
        <ResumenFila
          datos={[
            { etiqueta: "Clientes", valor: cs.length.toLocaleString("es-AR") },
            { etiqueta: "Reservas pagadas", valor: cs.reduce((s, c) => s + n(c.cantidadReservas), 0).toLocaleString("es-AR") },
            { etiqueta: "Total pagado", valor: formatPrecio(cs.reduce((s, c) => s + n(c.totalGastado), 0)) },
          ]}
        />
      )}
      render={(c, i) => (
        <Card padded={false} style={styles.card}>
          <View style={styles.conPuesto}>
            <Text style={[styles.puesto, { color: textSecondary }]}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <ListRow
                icon="person"
                iconColor={primary}
                title={nombre(c.Usuario)}
                subtitle={c.Usuario?.email}
                right={formatPrecio(c.totalGastado)}
                rightSub={plural(n(c.cantidadReservas), "reserva", "reservas")}
                last
              />
            </View>
          </View>
        </Card>
      )}
      vacio={{ icono: "people-outline", titulo: "Todavía no hay clientes con pagos" }}
      nota={NOTA_PAGOS}
    />
  );
}

/* ------------------------------- Viajes ------------------------------ */

export function ListaViajesReservados({ empresaId }: { empresaId: number }) {
  const primary = useThemeColor({}, "primary");
  const cargar = useCallback(async () => (await obtenerViajesMasReservadosPorEmpresa(empresaId))?.viajes ?? [], [empresaId]);
  return (
    <ReporteBase<any>
      cargar={cargar}
      clave={(v) => v.id}
      textos={(v) => [v.origenLocalidad, v.destinoLocalidad, v.MedioTransporte?.nombre, v.MedioTransporte?.patente, formatDate(v.fechaViaje)]}
      placeholder="Buscar por ciudad o transporte"
      dia={(v) => diaDe(v)}
      ordenes={[
        { key: "reservas", label: "Más reservas", comparar: (a, b) => n(b.cantidadReservas) - n(a.cantidadReservas) || n(b.cantidadPasajeros) - n(a.cantidadPasajeros) },
        { key: "pasajeros", label: "Más pasajeros", comparar: (a, b) => n(b.cantidadPasajeros) - n(a.cantidadPasajeros) },
        { key: "fecha", label: "Más recientes", comparar: (a, b) => claveViaje(b).localeCompare(claveViaje(a)) },
      ]}
      resumen={(vs) => (
        <ResumenFila
          datos={[
            { etiqueta: "Viajes", valor: vs.length.toLocaleString("es-AR") },
            { etiqueta: "Reservas", valor: vs.reduce((s, v) => s + n(v.cantidadReservas), 0).toLocaleString("es-AR") },
            { etiqueta: "Pasajeros", valor: vs.reduce((s, v) => s + n(v.cantidadPasajeros), 0).toLocaleString("es-AR") },
          ]}
        />
      )}
      render={(v) => (
        <Card padded={false} style={styles.card}>
          <ListRow
            icon="bus"
            iconColor={primary}
            title={ruta(v)}
            subtitle={[cuando(v), v.MedioTransporte?.nombre].filter(Boolean).join(" · ")}
            right={String(n(v.cantidadReservas))}
            rightSub={`${n(v.cantidadReservas) === 1 ? "reserva" : "reservas"} · ${plural(n(v.cantidadPasajeros), "pasajero", "pasajeros")}`}
            onPress={() => router.push({ pathname: "/pantallas/listarReservasPorViaje", params: { id: v.id } })}
            last
          />
        </Card>
      )}
      vacio={{ icono: "bus-outline", titulo: "Todavía no hay viajes" }}
    />
  );
}

function TarjetaTransporte({ t }: { t: any }) {
  const [abierta, setAbierta] = useState(false);
  const primary = useThemeColor({}, "primary");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const borde = useThemeColor({}, "borderSubtle");
  const viajes: any[] = t.viajes ?? [];
  return (
    <Card padded={false} style={styles.card}>
      <ListRow
        icon="bus"
        iconColor={primary}
        title={t.nombre ?? "Sin nombre"}
        subtitle={[t.patente, t.marca, t.cantLugares ? `${t.cantLugares} lugares` : ""].filter(Boolean).join(" · ")}
        right={String(viajes.length)}
        rightSub={viajes.length === 1 ? "viaje" : "viajes"}
        onPress={viajes.length ? () => setAbierta((a) => !a) : undefined}
        last
      />
      {abierta && (
        <View style={[styles.subLista, { borderTopColor: borde }]}>
          {viajes.map((v) => (
            <View key={v.id} style={styles.subFila}>
              <Text style={[styles.subTitulo, { color: text }]} numberOfLines={1}>
                {ruta(v)}
              </Text>
              <Text style={[styles.subTexto, { color: textSecondary }]}>{cuando(v)}</Text>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

export function ListaViajesPorTransporte({ empresaId }: { empresaId: number }) {
  const cargar = useCallback(() => obtenerViajesPorTransporteDeEmpresa(empresaId), [empresaId]);
  return (
    <ReporteBase<any>
      cargar={cargar}
      clave={(t) => t.id}
      textos={(t) => [t.nombre, t.patente, t.marca]}
      placeholder="Buscar por nombre, patente o marca"
      ordenes={[
        { key: "viajes", label: "Más viajes", comparar: (a, b) => (b.viajes?.length ?? 0) - (a.viajes?.length ?? 0) },
        { key: "nombre", label: "Nombre", comparar: (a, b) => String(a.nombre ?? "").localeCompare(String(b.nombre ?? "")) },
      ]}
      resumen={(ts) => (
        <ResumenFila
          datos={[
            { etiqueta: "Transportes", valor: ts.length.toLocaleString("es-AR") },
            { etiqueta: "Viajes", valor: ts.reduce((s, t) => s + (t.viajes?.length ?? 0), 0).toLocaleString("es-AR") },
            { etiqueta: "Asientos", valor: ts.reduce((s, t) => s + n(t.cantLugares), 0).toLocaleString("es-AR") },
          ]}
        />
      )}
      render={(t) => <TarjetaTransporte t={t} />}
      vacio={{ icono: "bus-outline", titulo: "Todavía no hay transportes" }}
    />
  );
}

/* ------------------------------ Pasajeros ---------------------------- */

export function ListaPasajerosEmpresa({ empresaId }: { empresaId: number }) {
  const primary = useThemeColor({}, "primary");
  const cargar = useCallback(async () => (await obtenerPasajerosPorEmpresa(empresaId))?.pasajeros ?? [], [empresaId]);
  return (
    <ReporteBase<any>
      cargar={cargar}
      clave={(p) => p.id}
      textos={(p) => [p.nombre, p.apellido, p.dni, p.reserva?.origenLocalidad, p.reserva?.destinoLocalidad]}
      placeholder="Buscar por nombre, DNI o ciudad"
      dia={(p) => diaDe(p.reserva)}
      ordenes={[
        { key: "fecha", label: "Más recientes", comparar: (a, b) => claveViaje(b.reserva).localeCompare(claveViaje(a.reserva)) },
        { key: "nombre", label: "Apellido", comparar: (a, b) => `${a.apellido ?? ""} ${a.nombre ?? ""}`.localeCompare(`${b.apellido ?? ""} ${b.nombre ?? ""}`) },
      ]}
      resumen={(ps) => (
        <ResumenFila
          datos={[
            { etiqueta: "Pasajeros", valor: ps.length.toLocaleString("es-AR") },
            { etiqueta: "Personas distintas", valor: new Set(ps.map((p) => String(p.dni ?? p.id))).size.toLocaleString("es-AR") },
            { etiqueta: "Viajes", valor: new Set(ps.map((p) => p.reserva?.id ?? `s${p.id}`)).size.toLocaleString("es-AR") },
          ]}
        />
      )}
      render={(p) => (
        <Card padded={false} style={styles.card}>
          <ListRow
            icon="person"
            iconColor={primary}
            title={`${p.nombre ?? ""} ${p.apellido ?? ""}`.trim() || "Sin nombre"}
            subtitle={[p.dni != null ? `DNI ${p.dni}` : "", p.reserva ? ruta(p.reserva) : ""].filter(Boolean).join(" · ")}
            meta={p.reserva ? cuando(p.reserva) : undefined}
            last
          />
        </Card>
      )}
      vacio={{ icono: "people-outline", titulo: "Todavía no hay pasajeros" }}
    />
  );
}

/* ------------------------ Reservas sin pagar ------------------------- */

function TarjetaSinPago({ r }: { r: any }) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");
  const borde = useThemeColor({}, "borderSubtle");
  const tel = String(r.Usuario?.telefono ?? "").replace(/\D/g, "");
  const pasajeros: any[] = r.Pasajeros ?? [];
  return (
    <Card style={styles.card}>
      <View style={styles.cabecera}>
        <View style={[styles.icono, { backgroundColor: `${warning}1F` }]}>
          <Ionicons name="alert-circle" size={20} color={warning} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.titulo, { color: text }]} numberOfLines={1}>
            {nombre(r.Usuario)}
          </Text>
          <Text style={[styles.subTexto, { color: textSecondary }]}>
            Reserva #{r.id} · {plural(pasajeros.length, "pasajero", "pasajeros")}
          </Text>
        </View>
      </View>
      <View style={[styles.subLista, { borderTopColor: borde, paddingHorizontal: 0 }]}>
        <Text style={[styles.subTitulo, { color: text }]}>{ruta(r.Viaje)}</Text>
        <Text style={[styles.subTexto, { color: textSecondary }]}>{cuando(r.Viaje)}</Text>
        {!!pasajeros.length && (
          <Text style={[styles.subTexto, { color: textSecondary, marginTop: 4 }]} numberOfLines={2}>
            {pasajeros.map((p) => `${p.nombre ?? ""} ${p.apellido ?? ""}`.trim()).join(", ")}
          </Text>
        )}
      </View>
      {(!!tel || !!r.Usuario?.email) && (
        <View style={[styles.contacto, { borderTopColor: borde }]}>
          {!!tel && <Contacto icono="call-outline" texto="Llamar" color={primary} url={`tel:${tel}`} />}
          {!!tel && <Contacto icono="logo-whatsapp" texto="WhatsApp" color={success} url={`https://wa.me/${tel.startsWith("54") ? tel : `54${tel}`}`} />}
          {!!r.Usuario?.email && <Contacto icono="mail-outline" texto="Email" color={primary} url={`mailto:${r.Usuario.email}`} />}
        </View>
      )}
    </Card>
  );
}

function Contacto({ icono, texto, color, url }: { icono: keyof typeof Ionicons.glyphMap; texto: string; color: string; url: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(url).catch(() => {})} hitSlop={6} accessibilityRole="button" style={styles.contactoBoton}>
      <Ionicons name={icono} size={17} color={color} />
      <Text style={[styles.contactoTexto, { color }]}>{texto}</Text>
    </Pressable>
  );
}

export function ListaReservasSinPago({ empresaId }: { empresaId: number }) {
  const cargar = useCallback(() => obtenerUsuariosConReservasSinVenta(empresaId), [empresaId]);
  return (
    <ReporteBase<any>
      cargar={cargar}
      clave={(r) => r.id}
      textos={(r) => [r.id, r.Usuario?.nombre, r.Usuario?.apellido, r.Usuario?.email, r.Viaje?.origenLocalidad, r.Viaje?.destinoLocalidad]}
      placeholder="Buscar por cliente o ciudad"
      dia={(r) => diaDe(r.Viaje)}
      ordenes={[
        { key: "fecha", label: "Más recientes", comparar: (a, b) => claveViaje(b.Viaje).localeCompare(claveViaje(a.Viaje)) },
        { key: "cliente", label: "Cliente", comparar: (a, b) => nombre(a.Usuario).localeCompare(nombre(b.Usuario)) },
      ]}
      resumen={(rs) => (
        <ResumenFila
          datos={[
            { etiqueta: "Reservas sin pagar", valor: rs.length.toLocaleString("es-AR") },
            { etiqueta: "Pasajeros", valor: rs.reduce((s, r) => s + (r.Pasajeros?.length ?? 0), 0).toLocaleString("es-AR") },
            { etiqueta: "Clientes", valor: new Set(rs.map((r) => r.Usuario?.id ?? r.id)).size.toLocaleString("es-AR") },
          ]}
        />
      )}
      render={(r) => <TarjetaSinPago r={r} />}
      vacio={{ icono: "checkmark-done-outline", titulo: "¡Todo cobrado!", descripcion: "No hay reservas sin pagar de viajes ya realizados." }}
      nota="Reservas de viajes ya realizados que no tienen un pago aprobado online."
    />
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16 },
  conPuesto: { flexDirection: "row", alignItems: "center" },
  puesto: { width: 30, textAlign: "right", fontSize: 13, fontWeight: "800", marginRight: -6 },
  subLista: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 10, gap: 8, marginTop: 0 },
  subFila: { gap: 2 },
  subTitulo: { fontSize: 14, fontWeight: "700" },
  subTexto: { fontSize: 12 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  icono: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  titulo: { fontSize: 16, fontWeight: "800" },
  contacto: { flexDirection: "row", gap: 22, marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  contactoBoton: { flexDirection: "row", alignItems: "center", gap: 6 },
  contactoTexto: { fontSize: 14, fontWeight: "700" },
});
