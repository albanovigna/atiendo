# Poner Atiendo online

Esta guía es para publicar la demo y pasar el link en un CV. No hace falta saber de servidores. Vas a crear cuatro cuentas gratis, copiar unas direcciones, y conectar el repo de GitHub. No pegues contraseñas en el código ni en un commit.

Al terminar vas a tener:

- la página en Vercel (`https://algo.vercel.app`)
- la API en Render (`https://algo.onrender.com`)
- la base en Neon
- la cola de mensajes en CloudAMQP

El plan gratis de Render se duerme si nadie entra durante unos quince minutos. La primera visita puede tardar hasta un minuto. El chat lo avisa con el texto «Estamos despertando el servidor».

Hacé los pasos en este orden. La API necesita la base y la cola antes de arrancar.

## 1. Base de datos en Neon

1. Entrá a [https://neon.tech](https://neon.tech) y creá una cuenta con GitHub.
2. Creá un proyecto. El nombre puede ser `atiendo`. La región, la más cercana (por ejemplo São Paulo o AWS us-east, lo que ofrezca el plan gratis).
3. En el proyecto, abrí **Connect** o **Connection details**.
4. Copiá dos textos y guardalos en un lugar privado (un gestor de contraseñas o una nota que no subas a GitHub):
   - **Pooled connection**: es la que dice *pooled* o tiene `-pooler` en el host. Va a ser `DATABASE_URL`.
   - **Direct connection**: la que no dice pooler. Va a ser `DIRECT_URL`.
5. Las dos empiezan con `postgresql://` y traen usuario y contraseña. No las pegues en el repo.

Prisma usa la URL directa para las migraciones. La API, en el día a día, usa la URL con pool, que gasta menos conexiones del plan gratis.

## 2. Cola en CloudAMQP

1. Entrá a [https://www.cloudamqp.com](https://www.cloudamqp.com) y creá una cuenta.
2. Creá una instancia. Elegí el plan gratis **Little Lemur**.
3. Abrí la instancia y copiá la URL que empieza con `amqps://`. Esa es `RABBITMQ_URL`.
4. No uses la que empieza con `amqp://` (sin la s): en internet tiene que ir cifrada.

El plan gratis permite pocas conexiones al mismo tiempo y un tope de mensajes por mes. Esta API abre **una sola** conexión y dos canales, y si el broker se cae o tarda, el chat igual responde (procesa el mensaje en el momento y deja un aviso en los logs). Cuando la cola vuelve, los mensajes nuevos pasan otra vez por RabbitMQ.

## 3. Una clave para el panel

En tu computadora, en una terminal:

```bash
openssl rand -hex 24
```

Ese texto largo es `OWNER_API_KEY`. Guardalo junto con las URLs. En producción la API no arranca si esta clave tiene menos de 16 caracteres, y no usa la clave de la demo local.

La misma clave va en Render y en Vercel. El navegador no la ve: el sitio la manda solo cuando habla con la API.

## 4. API en Render

1. Entrá a [https://render.com](https://render.com) y creá una cuenta con GitHub.
2. **New** → **Blueprint**.
3. Elegí el repo `atiendo` y la rama `cursor/atiendo-mvp-2e5c` (cuando el PR se mergee a `main`, podés cambiar la rama).
4. Render lee `render.yaml`. Te va a pedir los valores que no están escritos en el archivo. Completalos así:

| Variable | Dónde la copiás |
| --- | --- |
| `DATABASE_URL` | Neon, conexión **pooled** |
| `DIRECT_URL` | Neon, conexión **direct** |
| `RABBITMQ_URL` | CloudAMQP, URL `amqps://` |
| `OWNER_API_KEY` | El texto de `openssl rand -hex 24` |
| `CORS_ORIGIN` | Todavía no tenés la URL de Vercel. Poné `https://localhost` por ahora y cambiala en el paso 5 |
| `LLM_API_KEY` | Dejala vacía. Así usa el modelo de prueba, sin costo |

El resto ya viene en el blueprint: `NODE_ENV=production`, `DEMO_BUSINESS_SLUG=bicicleteria-sur`, `LLM_PROVIDER=auto`.

5. Confirmá el deploy. El plan tiene que decir **Free**. La región del blueprint es Frankfurt.
6. La primera vez tarda varios minutos: instala, compila, corre las migraciones y carga la bicicletería de Rosario (productos y turnos). El seed se puede correr de nuevo: no duplica el negocio ni pisa el stock que ya cambió.
7. Cuando diga **Live**, abrí `https://<tu-servicio>.onrender.com/health`.

Tiene que verse algo así:

```json
{"status":"ok","rabbit":"up","llm":"fake","model":"fake"}
```

`rabbit` puede decir `down` unos segundos al principio, o si CloudAMQP está caído. `status` igual es `ok` si la base responde. El chat funciona igual.

Si el deploy falla, abrí los logs del servicio. Lo más común es una URL de Neon incompleta o `OWNER_API_KEY` corto.

## 5. Sitio en Vercel

1. Entrá a [https://vercel.com](https://vercel.com) y creá una cuenta con GitHub.
2. **Add New** → **Project** → importá el repo `atiendo`.
3. En **Root Directory** elegí `apps/web`. El archivo `apps/web/vercel.json` instala el monorepo desde la raíz.
4. Framework: Next.js. No hace falta cambiar el build.
5. Elegí la misma rama que en Render (`cursor/atiendo-mvp-2e5c`).
6. Antes de deployar, en **Environment Variables**:

| Variable | Valor |
| --- | --- |
| `API_URL` | La URL de Render, sin barra al final. Ejemplo: `https://atiendo-api.onrender.com` |
| `OWNER_API_KEY` | La misma clave larga que pusiste en Render |

No pongas `NEXT_PUBLIC_` delante. Esas dos variables solo las usa el servidor de Vercel.

7. Deploy. Al terminar, Vercel te muestra una URL `https://<proyecto>.vercel.app`.
8. Volvé a Render → el servicio de la API → **Environment** → cambiá `CORS_ORIGIN` por esa URL exacta, con `https://` y sin barra al final. Guardá. Render vuelve a desplegar solo.

Si más adelante Vercel te da otra URL (un preview), agregala en `CORS_ORIGIN` separada por coma:

```text
https://atiendo.vercel.app,https://atiendo-git-otra-rama.vercel.app
```

El chat de la demo no necesita CORS para funcionar, porque el navegador habla con Vercel y Vercel habla con Render. La variable importa si abrís la API desde el navegador.

## 6. Cómo comprobar que anda

1. `https://<tu-servicio>.onrender.com/health` responde `status: ok`.
2. Abrí `https://<proyecto>.vercel.app/demo`.
3. Si el server estaba dormido, aparece el aviso de que está despertando. Esperá. No recargues diez veces.
4. Poné un nombre y mandá: `¿Tienen cascos?`
5. Cuando responda, mandá: `Quiero comprar un casco urbano`.
6. Entrá a `https://<proyecto>.vercel.app/panel`. Tendrías que ver el pedido.

La primera respuesta después de un rato de silencio es la más lenta. Las siguientes, en esa misma visita, son normales.

## Límites del plan gratis

- **Render:** el servicio web gratis se duerme a los ~15 minutos sin visitas. Se despierta con la siguiente. El build mensual también tiene un tope. No pongas una tarjeta si no querés salir del free.
- **Neon:** la base gratis se suspende si no hay consultas. La primera pregunta del chat la despierta, por eso a veces tarda aunque Render ya esté despierto. El espacio es chico (alcanza para esta demo).
- **CloudAMQP:** pocas conexiones a la vez y un máximo de mensajes por mes. Una sola API en Render entra bien. No abras el mismo broker desde tu computadora y desde Render al mismo tiempo si el plan se queda sin conexiones.
- **Vercel:** el sitio está siempre despierto. La función que llama a la API puede esperar hasta un minuto mientras Render despierta. Si pasa de eso, el chat pide intentar de nuevo.
- **Modelo de IA:** con `LLM_API_KEY` vacía no se gasta nada. Las respuestas las arma el adaptador de prueba. Si más adelante pegás una clave de un proveedor compatible con OpenAI en Render (`LLM_API_KEY`, y si hace falta `LLM_BASE_URL` y `LLM_MODEL`), el mismo agente usa ese modelo. No hace falta redeployar el sitio de Vercel.

## Qué no hay que commitear

`.env` no se sube. `.env.example` solo tiene nombres de variables y valores de la demo local, sin las URLs de Neon ni de CloudAMQP. Si una de esas URLs llega a GitHub, GitGuardian marca el pull request. En ese caso, rotá la contraseña en Neon o CloudAMQP y sacá el texto del repo.
