import { createTransport } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export type SendMail = (mail: Mail) => Promise<void>;

export function smtpMail(url: string, from: string): SendMail {
  // Links in these emails open accounts, so they leave this computer only encrypted.
  const local = new URL(url).hostname === '127.0.0.1';
  const transport = createTransport({ url, requireTLS: !local, connectionTimeout: 10_000 });
  return async (mail) => void (await transport.sendMail({ from, ...mail }));
}
