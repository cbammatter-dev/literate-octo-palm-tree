# Configuración de Railway

Este proyecto define su infraestructura de Railway en código.

```txt
.railway/railway.ts
```

Usá este archivo para describir el proyecto de Railway que querés: servicios, bases de datos, buckets, dominios personalizados, réplicas, grupos y variables de entorno.

## Comandos habituales

Crear los archivos de configuración:

```bash
railway config init
```

Importar un proyecto de Railway existente a código:

```bash
railway config pull
```

Previsualizar qué cambiaría Railway:

```bash
railway config plan
```

Aplicar los cambios planificados:

```bash
railway config apply
```

## Notas

- `railway config plan` es seguro y no modifica Railway.
- `railway config apply` previsualiza los cambios y pide confirmación antes de aplicarlos, salvo que pases `--yes`.
- Los cambios destructivos en sesiones no interactivas o de agente requieren `railway config apply --confirm-destructive` después de revisar el plan.
- Los servicios que ya gestiona `railway.json` / `railway.toml` hay que migrarlos antes de que `.railway/railway.ts` pueda administrarlos.
- Usá `replicas` para el scaling; el placement avanzado igual puede especificar nombres de región.
- Usá `group("Nombre", [recursos])` para organizar proyectos grandes en el canvas de Railway.
- Los secrets importados desde Railway se renderizan como `preserve()` para conservar los valores existentes sin escribirlos en el código. Usá `railway config pull --omit-preserved-variables` para un import más chico.
