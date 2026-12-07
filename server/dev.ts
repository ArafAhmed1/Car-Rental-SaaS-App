import { existsSync } from "node:fs";
import process from "node:process";

for (const envFile of [".env.local", ".env"]) {
  if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }
}

const { app } = await import("./app.js");

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

app.listen(port, "127.0.0.1", () => {
  console.info(`DriveSuite API listening at http://127.0.0.1:${port}`);
});
