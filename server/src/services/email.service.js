import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;

export const isEmailConfigured = () => Boolean(env.smtp.host);

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/**
 * Sends an email when SMTP is configured. In development without SMTP the
 * message is logged to the console so flows can be tested locally.
 */
export async function sendEmail({ to, subject, text, html }) {
  if (!isEmailConfigured()) {
    console.log(`\n[email:dev] To: ${to}\n[email:dev] Subject: ${subject}\n${text || html}\n`);
    return { delivered: false };
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  await transporter.sendMail({ from: env.smtp.from, to, subject, text, html });
  return { delivered: true };
}

const layout = (title, bodyHtml) => `
  <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#f5f6fa;padding:32px">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px;border:1px solid #e6e8f0">
      <div style="font-size:22px;font-weight:800;color:#4f46e5;margin-bottom:20px">Chatly</div>
      <h1 style="font-size:19px;color:#111827;margin:0 0 12px">${escapeHtml(title)}</h1>
      ${bodyHtml}
      <p style="font-size:12px;color:#9ca3af;margin-top:28px">If you didn't request this, you can safely ignore this email.</p>
    </div>
  </div>`;

export async function sendVerificationEmail(user, token) {
  const link = `${env.clientUrl}/verify-email?token=${encodeURIComponent(token)}`;
  const minutes = Math.round(env.verificationTokenTtlMs / 60000);
  return sendEmail({
    to: user.email,
    subject: 'Verify your Chatly email address',
    text: `Hi ${user.fullName},\n\nWelcome to Chatly! Verify your email by opening this link (valid for 24 hours):\n${link}\n\nIf you didn't create this account, ignore this email.`,
    html: layout(
      'Verify your email',
      `<p style="color:#374151;font-size:15px;line-height:1.6">Hi ${escapeHtml(user.fullName)}, welcome to Chatly! Please confirm your email address (link valid for ${minutes} minutes).</p>
       <p style="margin:22px 0"><a href="${link}" style="background:#4f46e5;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">Verify email address</a></p>
       <p style="color:#6b7280;font-size:13px;word-break:break-all">Or copy this link: ${link}</p>`
    ),
  });
}

export async function sendPasswordResetEmail(user, token) {
  const link = `${env.clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const minutes = Math.round(env.resetTokenTtlMs / 60000);
  return sendEmail({
    to: user.email,
    subject: 'Reset your Chatly password',
    text: `Hi ${user.fullName},\n\nWe received a request to reset your Chatly password. Open this link within ${minutes} minutes:\n${link}\n\nIf you didn't request this, ignore this email — your password stays the same.`,
    html: layout(
      'Reset your password',
      `<p style="color:#374151;font-size:15px;line-height:1.6">Hi ${escapeHtml(user.fullName)}, we received a request to reset your password. This link is valid for ${minutes} minutes and can be used once.</p>
       <p style="margin:22px 0"><a href="${link}" style="background:#4f46e5;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">Reset password</a></p>
       <p style="color:#6b7280;font-size:13px;word-break:break-all">Or copy this link: ${link}</p>`
    ),
  });
}
