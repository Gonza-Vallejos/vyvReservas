import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { Card, ChipGroup, ListRow } from "@/components/ui";
import { Columnas, Medidor, Ranking } from "@/components/stats/Graficos";
import {
  obtenerGananciasPorViajePorEmpresa,
  obtenerViajesMasReservadosPorEmpresa,
  obtenerViajesPorTransporteDeEmpresa,
  obtenerClientesConMasReservasPorEmpresa,
  obtenerUsuariosConReservasSinVenta,
} from "@/services/reportesService";
import { diaDe, formatPrecio, hoyISO, isoLocal } from "@/utils/fechas";

type Periodo = "mes" | "mesPasado" | "anio" | "todo";
type Rango = { desde: string | null; hasta: string | null };

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Rango de fechas de viaje (YYYY-MM-DD, inclusive) de un período y el período anterior para comparar. */
function rangos(p: Periodo): { actual: Rango; anterior: Rango | null } {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = hoy.getMonth();
  const mes = (yy: number, mm: number): Rango => ({ desde: isoLocal(new Date(yy, mm, 1)), hasta: isoLocal(new Date(yy, mm + 1, 0)) });
  switch (p) {
    case "mes":
      return { actual: mes(y, m), anterior: mes(y, m - 1) };
    case "mesPasado":
      return { actual: mes(y, m - 1), anterior: mes(y, m - 2) };
    case "anio":
      return { actual: { desde: `${y}-01-01`, hasta: `${y}-12-31` }, anterior: { desde: `${y - 1}-01-01`, hasta: `${y - 1}-12-31` } };
    default:
      return { actual: { desde: null, hasta: null }, anterior: null };
  }
}

const enRango = (dia: string, r: Rango) => !!dia && (!r.desde || dia >= r.desde) && (!r.hasta || dia <= r.hasta);
const suma = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + (Number(f(x)) || 0), 0);
const numero = (n: number) => n.toLocaleString("es-AR");
const porcentaje = (n: number) => `${Math.round(n)}%`;

export default function Reportes() {
  const { isLoading, userInfo } = useAuth();
  if (isLoading) return null;
  if (userInfo?.perfil !== "usuarioEmpresa") return <Redirect href="/(tabs)" />;
  return <ReportesContenido empresaId={Number(userInfo.empresa_id)} />;
}

interface Datos {
  ganancias: any[];
  viajes: any[];
  transportes: any[];
  clientes: any[];
  sinPago: any[];
  fallaron: number;
}

function ReportesContenido({ empresaId }: { empresaId: number }) {
  const router = useRouter();
  const background = useThemeColor({}, "background");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");
  const errorColor = useThemeColor({}, "error");

  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [periodo, setPeriodo] = useState<Periodo>("mes");

  const cargar = useCallback(async () => {
    const r = await Promise.allSettled([
      obtenerGananciasPorViajePorEmpresa(empresaId),
      obtenerViajesMasReservadosPorEmpresa(empresaId),
      obtenerViajesPorTransporteDeEmpresa(empresaId),
      obtenerClientesConMasReservasPorEmpresa(empresaId),
      obtenerUsuariosConReservasSinVenta(empresaId),
    ]);
    const ok = <T,>(i: number, f: (v: any) => T, porDefecto: T): T =>
      r[i].status === "fulfilled" ? f((r[i] as PromiseFulfilledResult<any>).value) ?? porDefecto : porDefecto;
    setDatos({
      ganancias: ok(0, (v) => v?.resultados, []),
      viajes: ok(1, (v) => v?.viajes, []),
      transportes: ok(2, (v) => v, []),
      clientes: ok(3, (v) => v, []),
      sinPago: ok(4, (v) => v, []),
      fallaron: r.filter((x) => x.status === "rejected").length,
    });
    setCargando(false);
    setRefrescando(false);
  }, [empresaId]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const resumen = useMemo(() => {
    if (!datos) return null;
    const { actual, anterior } = rangos(periodo);
    const hoy = hoyISO();

    const gan = datos.ganancias.filter((g) => enRango(diaDe(g.viaje), actual));
    const ganAnt = anterior ? datos.ganancias.filter((g) => enRango(diaDe(g.viaje), anterior)) : [];
    const recaudado = suma(gan, (g) => g.totalRecaudado);
    const recaudadoAnt = suma(ganAnt, (g) => g.totalRecaudado);
    const neto = suma(gan, (g) => g.totalGanancia);
    const pagos = suma(gan, (g) => g.cantidadPagos);

    const viajes = datos.viajes.filter((v) => enRango(diaDe(v), actual));
    const pasajeros = suma(viajes, (v) => v.cantidadPasajeros);
    const reservas = suma(viajes, (v) => v.cantidadReservas);

    // Ocupación: solo viajes ya realizados y con capacidad conocida.
    const capacidad = new Map<number, { nombre: string; lugares: number }>();
    datos.transportes.forEach((t) => capacidad.set(t.id, { nombre: t.nombre, lugares: Number(t.cantLugares) || 0 }));
    const realizados = viajes.filter((v) => diaDe(v) <= hoy && (capacidad.get(v.MedioTransporte?.id)?.lugares ?? 0) > 0);
    const lugares = suma(realizados, (v) => capacidad.get(v.MedioTransporte?.id)!.lugares);
    const ocupacion = lugares ? (suma(realizados, (v) => v.cantidadPasajeros) / lugares) * 100 : null;

    const porTransporte = new Map<number, { pas: number; lug: number; n: number }>();
    realizados.forEach((v) => {
      const id = v.MedioTransporte.id;
      const a = porTransporte.get(id) ?? { pas: 0, lug: 0, n: 0 };
      a.pas += Number(v.cantidadPasajeros) || 0;
      a.lug += capacidad.get(id)!.lugares;
      a.n += 1;
      porTransporte.set(id, a);
    });
    const ocupacionTransportes = [...porTransporte.entries()]
      .map(([id, a]) => ({
        clave: String(id),
        etiqueta: capacidad.get(id)?.nombre ?? `Transporte ${id}`,
        detalle: `${a.n} ${a.n === 1 ? "viaje" : "viajes"} · ${capacidad.get(id)?.lugares} lugares`,
        valor: (a.pas / a.lug) * 100,
      }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 5);

    const rutasMap = new Map<string, { recaudado: number; viajes: Set<number>; pagos: number }>();
    gan.forEach((g) => {
      const k = `${g.viaje?.origenLocalidad ?? "?"} → ${g.viaje?.destinoLocalidad ?? "?"}`;
      const a = rutasMap.get(k) ?? { recaudado: 0, viajes: new Set<number>(), pagos: 0 };
      a.recaudado += Number(g.totalRecaudado) || 0;
      a.pagos += Number(g.cantidadPagos) || 0;
      a.viajes.add(g.viaje?.id);
      rutasMap.set(k, a);
    });
    const rutas = [...rutasMap.entries()]
      .map(([k, a]) => ({
        clave: k,
        etiqueta: k,
        detalle: `${a.viajes.size} ${a.viajes.size === 1 ? "viaje" : "viajes"} · ${a.pagos} ${a.pagos === 1 ? "pago" : "pagos"}`,
        valor: a.recaudado,
      }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 5);

    // Serie mensual: el año en curso hasta hoy, o los últimos 6 meses.
    const ahora = new Date();
    const meses: { clave: string; etiqueta: string }[] = [];
    const desde = periodo === "anio" ? new Date(ahora.getFullYear(), 0, 1) : new Date(ahora.getFullYear(), ahora.getMonth() - 5, 1);
    for (let d = new Date(desde); d <= ahora; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      meses.push({ clave: isoLocal(d).slice(0, 7), etiqueta: `${MESES[d.getMonth()]} ${d.getFullYear()}` });
    }
    const porMes = new Map<string, number>();
    datos.ganancias.forEach((g) => {
      const k = diaDe(g.viaje).slice(0, 7);
      porMes.set(k, (porMes.get(k) ?? 0) + (Number(g.totalRecaudado) || 0));
    });
    const serie = meses.map((m) => ({ ...m, valor: porMes.get(m.clave) ?? 0 }));

    const clientes = [...datos.clientes]
      .sort((a, b) => (Number(b.totalGastado) || 0) - (Number(a.totalGastado) || 0))
      .slice(0, 5)
      .map((c) => ({
        clave: String(c.usuarios_id),
        etiqueta: [c.Usuario?.nombre, c.Usuario?.apellido].filter(Boolean).join(" ") || c.Usuario?.usuario || `Cliente ${c.usuarios_id}`,
        detalle: `${c.cantidadReservas} ${c.cantidadReservas === 1 ? "reserva pagada" : "reservas pagadas"}`,
        valor: Number(c.totalGastado) || 0,
      }));

    const variacion = anterior && recaudadoAnt > 0 ? ((recaudado - recaudadoAnt) / recaudadoAnt) * 100 : null;

    return {
      recaudado,
      neto,
      comision: recaudado - neto,
      pagos,
      ticket: pagos ? recaudado / pagos : 0,
      viajes: viajes.length,
      pasajeros,
      reservas,
      ocupacion,
      ocupacionTransportes,
      rutas,
      serie,
      clientes,
      variacion,
    };
  }, [datos, periodo]);

  const textoAnterior = periodo === "anio" ? "del año pasado" : "del mes anterior";
  const ir = (pathname: string) => () => router.push(pathname as any);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
      contentContainerStyle={styles.contenido}
      refreshControl={
        <RefreshControl
          refreshing={refrescando}
          onRefresh={() => {
            setRefrescando(true);
            cargar();
          }}
          colors={[primary]}
          tintColor={primary}
        />
      }
    >
      <ChipGroup<Periodo>
        value={periodo}
        onChange={setPeriodo}
        options={[
          { key: "mes", label: "Este mes" },
          { key: "mesPasado", label: "Mes pasado" },
          { key: "anio", label: "Este año" },
          { key: "todo", label: "Todo" },
        ]}
      />

      {cargando || !resumen ? (
        <ActivityIndicator size="large" color={primary} style={{ marginTop: 48 }} />
      ) : (
        <>
          {datos!.fallaron > 0 && (
            <View style={[styles.aviso, { backgroundColor: `${errorColor}14` }]}>
              <Ionicons name="cloud-offline-outline" size={18} color={errorColor} />
              <Text style={[styles.avisoTexto, { color: text }]}>
                No pudimos cargar todos los datos. Deslizá hacia abajo para reintentar.
              </Text>
            </View>
          )}

          {/* Recaudación: número principal */}
          <Card style={styles.card}>
            <Text style={[styles.kicker, { color: textSecondary }]}>Recaudado</Text>
            <Text style={[styles.hero, { color: text }]} adjustsFontSizeToFit numberOfLines={1}>
              {formatPrecio(resumen.recaudado)}
            </Text>
            {resumen.variacion != null && (
              <View style={styles.fila}>
                <Ionicons
                  name={resumen.variacion >= 0 ? "trending-up" : "trending-down"}
                  size={16}
                  color={resumen.variacion >= 0 ? success : errorColor}
                />
                <Text style={[styles.variacion, { color: textSecondary }]}>
                  <Text style={{ color: text, fontWeight: "800" }}>
                    {resumen.variacion >= 0 ? "+" : ""}
                    {Math.round(resumen.variacion)}%
                  </Text>{" "}
                  respecto {textoAnterior}
                </Text>
              </View>
            )}
            <View style={styles.subKpis}>
              <SubKpi etiqueta="Neto para la empresa" valor={formatPrecio(resumen.neto)} />
              <SubKpi etiqueta="Comisión" valor={formatPrecio(resumen.comision)} />
              <SubKpi etiqueta="Ticket promedio" valor={resumen.pagos ? formatPrecio(resumen.ticket) : "—"} />
            </View>
            <Text style={[styles.nota, { color: textSecondary }]}>
              Según la fecha del viaje. Incluye solo pagos aprobados online; los cobros en efectivo del mostrador no se suman.
            </Text>
          </Card>

          {/* Actividad */}
          <View style={styles.grilla}>
            <Kpi icono="bus" color={primary} valor={numero(resumen.viajes)} etiqueta="Viajes" />
            <Kpi icono="receipt" color={primary} valor={numero(resumen.reservas)} etiqueta="Reservas" />
            <Kpi icono="people" color={primary} valor={numero(resumen.pasajeros)} etiqueta="Pasajeros" />
          </View>

          <Card style={styles.card}>
            <View style={styles.cabecera}>
              <Text style={[styles.titulo, { color: text }]}>Ocupación</Text>
              <Text style={[styles.tituloValor, { color: text }]}>
                {resumen.ocupacion != null ? porcentaje(resumen.ocupacion) : "—"}
              </Text>
            </View>
            {resumen.ocupacion != null ? (
              <>
                <Medidor porcentaje={resumen.ocupacion} color={resumen.ocupacion < 40 ? warning : primary} />
                <Text style={[styles.nota, { color: textSecondary, marginBottom: 14 }]}>
                  Asientos ocupados sobre los disponibles en los viajes ya realizados.
                </Text>
                <Ranking filas={resumen.ocupacionTransportes} formato={porcentaje} />
              </>
            ) : (
              <Text style={[styles.nota, { color: textSecondary }]}>Todavía no hay viajes realizados en este período.</Text>
            )}
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.titulo, { color: text, marginBottom: 12 }]}>
              {periodo === "anio" ? "Recaudación por mes" : "Últimos 6 meses"}
            </Text>
            <Columnas datos={resumen.serie} formato={formatPrecio} vacio="Todavía no hay pagos registrados" />
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.titulo, { color: text, marginBottom: 14 }]}>Rutas que más recaudan</Text>
            <Ranking filas={resumen.rutas} formato={formatPrecio} />
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.titulo, { color: text }]}>Mejores clientes</Text>
            <Text style={[styles.nota, { color: textSecondary, marginTop: 2, marginBottom: 14 }]}>Desde siempre, por monto pagado.</Text>
            <Ranking filas={resumen.clientes} formato={formatPrecio} vacio="Todavía no hay clientes con pagos" />
          </Card>

          {datos!.sinPago.length > 0 && (
            <Pressable onPress={ir("/pantallas/reportes/clientesVentasNoConfirmadas")} accessibilityRole="button">
              <View style={[styles.aviso, { backgroundColor: `${warning}1F` }]}>
                <Ionicons name="alert-circle" size={22} color={warning} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.avisoTitulo, { color: text }]}>
                    {datos!.sinPago.length} {datos!.sinPago.length === 1 ? "reserva quedó" : "reservas quedaron"} sin pagar
                  </Text>
                  <Text style={[styles.avisoTexto, { color: textSecondary }]}>De viajes ya realizados. Tocá para ver quiénes son.</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={textSecondary} />
              </View>
            </Pressable>
          )}

          <Text style={[styles.seccion, { color: textSecondary }]}>Reportes detallados</Text>
          <Card padded={false} style={styles.card}>
            <ListRow icon="cash" iconColor={success} title="Ganancia total" subtitle="Totales y detalle por viaje" onPress={ir("/pantallas/reportes/gananciaTotal")} showChevron />
            <ListRow icon="trending-up" iconColor={success} title="Ganancia por viaje" onPress={ir("/pantallas/reportes/gananciaPorViaje")} showChevron />
            <ListRow icon="flame" iconColor={primary} title="Viajes más reservados" onPress={ir("/pantallas/reportes/viajesReservados")} showChevron />
            <ListRow icon="bus" iconColor={primary} title="Viajes por transporte" onPress={ir("/pantallas/reportes/viajesTransportes")} showChevron />
            <ListRow icon="people" iconColor={primary} title="Pasajeros" subtitle="Todos los pasajeros de la empresa" onPress={ir("/pantallas/reportes/pasajerosEmpresa")} showChevron />
            <ListRow icon="star" iconColor={warning} title="Clientes que más reservan" onPress={ir("/pantallas/reportes/clienteMasReservas")} showChevron />
            <ListRow icon="checkmark-done" iconColor={success} title="Clientes con pagos confirmados" onPress={ir("/pantallas/reportes/clientesVentasConfirmadas")} showChevron />
            <ListRow
              icon="alert-circle"
              iconColor={warning}
              title="Reservas sin pagar"
              subtitle="De viajes ya realizados"
              onPress={ir("/pantallas/reportes/clientesVentasNoConfirmadas")}
              showChevron
              last
            />
          </Card>
        </>
      )}
    </ScrollView>
  );
}

function Kpi({ icono, color, valor, etiqueta }: { icono: keyof typeof Ionicons.glyphMap; color: string; valor: string; etiqueta: string }) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  return (
    <Card style={styles.kpi}>
      <View style={[styles.kpiIcono, { backgroundColor: `${color}1A` }]}>
        <Ionicons name={icono} size={16} color={color} />
      </View>
      <Text style={[styles.kpiValor, { color: text }]} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
      </Text>
      <Text style={[styles.kpiEtiqueta, { color: textSecondary }]}>{etiqueta}</Text>
    </Card>
  );
}

function SubKpi({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.subValor, { color: text }]} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
      </Text>
      <Text style={[styles.subEtiqueta, { color: textSecondary }]}>{etiqueta}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 14, paddingBottom: 40, width: "100%", maxWidth: 820, alignSelf: "center" },
  card: { borderRadius: 18 },
  kicker: { fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  hero: { fontSize: 34, fontWeight: "800", marginTop: 4 },
  fila: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  variacion: { fontSize: 13 },
  subKpis: { flexDirection: "row", gap: 12, marginTop: 16 },
  subValor: { fontSize: 15, fontWeight: "800" },
  subEtiqueta: { fontSize: 12, marginTop: 2 },
  nota: { fontSize: 12, lineHeight: 17, marginTop: 12 },
  grilla: { flexDirection: "row", gap: 10 },
  kpi: { flex: 1, borderRadius: 16, gap: 6 },
  kpiIcono: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  kpiValor: { fontSize: 22, fontWeight: "800" },
  kpiEtiqueta: { fontSize: 12, fontWeight: "600" },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  titulo: { fontSize: 16, fontWeight: "800" },
  tituloValor: { fontSize: 20, fontWeight: "800" },
  aviso: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16 },
  avisoTitulo: { fontSize: 15, fontWeight: "800" },
  avisoTexto: { fontSize: 13, flex: 1 },
  seccion: { fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginLeft: 4, marginTop: 6 },
});
