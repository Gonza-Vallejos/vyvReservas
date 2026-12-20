import React, { useState } from "react";
import { Platform } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import FieldShell from "./FieldShell";
import { formatDate } from "@/utils/dateFormatter";

interface DateTimeFieldProps {
  label: string;
  modo: "fecha" | "hora";
  value: Date | null;
  onChange: (d: Date) => void;
  error?: string;
  helper?: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  minimumDate?: Date;
}

const dos = (n: number) => String(n).padStart(2, "0");
const isoLocal = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const horaTexto = (d: Date) => `${dos(d.getHours())}:${dos(d.getMinutes())}`;

/** Campo de fecha u hora con el selector nativo (y el del navegador en web). */
export default function DateTimeField({ label, modo, value, onChange, error, helper, required, disabled, minimumDate }: DateTimeFieldProps) {
  const [abierto, setAbierto] = useState(false);
  const texto = value ? (modo === "fecha" ? formatDate(value) : `${horaTexto(value)} hs`) : undefined;

  if (Platform.OS === "web") {
    return (
      <FieldShell
        label={label}
        icon={modo === "fecha" ? "calendar-outline" : "time-outline"}
        error={error}
        helper={helper}
        required={required}
        disabled={disabled}
      >
        {React.createElement("input", {
          type: modo === "fecha" ? "date" : "time",
          disabled,
          value: value ? (modo === "fecha" ? isoLocal(value) : horaTexto(value)) : "",
          min: modo === "fecha" && minimumDate ? isoLocal(minimumDate) : undefined,
          "aria-label": label,
          onChange: (e: any) => {
            const v: string = e.target.value;
            if (!v) return;
            if (modo === "fecha") {
              const [y, m, d] = v.split("-").map(Number);
              onChange(new Date(y, m - 1, d));
            } else {
              const [h, mi] = v.split(":").map(Number);
              const base = value ? new Date(value) : new Date();
              base.setHours(h, mi, 0, 0);
              onChange(base);
            }
          },
          style: { flex: 1, border: "none", background: "transparent", fontSize: 15, color: "inherit", minHeight: 40 },
        })}
      </FieldShell>
    );
  }

  return (
    <>
      <FieldShell
        label={label}
        icon={modo === "fecha" ? "calendar-outline" : "time-outline"}
        valor={texto}
        placeholder={modo === "fecha" ? "Elegir fecha" : "Elegir hora"}
        error={error}
        helper={helper}
        required={required}
        disabled={disabled}
        onPress={() => setAbierto(true)}
      />
      {abierto && (
        <DateTimePicker
          value={value || new Date()}
          mode={modo === "fecha" ? "date" : "time"}
          is24Hour
          display="default"
          minimumDate={minimumDate}
          onChange={(_e, d) => {
            setAbierto(false);
            if (!d) return;
            if (modo === "fecha") onChange(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
            else {
              const base = value ? new Date(value) : new Date();
              base.setHours(d.getHours(), d.getMinutes(), 0, 0);
              onChange(base);
            }
          }}
        />
      )}
    </>
  );
}
