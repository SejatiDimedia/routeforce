import { Controller, Logger } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import { EmailService } from '../channels/email/email.service';
import { WhatsAppService } from '../channels/whatsapp/whatsapp.service';
import { TelegramService } from '../channels/telegram/telegram.service';
import { NotificationsService } from '../notifications/notifications.service';

@Controller()
export class OrderEventConsumer {
    private readonly logger = new Logger(OrderEventConsumer.name);

    constructor(
        private readonly emailService: EmailService,
        private readonly whatsAppService: WhatsAppService,
        private readonly telegramService: TelegramService,
        private readonly notificationsService: NotificationsService,
    ) { }

    // 1. Event: Pesanan Disetujui (Tier 0, Tier 1, atau Tier 2)
    @EventPattern('order.confirmed')
    async handleOrderConfirmed(@Payload() rawData: any, @Ctx() context: RmqContext) {
        const channel = context.getChannelRef();
        const originalMsg = context.getMessage();

        try {
            const data = this.parsePayload(rawData, originalMsg);
            const orderId = data.order_id || data.id || 'N/A';
            const storeName = data.store_name || `Outlet #${data.store_id || ''}`;
            const totalAmount = data.total_amount || 0;
            const downloadUrl = `http://localhost:8081/api/v1/orders/${orderId}/invoice/download`;

            this.logger.log(`📥 [RabbitMQ] Received 'order.confirmed' for Order #${orderId}`);

            // Kirim Email Konfirmasi Resmi ke Mailpit
            await this.emailService.sendOrderConfirmation(data.email || 'outlet.owner@sinarjaya.local', {
                orderId,
                storeName,
                totalAmount,
                approvedBy: data.approved_by || 'Area Supervisor',
                approvalTier: data.approval_tier || 'TIER_1_SUPERVISOR',
                downloadUrl,
            });

            // Kirim Notifikasi WhatsApp Simulasi
            await this.whatsAppService.sendOrderConfirmedNotice(
                data.phone || '+6281234567890',
                storeName,
                orderId,
                totalAmount,
                downloadUrl,
            );

            // Simpan ke Feed Notifikasi Admin Dashboard
            this.notificationsService.addNotification({
                orderId,
                title: `Pesanan Disetujui (${storeName})`,
                message: `Order #${orderId.slice(0, 8)} senilai Rp ${totalAmount.toLocaleString('id-ID')} telah disetujui. Faktur PDF siap diunduh.`,
                type: 'success',
                channel: 'email',
            });

            channel.ack(originalMsg);
        } catch (err) {
            this.logger.error(`Error processing 'order.confirmed': ${err.message}`, err.stack);
            channel.ack(originalMsg);
        }
    }

    // 2. Event: Pesanan Ditolak oleh Supervisor atau Owner
    @EventPattern('order.rejected')
    async handleOrderRejected(@Payload() rawData: any, @Ctx() context: RmqContext) {
        const channel = context.getChannelRef();
        const originalMsg = context.getMessage();

        try {
            const data = this.parsePayload(rawData, originalMsg);
            const orderId = data.order_id || data.id || 'N/A';
            const storeName = data.store_name || `Outlet #${data.store_id || ''}`;
            const salesRepName = data.sales_rep_name || 'Field Sales Rep';
            const reason = data.rejection_reason || data.reason || 'Tidak memenuhi kriteria kredit';

            this.logger.warn(`📥 [RabbitMQ] Received 'order.rejected' for Order #${orderId}`);

            // Kirim Email Penolakan ke Sales Rep
            await this.emailService.sendOrderRejection(data.sales_rep_email || 'sales.rep@routeforce.local', {
                orderId,
                storeName,
                salesRepName,
                rejectedBy: data.rejected_by || 'Supervisor',
                rejectionReason: reason,
            });

            // Kirim WhatsApp Simulasi ke Sales Rep
            await this.whatsAppService.sendOrderRejectedNotice(
                data.sales_rep_phone || '+6281298765432',
                salesRepName,
                storeName,
                orderId,
                reason,
            );

            // Simpan ke Feed Notifikasi Admin Dashboard
            this.notificationsService.addNotification({
                orderId,
                title: `Pesanan Ditolak (${storeName})`,
                message: `Order #${orderId.slice(0, 8)} ditolak oleh manajemen. Alasan: "${reason}"`,
                type: 'danger',
                channel: 'email',
            });

            channel.ack(originalMsg);
        } catch (err) {
            this.logger.error(`Error processing 'order.rejected': ${err.message}`, err.stack);
            channel.ack(originalMsg);
        }
    }

    // 3. Event: Faktur Diregenerasi Ulang
    @EventPattern('invoice.regenerate')
    async handleInvoiceRegenerate(@Payload() rawData: any, @Ctx() context: RmqContext) {
        const channel = context.getChannelRef();
        const originalMsg = context.getMessage();

        try {
            const data = this.parsePayload(rawData, originalMsg);
            const orderId = data.order_id || data.id || 'N/A';
            this.logger.log(`📥 [RabbitMQ] Received 'invoice.regenerate' for Order #${orderId}`);

            this.notificationsService.addNotification({
                orderId,
                title: `Faktur Diperbarui (#${orderId.slice(0, 8)})`,
                message: `Faktur penjualan untuk order #${orderId} telah berhasil digenerate ulang di latar belakang.`,
                type: 'info',
                channel: 'system',
            });

            channel.ack(originalMsg);
        } catch (err) {
            this.logger.error(`Error processing 'invoice.regenerate': ${err.message}`, err.stack);
            channel.ack(originalMsg);
        }
    }

    // 4. Event: Risiko Kredit Tinggi
    @EventPattern('credit_risk.high')
    async handleHighCreditRisk(@Payload() rawData: any, @Ctx() context: RmqContext) {
        const channel = context.getChannelRef();
        const originalMsg = context.getMessage();

        try {
            const data = this.parsePayload(rawData, originalMsg);
            const orderId = data.order_id || data.id || 'N/A';
            const storeName = data.store_name || 'Outlet Terindikasi Risiko';
            const totalAmount = data.total_amount || 0;
            const riskScore = data.risk_score || 85;

            this.logger.warn(`🚨 [RabbitMQ] Received 'credit_risk.high' for Order #${orderId}`);

            // Kirim Alert Telegram ke Manajemen
            await this.telegramService.sendUrgentRiskAlert({
                orderId,
                storeName,
                totalAmount,
                riskScore,
                riskLevel: 'HIGH',
            });

            // Simpan ke Feed Notifikasi Admin Dashboard
            this.notificationsService.addNotification({
                orderId,
                title: `Peringatan Risiko Kredit: ${storeName}`,
                message: `Order #${orderId.slice(0, 8)} memiliki skor risiko kredit tinggi (${riskScore}/100). Memerlukan otorisasi khusus.`,
                type: 'warning',
                channel: 'telegram',
            });

            channel.ack(originalMsg);
        } catch (err) {
            this.logger.error(`Error processing 'credit_risk.high': ${err.message}`, err.stack);
            channel.ack(originalMsg);
        }
    }

    private parsePayload(rawData: any, msg: any): any {
        if (rawData && typeof rawData === 'object' && Object.keys(rawData).length > 0) {
            return rawData;
        }
        if (msg && msg.content) {
            try {
                return JSON.parse(msg.content.toString());
            } catch {
                return {};
            }
        }
        return {};
    }
}
