import { readFileSync } from 'node:fs';

export const ZONA = 'America/Santo_Domingo';

const RUTA_PLAN = new URL('../lecturas.json', import.meta.url);

export function cargarPlan() {
    return JSON.parse(readFileSync(RUTA_PLAN, 'utf8'));
}

// Día, mes y año de un instante visto en hora de República Dominicana.
export function fechaEnRD(instante = new Date()) {
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(instante);
    const valor = (tipo) => Number(partes.find((p) => p.type === tipo).value);
    return { anio: valor('year'), mes: valor('month'), dia: valor('day') };
}

// Suma días a una fecha de calendario (sin horas, sin zona).
export function sumarDias({ anio, mes, dia }, dias) {
    const d = new Date(Date.UTC(anio, mes - 1, dia + dias));
    return { anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}

const dos = (n) => String(n).padStart(2, '0');

// Clave del plan: "DD-MM".
export const clavePlan = ({ dia, mes }) => `${dos(dia)}-${dos(mes)}`;

// Clave para no enviar dos veces el mismo día: "AAAA-MM-DD".
export const claveEnvio = ({ anio, mes, dia }) => `${anio}-${dos(mes)}-${dos(dia)}`;

// Devuelve el mensaje del día, o null si el plan no tiene lectura para hoy.
export function armarMensaje(plan, instante = new Date()) {
    const hoy = fechaEnRD(instante);
    const manana = sumarDias(hoy, 1);
    const lecturaHoy = plan[clavePlan(hoy)];
    if (!lecturaHoy) return null;
    const lecturaManana = plan[clavePlan(manana)] ?? 'Por definir';
    const texto =
        `📖 *Lectura Bíblica Diaria*\n\n` +
        `📅 *Hoy (${clavePlan(hoy)}):* ${lecturaHoy}\n` +
        `🔜 *Mañana (${clavePlan(manana)}):* ${lecturaManana}\n\n` +
        `_¡Bendiciones!_`;
    return { hoy, texto };
}

// Números y grupos separados por coma:
// "1809 555-1234, 120363...@g.us" -> ["18095551234@s.whatsapp.net", "120363...@g.us"]
export function leerDestinatarios(env = process.env) {
    const lista = env.DESTINATARIOS
        ? env.DESTINATARIOS.split(',')
        : [env.NUMERO_UNO, env.NUMERO_DOS];
    const jids = lista.map((entrada) => {
        const texto = (entrada ?? '').trim();
        const [parte, dominio] = texto.split('@');
        const digitos = parte.replace(/\D/g, '');
        if (!digitos) return null;
        // Grupo: "120363...@g.us" (o el formato viejo "1809...-1612345678@g.us")
        if (dominio?.toLowerCase() === 'g.us') return `${parte.replace(/[^\d-]/g, '')}@g.us`;
        return `${digitos}@s.whatsapp.net`;
    });
    return [...new Set(jids.filter(Boolean))];
}

export const esGrupo = (jid) => jid.endsWith('@g.us');

// Para el log público: deja ver solo los últimos 4 dígitos.
export const ocultar = (jid) => jid.replace(/\d(?=[\d-]{4,}@)/g, '•');
