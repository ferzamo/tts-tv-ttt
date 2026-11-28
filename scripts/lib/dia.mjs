// Fechas y horas en la zona horaria configurada (sin dependencias: Intl).

const partes = (fecha, zona) => {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const v = Object.fromEntries(f.map((p) => [p.type, p.value]));
  return { fecha: `${v.year}-${v.month}-${v.day}`, hora: Number(v.hour) };
};

export const fechaLocal = (fecha, zona) => partes(fecha, zona).fecha;
export const horaLocal = (fecha, zona) => partes(fecha, zona).hora;

/** Horas transcurridas desde HORA_GENERACION (0-23), dando la vuelta a medianoche. */
export const horasDesdeInicio = (fecha, hora, zona) => (horaLocal(fecha, zona) - hora + 24) % 24;

/** La ventana de generación son la hora configurada y las 2 siguientes. */
export const VENTANA_HORAS = 2;

/**
 * Día al que pertenece una ejecución. Normalmente es la fecha local, pero si la
 * ventana cruza la medianoche (p. ej. HORA_GENERACION=23) la ejecución de las 00:xx
 * cuenta como del día anterior, para no generar dos vídeos en la misma ventana.
 */
export const diaLogico = (fecha, hora, zona) => {
  const desde = horasDesdeInicio(fecha, hora, zona);
  if (desde <= VENTANA_HORAS) return fechaLocal(new Date(fecha.getTime() - desde * 3600_000), zona);
  return fechaLocal(fecha, zona);
};
