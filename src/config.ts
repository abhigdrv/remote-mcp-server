import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  API_KEY: z.string().min(1).optional(),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  ALLOWED_FILE_DIR: z.string().min(1).default("./data/files"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;

export const config = {
  port: env.PORT,
  apiKey: env.API_KEY,
  nodeEnv: env.NODE_ENV,
  allowedFileDir: env.ALLOWED_FILE_DIR,
  isProduction: env.NODE_ENV === "production",
  authEnabled: typeof env.API_KEY === "string",
} as const;

export type Config = typeof config;
