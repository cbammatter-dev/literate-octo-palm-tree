import {
  defineRailway,
  github,
  group,
  image,
  mysql,
  postgres,
  project,
  redis,
  service,
  volume,
} from "railway/iac";

/**
 * WhatsApp Gateway Stack — plantilla de Railway lista para el marketplace.
 *
 * Evolution Stack
 *   - evolution-api (Docker evoapicloud/evolution-api:v2.3.7)
 *   - Postgres + Redis
 *   - volumen /evolution/instances
 *
 * WhatsApp Gateway
 *   - whatsapp-gateway (este repo de GitHub)
 *   - MySQL
 *
 * Notas de la plantilla:
 *   - Los secrets usan ${{secret()}} (nunca hardcodeados)
 *   - URL pública de webhook Evolution → gateway (messages.upsert)
 *   - Omití keys opcionales de LLM vacías (en el formulario del marketplace quedan "requeridas")
 *
 * Comandos:
 *   railway link
 *   railway config plan
 *   railway config apply
 *   railway templates create
 *   railway templates publish <id> --category Bots \
 *     --description "Evolution API + WhatsApp Gateway con bots multi-LLM" \
 *     --readme-file template/marketplace.md
 */
export default defineRailway(() => {
  const evolutionPostgres = postgres("Postgres");
  const evolutionRedis = redis("Redis");
  const instancesVolume = volume("evolution-instances", { sizeMB: 2048 });

  const evolutionApi = service("evolution-api", {
    source: image("evoapicloud/evolution-api:v2.3.7"),
    env: {
      PORT: "8080",
      SERVER_PORT: "8080",
      SERVER_TYPE: "http",
      // URL pública de Evolution (generá un dominio de Railway en este servicio).
      SERVER_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",

      DATABASE_PROVIDER: "postgresql",
      DATABASE_CONNECTION_URI: evolutionPostgres.env.DATABASE_URL,
      DATABASE_CONNECTION_CLIENT_NAME: "evolution_exchange",
      DATABASE_SAVE_DATA_INSTANCE: "true",
      DATABASE_SAVE_DATA_NEW_MESSAGE: "true",
      DATABASE_SAVE_MESSAGE_UPDATE: "true",
      DATABASE_SAVE_DATA_CONTACTS: "true",
      DATABASE_SAVE_DATA_CHATS: "true",

      CACHE_REDIS_ENABLED: "true",
      CACHE_REDIS_URI: evolutionRedis.env.REDIS_URL,
      CACHE_REDIS_PREFIX_KEY: "evolution",
      CACHE_LOCAL_ENABLED: "false",

      // Se genera en el deploy — se comparte con el gateway por referencia.
      AUTHENTICATION_API_KEY: "${{secret(64)}}",

      // URL pública para que Evolution siempre alcance el gateway (el DNS privado daba ECONNREFUSED).
      WEBHOOK_GLOBAL_ENABLED: "true",
      WEBHOOK_GLOBAL_URL:
        "https://${{whatsapp-gateway.RAILWAY_PUBLIC_DOMAIN}}/api/webhooks/evolution",
      WEBHOOK_EVENTS_QRCODE_UPDATED: "true",
      WEBHOOK_EVENTS_CONNECTION_UPDATE: "true",
      WEBHOOK_EVENTS_MESSAGES_UPSERT: "true",

      TELEMETRY_ENABLED: "false",
      DEL_INSTANCE: "false",
      LOG_LEVEL: "ERROR,WARN,INFO",
      LANGUAGE: "es",
    },
    volumeMounts: {
      "/evolution/instances": instancesVolume,
    },
  });

  const gatewayMysql = mysql("MySQL");

  const gateway = service("whatsapp-gateway", {
    source: github("ProfesIA-IA/chatbot-whatsapp", { branch: "main" }),
    // Explícito para que el deploy de la plantilla funcione sin depender solo de railway.json.
    build:
      "rm -rf backend/node_modules frontend/node_modules package-lock.json && if [ -d node_modules ]; then find node_modules -mindepth 1 -maxdepth 1 ! -name '.cache' -exec rm -rf {} +; fi && npm install --include=dev && npm run build",
    start: "npm start",
    healthcheck: "/health",
    healthcheckTimeout: 60,
    env: {
      NODE_ENV: "production",
      CORS_ORIGIN: "*",

      DATABASE_URL: gatewayMysql.env.DATABASE_URL,

      // Llamada privada a Evolution dentro del proyecto.
      EVOLUTION_API_URL: "http://${{evolution-api.RAILWAY_PRIVATE_DOMAIN}}:8080",
      EVOLUTION_API_KEY: "${{evolution-api.AUTHENTICATION_API_KEY}}",

      // URL pública de este gateway (generá un dominio de Railway). Se usa al registrar
      // webhooks de instancia que tienen que ser alcanzables; también se muestra en diagnósticos.
      WEBHOOK_BASE_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",

      // Seed de login — la password es aleatoria; copiala de Variables de Railway después del deploy.
      DEFAULT_ADMIN_USER: "admin",
      DEFAULT_ADMIN_PASSWORD: "${{secret(20)}}",

      // NO declares acá keys opcionales de LLM vacías.
      // Las vars vacías quedan "requeridas" en el formulario del marketplace después de
      // `railway templates create`. Agregá keys GEMINI/OPENAI/ANTHROPIC/GROQ
      // después del deploy (Variables o UI) si querés seed/migrate del proveedor.
    },
  });

  const evolutionStack = group("Evolution Stack", [
    evolutionApi,
    evolutionPostgres,
    evolutionRedis,
    instancesVolume,
  ]);

  const gatewayStack = group("WhatsApp Gateway", [gateway, gatewayMysql]);

  return project("whatsapp-gateway-stack", {
    resources: [evolutionStack, gatewayStack],
  });
});
