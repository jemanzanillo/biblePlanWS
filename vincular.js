// Vincula el WhatsApp del bot: muestra el QR en la terminal y guarda la sesión
// en MongoDB para que GitHub Actions la use en cada envío.
//
//   npm run vincular              usa la sesión guardada o pide QR si no hay
//   npm run vincular -- --nueva   borra la sesión guardada y pide QR nuevo
import 'dotenv/config';
import qrcodeTerminal from 'qrcode-terminal';
import { borrarSesion, conectarMongo, desconectarMongo, usarSesionMongo } from './src/sesion-mongo.js';
import { conectar } from './src/conexion.js';

const nueva = process.argv.includes('--nueva');
let sock;
let sesion;
let codigo = 0;
try {
    await conectarMongo();
    if (nueva) {
        await borrarSesion();
        console.log('Sesión anterior borrada.');
    }
    sesion = await usarSesionMongo();
    if (sesion.vinculada) console.log('Ya hay una sesión guardada; probando que siga activa...');

    sock = await conectar(sesion, {
        limiteMs: 180_000,
        alQR: (qr) => {
            console.log('\nEn el teléfono del bot: WhatsApp > Dispositivos vinculados > Vincular dispositivo\n');
            qrcodeTerminal.generate(qr, { small: true });
        },
    });
    console.log(`✅ WhatsApp vinculado (${sock.user?.name ?? 'sin nombre'}). Guardando sesión...`);
    // Deja que WhatsApp termine de mandar las claves iniciales antes de cerrar.
    await new Promise((r) => setTimeout(r, 10_000));
} catch (e) {
    codigo = 1;
    console.error(`❌ ${e.message}`);
} finally {
    sock?.end(undefined);
    await sesion?.esperarEscrituras();
    await desconectarMongo().catch(() => {});
}
if (!codigo) console.log('Listo. Ya puedes probar con "npm run enviar" o desde GitHub Actions.');
process.exit(codigo);
