export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-in-prod',
  jwtExpiresIn: '7d',
  aiProvider: (process.env.AI_PROVIDER || 'mock') as 'groq' | 'gemini' | 'mock',
  groqApiKey: process.env.GROQ_API_KEY || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@krikbuzz.com',
  adminPassword: process.env.ADMIN_PASSWORD || 'krikbuzz-admin-dev',
  corsOrigin: process.env.CORS_ORIGIN || '*',
};
