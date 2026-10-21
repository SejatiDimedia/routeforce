import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TelegramRiskAlertParams {
    orderId: string;
    storeName: string;
    totalAmount: number;
    riskScore: number;
    riskLevel: string;
}

@Injectable()
export class TelegramService {
    private readonly logger = new Logger(TelegramService.name);
    private readonly botToken: string;
    private readonly chatId: string;

    constructor(private configService: ConfigService) {
        this.botToken = this.configService.get<string>('TELEGRAM_BOT_TOKEN', 'mock-bot-token');
        this.chatId = this.configService.get<string>('TELEGRAM_ALERT_CHAT_ID', '-100mockchatid');
    }

    async sendUrgentRiskAlert(data: TelegramRiskAlertParams): Promise<boolean> {
        const formattedTotal = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(data.totalAmount);

        const telegramMarkdown =
            `🚨 *[URGENT EXECUTIVE ALERT - TIER 2]*
Order ID    : \`#${data.orderId}\`
Outlet      : *${data.storeName}*
Nilai Order : *${formattedTotal}*
AI Risk     : *${data.riskScore}/100 (${data.riskLevel})*

Status: Memerlukan otorisasi langsung dari Distributor Owner.
Silakan tinjau di RouteForce Console: http://localhost:3000/orders`;

        this.logger.warn(
            `\n================== [TELEGRAM EXECUTIVE BOT] ==================
Chat ID : ${this.chatId}
Alert   :
${telegramMarkdown}
===============================================================\n`
        );

        return true;
    }
}
