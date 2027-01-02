import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarMensaje, cargarPlan, esGrupo, fechaEnRD, leerDestinatarios, ocultar } from '../src/lecturas.js';

const plan = cargarPlan();
// 6:00 AM en RD = 10:00 UTC (RD no tiene horario de verano).
const aLas6RD = (iso) => new Date(`${iso}T10:00:00Z`);

test('el plan tiene los 366 días, incluido el 29 de febrero', () => {
    assert.equal(Object.keys(plan).length, 366);
    for (let mes = 1; mes <= 12; mes++) {
        const dias = new Date(Date.UTC(2028, mes, 0)).getUTCDate(); // 2028 es bisiesto
        for (let d = 1; d <= dias; d++) {
            const clave = `${String(d).padStart(2, '0')}-${String(mes).padStart(2, '0')}`;
            assert.ok(plan[clave], `falta ${clave}`);
        }
    }
});

test('plan 2027: lecturas tomadas del PDF, con erratas corregidas', () => {
    assert.equal(plan['19-01'], 'Éxodo 1-3'); // el PDF dice "Exodo"
    assert.equal(plan['03-05'], '2 Reyes 25 - 1 Crónicas 1');
    assert.equal(plan['07-07'], 'Salmos 119:1-88');
    assert.equal(plan['23-09'], 'Habacuc 1 - Sofonías 3'); // el PDF dice "Habacub"
    assert.equal(plan['25-09'], 'Zacarías 4-9'); // el PDF dice "Zacacarías"
    assert.equal(plan['12-12'], '2 Tesalonicenses 1 - 1 Timoteo 2'); // el PDF dice "1 Timot."
});

test('la fecha se toma en hora de RD, no en UTC', () => {
    // 1 de enero 02:00 UTC todavía es 31 de diciembre en RD.
    assert.deepEqual(fechaEnRD(new Date('2027-01-01T02:00:00Z')), { anio: 2026, mes: 12, dia: 31 });
});

test('31 de diciembre anuncia el 1 de enero como mañana', () => {
    const { texto } = armarMensaje(plan, aLas6RD('2026-12-31'));
    assert.match(texto, /Hoy \(31-12\):\* Apocalipsis 20-22/);
    assert.match(texto, /Mañana \(01-01\):\* Génesis 1-3/);
});

test('año normal: el 28 de febrero salta al 1 de marzo', () => {
    const { texto } = armarMensaje(plan, aLas6RD('2027-02-28'));
    assert.match(texto, /Mañana \(01-03\):\* Deuteronomio 5-7/);
    assert.doesNotMatch(texto, /29-02/);
});

test('año bisiesto: el 28 anuncia el repaso y el 29 manda el repaso', () => {
    const dia28 = armarMensaje(plan, aLas6RD('2028-02-28')).texto;
    assert.match(dia28, /Mañana \(29-02\):\* Día de repaso/);
    const dia29 = armarMensaje(plan, aLas6RD('2028-02-29')).texto;
    assert.match(dia29, /Hoy \(29-02\):\* Día de repaso/);
    assert.match(dia29, /Mañana \(01-03\):\* Deuteronomio 5-7/);
});

test('destinatarios: mezcla números y grupos sin convertir el grupo en número', () => {
    const jids = leerDestinatarios({
        DESTINATARIOS: '18095550001, 120363012345678901@g.us,1809555000-1612345678@G.US, 18095550001',
    });
    assert.deepEqual(jids, [
        '18095550001@s.whatsapp.net',
        '120363012345678901@g.us',
        '1809555000-1612345678@g.us',
    ]);
    assert.deepEqual(jids.map(esGrupo), [false, true, true]);
});

test('el log oculta todo menos los últimos 4 dígitos', () => {
    assert.equal(ocultar('18095550001@s.whatsapp.net'), '•••••••0001@s.whatsapp.net');
    assert.equal(ocultar('120363012345678901@g.us'), '••••••••••••••8901@g.us');
});

test('la pista de MongoDB distingue clave mala, servidor inexistente y cluster caído', async () => {
    const { pistaMongo } = await import('../src/sesion-mongo.js');
    assert.match(pistaMongo('bad auth : Authentication failed.'), /usuario o la clave/);
    assert.match(pistaMongo('querySrv ENOTFOUND _mongodb._tcp.cluster0.abcde'), /No existe ese servidor/);
    assert.match(pistaMongo('Server selection timed out after 15000 ms'), /pausado/);
});

test('una sesión vinculada por QR cuenta aunque registered sea false', async () => {
    const { sesionVinculada } = await import('../src/sesion-mongo.js');
    assert.equal(sesionVinculada({ registered: false, me: { id: '18095550001:5@s.whatsapp.net' } }), true);
    assert.equal(sesionVinculada({ registered: false }), false);
    assert.equal(sesionVinculada(null), false);
});

test('destinatarios: acepta varios formatos y la variable vieja', () => {
    assert.deepEqual(
        leerDestinatarios({ DESTINATARIOS: '+1 809-555-0001, 18295550002@c.us ,' }),
        ['18095550001@s.whatsapp.net', '18295550002@s.whatsapp.net']);
    assert.deepEqual(
        leerDestinatarios({ NUMERO_UNO: '18095550001@c.us' }),
        ['18095550001@s.whatsapp.net']);
});
