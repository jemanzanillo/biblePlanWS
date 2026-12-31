import mongoose from 'mongoose';
import { BufferJSON, initAuthCreds } from '@whiskeysockets/baileys';

// Misma colección ("auths") y forma que usaba la versión de Render.
const Auth = mongoose.models.Auth ?? mongoose.model('Auth', new mongoose.Schema({
    _id: String,
    data: String,
}, { timestamps: true }));

// Registro de envíos hechos, para no mandar dos veces el mismo día.
const Envio = mongoose.models.Envio ?? mongoose.model('Envio', new mongoose.Schema({
    _id: String, // AAAA-MM-DD en hora RD
    destinatarios: [String],
}, { timestamps: true }));

export async function conectarMongo() {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('Falta la variable MONGODB_URI.');
    try {
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    } catch (e) {
        throw new Error(`No se pudo conectar a MongoDB (${e.message}). ${pistaMongo(e.message)}`);
    }
}

export function pistaMongo(mensaje) {
    if (/bad auth|authentication failed/i.test(mensaje)) {
        return 'Atlas rechazó el usuario o la clave de MONGODB_URI: revísalos en Database Access.';
    }
    if (/ENOTFOUND|querySrv/i.test(mensaje)) {
        return 'No existe ese servidor: copia la URI real de Atlas (Connect > Drivers).';
    }
    return 'Revisa que el cluster no esté pausado y que Network Access permita tu IP (0.0.0.0/0).';
}

export const desconectarMongo = () => mongoose.disconnect();

export async function yaSeEnvio(clave) {
    return Boolean(await Envio.exists({ _id: clave }));
}

export async function marcarEnviado(clave, destinatarios) {
    await Envio.findByIdAndUpdate(clave, { destinatarios }, { upsert: true });
}

export async function borrarSesion() {
    await Auth.deleteMany({});
}

// Hay sesión cuando creds.me existe, que es lo que Baileys usa para entrar sin QR.
// (creds.registered no sirve: vinculando por QR se queda en false.)
export const sesionVinculada = (creds) => Boolean(creds?.me?.id);

// Reemplaza a useMultiFileAuthState guardando la sesión en MongoDB.
export async function usarSesionMongo() {
    const pendientes = new Set();
    const seguir = (promesa) => {
        pendientes.add(promesa);
        promesa.finally(() => pendientes.delete(promesa));
        return promesa;
    };

    const leer = async (id) => {
        const doc = await Auth.findById(id).lean();
        return doc ? JSON.parse(doc.data, BufferJSON.reviver) : null;
    };
    const escribir = (id, valor) => seguir(Auth.findByIdAndUpdate(
        id, { data: JSON.stringify(valor, BufferJSON.replacer) }, { upsert: true }).exec());
    const borrar = (id) => seguir(Auth.findByIdAndDelete(id).exec());

    const creds = (await leer('creds')) ?? initAuthCreds();

    return {
        vinculada: sesionVinculada(creds),
        state: {
            creds,
            keys: {
                get: async (tipo, ids) => {
                    const datos = {};
                    await Promise.all(ids.map(async (id) => {
                        datos[id] = await leer(`${tipo}-${id}`);
                    }));
                    return datos;
                },
                set: async (datos) => {
                    const tareas = [];
                    for (const [tipo, valores] of Object.entries(datos)) {
                        for (const [id, valor] of Object.entries(valores)) {
                            const clave = `${tipo}-${id}`;
                            tareas.push(valor ? escribir(clave, valor) : borrar(clave));
                        }
                    }
                    await Promise.all(tareas);
                },
            },
        },
        guardarCreds: () => escribir('creds', creds),
        // Espera a que terminen las escrituras antes de cerrar el proceso.
        esperarEscrituras: async () => {
            while (pendientes.size) await Promise.allSettled([...pendientes]);
        },
    };
}
