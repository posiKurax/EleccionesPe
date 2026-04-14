# Presidenciales ONPE en Next.js

App en `Next.js` que consulta el endpoint de participantes presidenciales de ONPE desde el servidor y refresca la vista cada 5 minutos.

## Variables de entorno

1. Copia `.env.example` a `.env.local`
2. Completa `ONPE_CF_CLEARANCE` con el valor vigente de tu cookie

```env
ONPE_ELECCION_ID=10
ONPE_TIPO_FILTRO=eleccion
ONPE_CF_CLEARANCE=tu_cookie_aqui
```

## Ejecutar

```bash
npm install
npm run dev
```

Luego abre `http://localhost:3000`.

## Como funciona

- La ruta `app/api/participantes/route.js` hace la consulta a ONPE con los headers requeridos.
- Cada consulta exitosa se guarda en `data/onpe-participantes-history.jsonl` para mantener un historial de evolucion.
- Puedes consultar el historial desde `GET /api/participantes/historial?limit=100`.
- La pantalla principal consume `/api/participantes` y muestra el ranking presidencial, votos validos y porcentajes.
- El refresco automatico ocurre cada 5 minutos y tambien se puede forzar con el boton "Actualizar ahora".

## Nota importante

La cookie `cf_clearance` suele expirar. Cuando eso pase, la API interna empezara a devolver error hasta que reemplaces el valor en `.env.local`.
