import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
    const logger = new Logger('Bootstrap');
    const port = process.env.PORT || 3002;

    const app = await NestFactory.create(AppModule);

    app.enableCors({
        origin: true,
        credentials: true,
    });

    await app.listen(port, '0.0.0.0');

    logger.log(`=======================================================`);
    logger.log(`🚀 RouteForce Notification Service is running!`);
    logger.log(`🌐 HTTP API & Healthcheck : http://localhost:${port}/healthz`);
    logger.log(`🔔 Notifications API      : http://localhost:${port}/api/v1/notifications`);
    logger.log(`=======================================================`);
}

bootstrap();
