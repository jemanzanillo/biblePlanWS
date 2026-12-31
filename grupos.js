// Lista los grupos donde está el bot, con el ID que va en DESTINATARIOS.
// Se corre en tu PC (no en GitHub: el log es público).
//
//   npm run grupos
import 'dotenv/config';
import { areJidsSameUser } from '@whiskeysockets/baileys';
import { conectarMongo, desconectarMongo, usarSesionMongo } from './src/sesion-mongo.js';
import { conectar } from './src/conexion.js';

let sock;
let sesion;
let codigo = 0;
try {
    await conectarMongo();
    sesion = await usarSesionMongo();
    if (!sesion.vinculada) throw new Error('No hay sesión de WhatsApp. Corre primero "npm run vincular".');
    sock = await conectar(sesion);

    const yo = [sock.user?.id, sock.user?.lid].filter(Boolean);
    const esYo = (p) => [p.id, p.lid, p.phoneNumber].filter(Boolean)
        .some((jid) => yo.some((mio) => areJidsSameUser(jid, mio)));

    const grupos = Object.values(await sock.groupFetchAllParticipating())
        .sort((a, b) => a.subject.localeCompare(b.subject, 'es'));
    if (!grupos.length) console.log('El bot no está en ningún grupo.');

    for (const g of grupos) {
        const bot = g.participants.find(esYo);
        const admin = Boolean(bot?.admin);
        let aviso = '';
        if (g.announce && !admin) aviso = '  ⚠️ solo admins escriben y el bot no es admin: no podrá enviar';
        console.log(`${g.subject}\n  ${g.id}  (${g.participants.length} miembros${admin ? ', bot admin' : ''})${aviso}\n`);
    }
    if (grupos.length) console.log('Copia el ID (termina en @g.us) en DESTINATARIOS, separado por coma.');
} catch (e) {
    codigo = 1;
    console.error(`❌ ${e.message}`);
} finally {
    sock?.end(undefined);
    await sesion?.esperarEscrituras();
    await desconectarMongo().catch(() => {});
}
process.exit(codigo);
