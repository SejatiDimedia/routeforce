import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SendWhatsAppParams {
    phone: string;
    recipientName: string;
    orderId: string;
    message: string;
}

@Injectable()
export class WhatsAppService {
    private readonly logger = new Logger(WhatsAppService.name);
    private readonly isEnabled: boolean;

    constructor(private configService: ConfigService) {
        // Mode mock aktif secara default untuk local development
        this.isEnabled = this.configService.get<string>('WHATSAPP_ENABLED', 'true') === 'true';
    }

    async sendOrderConfirmedNotice(phone: string, storeName: string, orderId: string, totalAmount: number, downloadUrl: string): Promise<boolean> {
        const formattedTotal = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(totalAmount);

        const message =
            `Halo *${storeName}*, pesanan Anda *#${orderId}* senilai *${formattedTotal}* telah diverifikasi dan *DISETUJUI*.
Faktur PDF resmi dapat diunduh di tautan berikut:
🔗 ${downloadUrl}

Terima kasih telah bermitra dengan RouteForce.`;

        return this.dispatchMessage({ phone, recipientName: storeName, orderId, message });
    }

    async sendOrderRejectedNotice(phone: string, salesRepName: string, storeName: string, orderId: string, reason: string): Promise<boolean> {
        const message =
            `Perhatian *${salesRepName}*, pesanan Anda untuk *${storeName}* (*#${orderId}*) *DITOLAK*.
Alasan penolakan resmi:
"${reason}"

Harap segera tindak lanjuti penagihan atau sesuaikan order.`;

        return this.dispatchMessage({ phone, recipientName: salesRepName, orderId, message });
    }

    private async dispatchMessage(params: SendWhatsAppParams): Promise<boolean> {
        if (!this.isEnabled) {
            this.logger.debug(`WhatsApp notification skipped (disabled in config).`);
            return false;
        }

        // Simulasi pengiriman WhatsApp (Scaffold logger untuk development & demo)
        this.logger.log(
            `\n================= [WHATSAPP OUTBOUND GATEWAY] =================
To       : ${params.recipientName} (${params.phone || '+62812XXXXXXX'})
Order ID : ${params.orderId}
Message  :
${params.message}
===============================================================\n`
        );

        return true;
    }
}
