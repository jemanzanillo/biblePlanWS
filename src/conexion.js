import makeWASocket, {
    DisconnectReason, fetchLatestBaileysVersion, generateMessageIDV2,
} from '@whiskeysockets/baileys';
import pino from 'pino';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'silent' });

// Abre UNA conexión a WhatsApp y resuelve con el socket cuando queda lista.
// Solo reintenta cuando WhatsApp pide reiniciar (pasa justo después de escanear el QR).
export async function conectar(sesion, { alQR, limiteMs = 90_000 } = {}) {
    const { version } = await fetchLatestBaileysVersion();

    return new Promise((resolver, rechazar) => {
        const reloj = setTimeout(() => {
            sock?.end(undefined);
            rechazar(new Error(`WhatsApp no conectó en ${limiteMs / 1000} s.`));
        }, limiteMs);
        let sock;

        const abrir = () => {
            sock = makeWASocket({
                version,
                auth: sesion.state,
                logger,
                browser: ['BibleBot', 'Chrome', '1.0'],
                markOnlineOnConnect: false,
                shouldSyncHistoryMessage: () => false,
            });
            sock.ev.on('creds.update', sesion.guardarCreds);
            sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
                if (qr) {
                    if (alQR) alQR(qr);
                    else {
                        clearTimeout(reloj);
                        sock.end(undefined);
                        rechazar(new Error('La sesión no está vinculada. Corre "npm run vincular" en tu PC.'));
                    }
                }
                if (connection === 'open') {
                    clearTimeout(reloj);
                    resolver(sock);
                }
                if (connection === 'close') {
                    const codigo = lastDisconnect?.error?.output?.statusCode;
                    if (codigo === DisconnectReason.restartRequired) return abrir();
                    clearTimeout(reloj);
                    const motivo = codigo === DisconnectReason.loggedOut
                        ? 'WhatsApp cerró la sesión (dispositivo desvinculado). Corre "npm run vincular -- --nueva".'
                        : `Conexión cerrada (código ${codigo ?? 'desconocido'}): ${lastDisconnect?.error?.message ?? ''}`;
                    rechazar(new Error(motivo));
                }
            });
        };
        abrir();
    });
}

// Envía un texto y espera a que el servidor de WhatsApp confirme que lo recibió
// (lanza error si lo rechaza o si no confirma a tiempo). Así no se cierra la
// conexión con el mensaje todavía en camino.
export async function enviarConAcuse(sock, jid, texto) {
    await sock.relayMessage(jid, { conversation: texto }, {
        messageId: generateMessageIDV2(sock.user?.id),
        awaitServerAck: true,
    });
}
