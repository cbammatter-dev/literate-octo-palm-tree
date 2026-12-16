import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(rootDir, 'backend', '.env') });

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT || 3001),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  evolutionApiUrl: (process.env.EVOLUTION_API_URL || '').replace(/\/$/, ''),
  evolutionApiKey: process.env.EVOLUTION_API_KEY || '',
  webhookBaseUrl: (process.env.WEBHOOK_BASE_URL || '').replace(/\/$/, ''),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  groqApiKey: process.env.GROQ_API_KEY || '',
  databaseUrl: process.env.DATABASE_URL || '',
};

export function assertRuntimeConfig() {
  required('EVOLUTION_API_URL');
  required('EVOLUTION_API_KEY');
  required('WEBHOOK_BASE_URL');
  required('DATABASE_URL');

  const webhookBase = (process.env.WEBHOOK_BASE_URL || '').toLowerCase();
  if (webhookBase.includes('localhost') || webhookBase.includes('127.0.0.1')) {
    console.warn(
      '[warn] WEBHOOK_BASE_URL apunta a localhost. Evolution no podrá notificar CONNECTION_UPDATE y la UI quedará en QR_PENDING. En Railway usá la URL pública del gateway, por ejemplo https://tu-servicio.up.railway.app'
    );
  }
}
