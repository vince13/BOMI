import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./bootstrap/app.module";
import { startOutboxWorkerIfConfigured } from "./bootstrap/outbox-worker.bootstrap";
import { startNotificationWorkerIfConfigured } from "./bootstrap/notification-worker.bootstrap";

export async function createServer() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false,
    rawBody: true,
  });
  app.useBodyParser("json", { limit: "8mb" });
  const config = new DocumentBuilder()
    .setTitle("BOMI API")
    .setDescription("Authoritative API for Business Operations and Management Infrastructure.")
    .setVersion("0.1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, config));
  return app;
}

async function main() {
  const app = await createServer();
  startOutboxWorkerIfConfigured(app);
  startNotificationWorkerIfConfigured(app);
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
}

if (require.main === module) {
  void main();
}
