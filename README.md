# Bible Plan WhatsApp Bot

Envía cada mañana por WhatsApp la lectura bíblica del día y la de mañana, según el plan anual de `lecturas.json`.

No hay servidor encendido. Una vez al día GitHub Actions corre `enviar.js`, que se conecta a WhatsApp con la sesión guardada en MongoDB, envía el mensaje y se desconecta. Usa [Baileys](https://github.com/WhiskeySockets/Baileys), un cliente no oficial de WhatsApp Web.

## Cómo funciona

| Pieza | Qué hace |
| --- | --- |
| `lecturas.json` | El plan: `"DD-MM": "Libro capítulos"`, 366 días (el 29 de febrero es día de repaso). |
| `scripts/plan_desde_pdf.py` | Regenera `lecturas.json` desde el PDF del plan anual: `python -I scripts/plan_desde_pdf.py plan-de-lectura-de-la-biblia.pdf lecturas.json` (requiere pdfplumber; corrige erratas conocidas del PDF y falla si falta un día). |
| `enviar.js` | Arma el mensaje en hora de RD, envía a cada destinatario y espera el acuse del servidor. No repite si ese día ya se envió. |
| `vincular.js` | Se corre en tu PC una sola vez: muestra el QR y guarda la sesión en MongoDB. |
| `grupos.js` | Se corre en tu PC: lista los grupos del bot con el ID que va en `DESTINATARIOS`. |
| `.github/workflows/lectura-diaria.yml` | El workflow que corre `enviar.js`. |
| `src/` | Fechas y mensaje (`lecturas.js`), sesión en MongoDB (`sesion-mongo.js`), conexión y envío (`conexion.js`). |

Si un envío falla, el workflow termina en rojo y GitHub te avisa por correo.

## Puesta en marcha

1. **MongoDB Atlas.** Un cluster gratis basta. Atlas pausa los clusters gratis que pasan mucho tiempo sin uso: si está pausado, reanúdalo en el panel. Copia la cadena de conexión.

2. **Vincular WhatsApp** (en tu PC, con Node 20 o superior):

   ```powershell
   npm install
   copy .env.example .env   # y llena MONGODB_URI y DESTINATARIOS
   npm run vincular
   ```

   Escanea el QR desde el teléfono del bot (WhatsApp > Dispositivos vinculados). Si la sesión vieja ya no sirve, usa `npm run vincular -- --nueva`.

3. **Probar en la PC:** `npm run prueba` muestra el mensaje de hoy sin enviarlo; `npm run enviar` lo envía de verdad.

4. **Grupos (opcional).** Agrega el número del bot a cada grupo y corre `npm run grupos`: muestra el nombre y el ID de cada uno (termina en `@g.us`). Si el grupo solo deja escribir a los administradores, el bot tiene que ser administrador; el listado avisa cuando no lo es.

5. **Secrets en GitHub** (Settings > Secrets and variables > Actions): `MONGODB_URI` y `DESTINATARIOS`, con números (código de país incluido) e IDs de grupo separados por coma, por ejemplo `1809XXXXXXX,120363XXXXXXXXXXXX@g.us`.

6. **Disparo diario.** El `schedule` de GitHub Actions suele llegar tarde y a veces se salta días, así que queda solo como respaldo (6:23 AM). El disparo principal lo hace [cron-job.org](https://cron-job.org) (gratis):

   - Crea un token *fine-grained* en GitHub con acceso solo a este repositorio y el permiso **Actions: Read and write**.
   - En cron-job.org crea un trabajo diario a las 5:45 en la zona `America/Santo_Domingo`:
     - URL: `https://api.github.com/repos/jemanzanillo/biblePlanWS/actions/workflows/lectura-diaria.yml/dispatches`
     - Método `POST`, cuerpo `{"ref":"main"}`
     - Encabezados: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`
   - Si responde `204`, quedó.

7. **Envío manual:** pestaña Actions > Lectura diaria > Run workflow. Marca «forzar» para repetir el envío de un día que ya salió.

## Desarrollo

```powershell
npm test
```

Los tests cubren el cambio de año, el 29 de febrero en años bisiestos y normales, la hora de RD, el formato de números y grupos, y que el log no muestre los IDs completos.

## Nota legal

Proyecto personal, sin relación con WhatsApp ni Meta. Baileys no es un cliente oficial: WhatsApp puede bloquear números que lo usen, así que conviene un número dedicado para el bot.
