import { PrismaPg } from "@prisma/adapter-pg";
import { parseEnv } from "@neon/env";
import { attachDatabasePool } from "@vercel/functions";
import { PrismaClient } from "../../generated/prisma/client.js";
import neonConfig from "../../neon.js";
import { Pool } from "pg";

let prisma: PrismaClient | undefined;

export function getPrismaClient(): PrismaClient {
  if (prisma) {
    return prisma;
  }

  const { postgres } = parseEnv(neonConfig, ["DATABASE_URL"]);
  const connectionUrl = new URL(postgres.databaseUrl);
  if (connectionUrl.searchParams.get("sslmode") === "require") {
    connectionUrl.searchParams.set("sslmode", "verify-full");
  }

  const pool = new Pool({
    connectionString: connectionUrl.toString(),
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    allowExitOnIdle: true,
  });

  pool.on("error", (error) => {
    console.error("Unexpected PostgreSQL pool error.", error.name);
  });

  attachDatabasePool(pool);
  prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  return prisma;
}

export async function checkDatabaseConnection(): Promise<void> {
  await getPrismaClient().$queryRaw`SELECT 1`;
}
