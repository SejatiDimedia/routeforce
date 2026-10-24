import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as amqp from 'amqplib';
import { EmailService } from '../channels/email/email.service';
import { WhatsAppService } from '../channels/whatsapp/whatsapp.service';
import { TelegramService } from '../channels/telegram/telegram.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class OrderEventConsumer implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(OrderEventConsumer.name);
    private conn: amqp.ChannelModel | null = null;
    private channel: amqp.Channel | null = null;

    constructor(
        private readonly emailService: EmailService,
        private readonly whatsAppService: WhatsAppService,
        private readonly telegramService: TelegramService,
        private readonly notificationsService: NotificationsService,
    ) { }

    async onModuleInit() {
        const rmqUrl = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672/';
        const queue = process.env.RABBITMQ_QUEUE || 'routeforce.notifications';
        const exchange = process.env.RABBITMQ_EXCHANGE || 'routeforce.events';

        // 1. Deklarasi DLX (Dead Letter Exchange) & DLQ (Dead Letter Queue)
        const dlxExchange = 'routeforce.dlx';
        const dlqQueue = 'routeforce.notifications.dlq';
        const dlqRoutingKey = 'notifications.dead';

        try {
            this.conn = await amqp.connect(rmqUrl);
            this.channel = await this.conn.createChannel();

            // Buat DLX bertipe 'direct'
            await this.channel.assertExchange(dlxExchange, 'direct', { durable: true });
            // Buat antrean penampung (DLQ) dan ikat (bind) ke DLX
            await this.channel.assertQueue(dlqQueue, { durable: true });
            await this.channel.bindQueue(dlqQueue, dlxExchange, dlqRoutingKey);

            await this.channel.assertExchange(exchange, 'topic', { durable: true });
            await this.channel.assertQueue(queue, {
                durable: true, arguments: {
                    'x-dead-letter-exchange': dlxExchange,
                    'x-dead-letter-routing-key': dlqRoutingKey
                }
            });

            const bindingKeys = [
                'order.created',
                'order.confirmed',
                'order.rejected',
                'invoice.regenerate',
                'credit_risk.high',
            ];


            for (const key of bindingKeys) {
                await this.channel.bindQueue(queue, exchange, key);
                this.logger.log(`🔗 Queue '${queue}' bound to '${exchange}' [${key}]`);
            }

            await this.channel.prefetch(10);
            this.logger.log(`🎧 Active AMQP consumer listening on queue '${queue}'`);

            this.channel.consume(queue, async (msg) => {
                if (!msg) return;
                const routingKey = msg.fields.routingKey;

                // 1. Validasi Format Data (Fail-fast: jika JSON rusak, langsung lempar ke DLQ tanpa retry)
                let data: any;
                try {
                    data = JSON.parse(msg.content.toString());
                } catch (parseErr) {
                    this.logger.error(`❌ [Permanent Error] Malformed JSON in message (${routingKey}). Sending directly to DLQ: ${parseErr.message}`);
                    this.channel?.nack(msg, false, false);
                    return;
                }

                // 2. Pemrosesan Notifikasi dengan Retry (Maksimal 3x jika server email/WA/Telegram down)
                const maxRetries = 3;

                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    try {
                        await this.routeMessage(routingKey, data);
                        this.channel?.ack(msg); // ✅ Sukses kirim notifikasi
                        break;
                    } catch (err) {
                        this.logger.warn(`⚠️ [Attempt ${attempt}/${maxRetries}] Failed to route notification (${routingKey}): ${err.message}`);
                        if (attempt < maxRetries) {
                            // Jeda waktu bertahap: 1 detik, 2 detik...
                            await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
                        } else {
                            this.logger.error(`❌ [Max Retries Reached] Permanent failure processing message (${routingKey}). Sending to DLQ...`, err.stack);
                            this.channel?.nack(msg, false, false); // ❌ Menyerah setelah 3x gagal -> masuk DLQ
                        }
                    }
                }
            });

        } catch (err) {
            this.logger.error(`Failed to connect to RabbitMQ broker: ${err.message}`, err.stack);
        }
    }

    async onModuleDestroy() {
        try {
            await this.channel?.close();
            await this.conn?.close();
        } catch { }
    }

    private async routeMessage(routingKey: string, data: any) {
        switch (routingKey) {
            case 'order.created':
                await this.handleOrderCreated(data);
                break;
            case 'order.confirmed':
                await this.handleOrderConfirmed(data);
                break;
            case 'order.rejected':
                await this.handleOrderRejected(data);
                break;
            case 'invoice.regenerate':
                await this.handleInvoiceRegenerate(data);
                break;
            case 'credit_risk.high':
                await this.handleHighCreditRisk(data);
                break;
            default:
                this.logger.warn(`Unhandled routing key: ${routingKey}`);
        }
    }


    // 0. Event: Pesanan Baru Masuk dari Sales Rep di Lapangan
    async handleOrderCreated(data: any) {
        const orderId = data.order_id || data.id || 'N/A';
        const storeName = data.store_name || (data.store_id ? `Outlet #${data.store_id.slice(0, 8)}` : 'Outlet Mitra');
        const totalAmount = data.total_amount || 0;
        const itemsCount = Array.isArray(data.items) ? data.items.length : 0;

        this.logger.log(`📥 [RabbitMQ] Received 'order.created' for Order #${orderId}`);

        // Simpan ke Feed Notifikasi Admin Dashboard
        this.notificationsService.addNotification({
            orderId,
            title: `Pesanan Baru Masuk (${storeName})`,
            message: `Sales Rep membuat pesanan baru #${orderId.slice(0, 8)} (${itemsCount} produk) senilai Rp ${totalAmount.toLocaleString('id-ID')}. Menunggu review / persetujuan.`,
            type: 'order_created',
            channel: 'system',
        });
    }



    // 1. Event: Pesanan Disetujui (Tier 0, Tier 1, atau Tier 2)
    async handleOrderConfirmed(data: any) {
        const orderId = data.order_id || data.id || 'N/A';
        const storeName = data.store_name || (data.store_id ? `Outlet #${data.store_id.slice(0, 8)}` : 'Outlet Mitra');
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
            type: 'order_confirmed',
            channel: 'email',
        });
    }

    // 2. Event: Pesanan Ditolak oleh Supervisor atau Owner
    async handleOrderRejected(data: any) {
        const orderId = data.order_id || data.id || 'N/A';
        const storeName = data.store_name || (data.store_id ? `Outlet #${data.store_id.slice(0, 8)}` : 'Outlet Mitra');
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
            type: 'order_rejected',
            channel: 'email',
        });
    }

    // 3. Event: Faktur Diregenerasi Ulang
    async handleInvoiceRegenerate(data: any) {
        const orderId = data.order_id || data.id || 'N/A';
        this.logger.log(`📥 [RabbitMQ] Received 'invoice.regenerate' for Order #${orderId}`);

        this.notificationsService.addNotification({
            orderId,
            title: `Faktur Diperbarui (#${orderId.slice(0, 8)})`,
            message: `Faktur penjualan untuk order #${orderId} telah berhasil digenerate ulang di latar belakang.`,
            type: 'invoice_generated',
            channel: 'system',
        });
    }

    // 4. Event: Risiko Kredit Tinggi
    async handleHighCreditRisk(data: any) {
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
            type: 'credit_risk_alert',
            channel: 'telegram',
        });
    }
}
