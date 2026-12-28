import nodemailer from 'nodemailer';
import type { AppConfig } from '../config.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Envoi SMTP des fiches au client (configuration dans app.yaml). */
export class MailService {
  constructor(private readonly config: AppConfig) {}

  isConfigured(): boolean {
    const { mail } = this.config;
    return mail.enabled && Boolean(mail.host && mail.from);
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.isConfigured()) {
      throw new Error(
        'Envoi d’e-mail non configuré : renseigne la section « mail » de config/app.yaml.',
      );
    }

    const { mail } = this.config;
    const transporter = nodemailer.createTransport({
      host: mail.host,
      port: mail.port,
      secure: mail.secure,
      auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
    });

    await transporter.sendMail({
      from: mail.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  }
}
