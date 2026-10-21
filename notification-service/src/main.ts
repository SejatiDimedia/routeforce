import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';
import * as amqp from 'amqplib';

// Memastikan Queue dan Exchange terhubung dengan routing keys yang benar di RabbitMQ
async function setupRabbitMQBindings(url: string, exchange: string, queue: string) {
    const logger = new Logger('RabbitMQSetup');
    try {
        const conn = await amqp.connect(url);
        const ch = await conn.createChannel();

        await ch.assertExchange(exchange, 'topic', { durable: true });
        await ch.assertQueue(queue, { durable: true });

        const bindingKeys = [
            'order.confirmed',
            'order.rejected',
            'invoice.regenerate',
            'credit_risk.high',
        ];

        for (const key of bindingKeys) {
            await ch.bindQueue(queue, exchange, key);
            logger.log(`Bound queue '${queue}' to exchange '${exchange}' with key '${key}'`);
        }

        await ch.close();
        await conn.close();
    } catch (err) {
        logger.warn(`Could not setup bindings dynamically: ${err.message}. Relying on existing broker setup.`);
    }
}

async function bootstrap() {
    const logger = new Logger('Bootstrap');

    const port = process.env.PORT || 3002;
    const rmqUrl = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672/';
    const queue = process.env.RABBITMQ_QUEUE || 'routeforce.notifications';
    const exchange = process.env.RABBITMQ_EXCHANGE || 'routeforce.events';

    // 1. Buat binding awal di RabbitMQ
    await setupRabbitMQBindings(rmqUrl, exchange, queue);

    // 2. Inisialisasi HTTP Application (untuk REST API Admin Dashboard & Healthcheck)
    const app = await NestFactory.create(AppModule);

    // Aktifkan CORS agar admin-dashboard di port 3000 bisa mengakses API notifikasi
    app.enableCors({
        origin: true,
        credentials: true,
    });

    // 3. Sambungkan Microservice RabbitMQ Listener (Hybrid Mode)
    app.connectMicroservice<MicroserviceOptions>({
        transport: Transport.RMQ,
        options: {
            urls: [rmqUrl],
            queue: queue,
            queueOptions: {
                durable: true,
            },
            noAck: false, // Menjamin keandalan (Manual ACK)
        },
    });

    // Mulai dengarkan event dan buka port HTTP
    await app.startAllMicroservices();
    await app.listen(port);

    logger.log(`=======================================================`);
    logger.log(`🚀 RouteForce Notification Service is running!`);
    logger.log(`🌐 HTTP API & Healthcheck : http://localhost:${port}/healthz`);
    logger.log(`🔔 Notifications API      : http://localhost:${port}/api/v1/notifications`);
    logger.log(`🐰 RabbitMQ Queue Active  : '${queue}' on '${exchange}'`);
    logger.log(`=======================================================`);
}

bootstrap();
