import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as handlebars from 'handlebars';

export interface OrderConfirmedEmailData {
    orderId: string;
    storeName: string;
    totalAmount: number;
    approvedBy: string;
    approvalTier: string;
    downloadUrl: string;
}

export interface OrderRejectedEmailData {
    orderId: string;
    storeName: string;
    salesRepName: string;
    rejectedBy: string;
    rejectionReason: string;
}

@Injectable()
export class EmailService {
    private readonly logger = new Logger(EmailService.name);
    private transporter: nodemailer.Transporter;

    constructor(private configService: ConfigService) {
        const host = this.configService.get<string>('SMTP_HOST', 'localhost');
        const port = this.configService.get<number>('SMTP_PORT', 1025);
        const user = this.configService.get<string>('SMTP_USER', '');
        const pass = this.configService.get<string>('SMTP_PASS', '');

        this.transporter = nodemailer.createTransport({
            host,
            port,
            secure: false, // port 1025 Mailpit tidak pakai TLS
            auth: user ? { user, pass } : undefined,
        });

        this.logger.log(`Initialized SMTP transport connected to ${host}:${port} (Mailpit)`);
    }

    private formatRupiah(amount: number): string {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(amount);
    }

    // 1. Kirim Email Konfirmasi Pesanan Resmi (+ Link Faktur)
    async sendOrderConfirmation(to: string, data: OrderConfirmedEmailData): Promise<boolean> {
        const from = this.configService.get<string>('SMTP_FROM', 'notifications@routeforce.local');
        const subject = `[RouteForce] Pesanan Disetujui: #${data.orderId} - ${data.storeName}`;

        const templateSource = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; color: #0f172a;">
        <div style="border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="color: #0284c7; margin: 0; font-size: 20px;">RouteForce Precision Distribution</h2>
          <p style="color: #64748b; margin: 4px 0 0; font-size: 13px;">Konfirmasi Pesanan & Faktur Resmi Penjualan</p>
        </div>

        <p>Yth. Mitra <strong>{{storeName}}</strong>,</p>
        <p>Pesanan Anda telah berhasil diverifikasi dan <strong>DISETUJUI</strong> oleh tim operasional kami.</p>

        <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <table style="width: 100%; font-size: 14px; border-collapse: collapse;">
            <tr>
              <td style="color: #64748b; padding: 4px 0;">Nomor Pesanan:</td>
              <td style="font-weight: 600; text-align: right;">{{orderId}}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;">Total Nilai Transaksi:</td>
              <td style="font-weight: 700; color: #059669; text-align: right;">{{formattedTotal}}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;">Diverifikasi Oleh:</td>
              <td style="text-align: right;">{{approvedBy}} ({{approvalTier}})</td>
            </tr>
          </table>
        </div>

        <div style="text-align: center; margin: 30px 0;">
          <a href="{{downloadUrl}}" style="background-color: #0284c7; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
            📄 Unduh Faktur PDF Resmi
          </a>
        </div>

        <p style="font-size: 12px; color: #64748b; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
          Email ini dibuat secara otomatis oleh RouteForce Omnichannel Notification Engine. Harap simpan dokumen faktur untuk keperluan rekonsiliasi saat armada pengiriman tiba di toko Anda.
        </p>
      </div>
    `;

        const template = handlebars.compile(templateSource);
        const html = template({
            ...data,
            formattedTotal: this.formatRupiah(data.totalAmount),
        });

        try {
            const info = await this.transporter.sendMail({
                from,
                to: to || 'store.owner@sinarjaya.local',
                subject,
                html,
            });
            this.logger.log(`📧 [EmailService] Confirmation email sent to ${to || 'store.owner@sinarjaya.local'} (MsgID: ${info.messageId})`);
            return true;
        } catch (err) {
            this.logger.error(`❌ [EmailService] Failed to send confirmation email: ${err.message}`, err.stack);
            return false;
        }
    }

    // 2. Kirim Email Penolakan Pesanan (+ Alasan Wajib)
    async sendOrderRejection(to: string, data: OrderRejectedEmailData): Promise<boolean> {
        const from = this.configService.get<string>('SMTP_FROM', 'notifications@routeforce.local');
        const subject = `[RouteForce] Pesanan DITOLAK: #${data.orderId} - ${data.storeName}`;

        const templateSource = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #fecdd3; border-radius: 8px; color: #0f172a;">
        <div style="border-bottom: 2px solid #e11d48; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="color: #e11d48; margin: 0; font-size: 20px;">RouteForce Procurement Governance</h2>
          <p style="color: #64748b; margin: 4px 0 0; font-size: 13px;">Pemberitahuan Penolakan Pesanan Lapangan</p>
        </div>

        <p>Halo <strong>{{salesRepName}}</strong>,</p>
        <p>Pesanan yang Anda buat untuk toko <strong>{{storeName}}</strong> telah <strong>DITOLAK</strong> oleh tim supervisor/manajemen.</p>

        <div style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 6px; padding: 16px; margin: 20px 0;">
          <p style="margin: 0 0 8px 0; font-weight: 700; color: #9f1239;">Alasan Penolakan Resmi:</p>
          <blockquote style="margin: 0; padding-left: 12px; border-left: 3px solid #e11d48; color: #881337; font-style: italic;">
            "{{rejectionReason}}"
          </blockquote>
          <p style="margin: 12px 0 0 0; font-size: 12px; color: #9f1239;">Ditolak oleh: <strong>{{rejectedBy}}</strong></p>
        </div>

        <p style="font-size: 13px; color: #334155;">
          Tindakan yang Disarankan: Silakan hubungi pemilik toko untuk menyelesaikan kewajiban pembayaran tertunggak atau sesuaikan kuantitas barang sebelum mengajukan pesanan baru.
        </p>
      </div>
    `;

        const template = handlebars.compile(templateSource);
        const html = template(data);

        try {
            const info = await this.transporter.sendMail({
                from,
                to: to || 'sales.rep@routeforce.local',
                subject,
                html,
            });
            this.logger.log(`📧 [EmailService] Rejection email sent to ${to || 'sales.rep@routeforce.local'} (MsgID: ${info.messageId})`);
            return true;
        } catch (err) {
            this.logger.error(`❌ [EmailService] Failed to send rejection email: ${err.message}`, err.stack);
            return false;
        }
    }
}
