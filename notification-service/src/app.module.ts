import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EmailService } from './channels/email/email.service';
import { WhatsAppService } from './channels/whatsapp/whatsapp.service';
import { TelegramService } from './channels/telegram/telegram.service';
import { NotificationsService } from './notifications/notifications.service';
import { NotificationsController } from './notifications/notifications.controller';
import { OrderEventConsumer } from './consumers/order-event.consumer';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: '.env',
        }),
    ],
    controllers: [
        NotificationsController,
    ],
    providers: [
        EmailService,
        WhatsAppService,
        TelegramService,
        NotificationsService,
        OrderEventConsumer,
    ],
})
export class AppModule { }
