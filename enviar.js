// Envío diario de la lectura. Lo corre GitHub Actions una vez al día:
// se conecta con la sesión guardada en MongoDB, envía y se desconecta.
//
//   node enviar.js            envía (si hoy no se envió ya)
//   node enviar.js --forzar   envía aunque hoy ya se haya enviado
//   node enviar.js --prueba   solo muestra el mensaje, sin conectarse a nada
import 'dotenv/config';
import { armarMensaje, cargarPlan, claveEnvio, esGrupo, leerDestinatarios, ocultar } from './src/lecturas.js';

const args = process.argv.slice(2);
const forzar = args.includes('--forzar') || process.env.FORZAR === 'true';
const prueba = args.includes('--prueba');

const mensaje = armarMensaje(cargarPlan());
if (!mensaje) {
    console.log('No hay lectura para hoy en lecturas.json. Nada que enviar.');
    process.exit(0);
}
const destinatarios = leerDestinatarios();

if (prueba) {
    console.log(`Destinatarios: ${destinatarios.length}`);
    console.log(mensaje.texto);
    process.exit(0);
}
if (!destinatarios.length) {
    console.error('❌ No hay destinatarios. Define DESTINATARIOS (números separados por coma).');
    process.exit(1);
}

const { conectarMongo, desconectarMongo, marcarEnviado, usarSesionMongo, yaSeEnvio } =
    await import('./src/sesion-mongo.js');
const { conectar, enviarConAcuse } = await import('./src/conexion.js');

const clave = claveEnvio(mensaje.hoy);
let sock;
let sesion;
let fallos = 0;
try {
    await conectarMongo();

    if (!forzar && await yaSeEnvio(clave)) {
        console.log(`Ya se envió la lectura del ${clave}. Usa --forzar para repetir.`);
    } else {
        sesion = await usarSesionMongo();
        if (!sesion.vinculada) {
            throw new Error('No hay sesión de WhatsApp en MongoDB. Corre "npm run vincular" en tu PC.');
        }
        sock = await conectar(sesion);
        console.log('✅ Conectado a WhatsApp.');

        const enviados = [];
        for (const jid of destinatarios) {
            // El repo es público: el log no muestra números ni IDs de grupo completos.
            const oculto = `${esGrupo(jid) ? 'grupo' : 'número'} ${ocultar(jid)}`;
            try {
                await enviarConAcuse(sock, jid, mensaje.texto);
                enviados.push(jid);
                console.log(`✅ Enviado a ${oculto}`);
            } catch (e) {
                fallos++;
                const pista = esGrupo(jid)
                    ? ' (¿el bot sigue en el grupo? Si solo los admins pueden escribir, debe ser admin)'
                    : '';
                console.error(`❌ Falló el envío a ${oculto}: ${e.message}${pista}`);
            }
            await new Promise((r) => setTimeout(r, 1500));
        }
        if (enviados.length) await marcarEnviado(clave, enviados);
        console.log(`Lectura del ${clave}: ${enviados.length} de ${destinatarios.length} enviados.`);
    }
} catch (e) {
    fallos++;
    console.error(`❌ ${e.message}`);
} finally {
    sock?.end(undefined);
    await sesion?.esperarEscrituras();
    await desconectarMongo().catch(() => {});
}
// Código de salida distinto de 0 = GitHub marca el workflow como fallido y avisa por correo.
process.exit(fallos ? 1 : 0);
