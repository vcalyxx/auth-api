const nodemailer = require('nodemailer');
const { getTransporter } = require('../config/mailer');

const APP_NAME = 'Auth API';
const FROM     = process.env.EMAIL_FROM || `${APP_NAME} <noreply@auth-api.com>`;
const APP_URL  = process.env.APP_URL    || 'http://localhost:3000';

const btn = (href, text) =>
  `<a href="${href}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none;font-weight:600;margin:16px 0">${text}</a>`;

const wrap = (body) => `
  <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#111">
    ${body}
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:32px 0">
    <p style="color:#9ca3af;font-size:12px">${APP_NAME}</p>
  </div>`;

const sendVerificationEmail = async (user, token) => {
  const url = `${APP_URL}/auth/verify-email?token=${token}`;
  const transporter = await getTransporter();

  const info = await transporter.sendMail({
    from: FROM,
    to: user.email,
    subject: `Verify your ${APP_NAME} email`,
    html: wrap(`
      <h2 style="margin-bottom:4px">Verify your email</h2>
      <p>Hi ${user.name || 'there'},</p>
      <p>Click below to confirm your address. This link expires in <strong>24 hours</strong>.</p>
      ${btn(url, 'Verify Email')}
      <p style="color:#6b7280;font-size:13px">Or paste this link: <a href="${url}">${url}</a></p>
    `),
  });

  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) console.log('[email] Verification preview:', preview);
};

const sendPasswordResetEmail = async (user, token) => {
  const url = `${APP_URL}/auth/reset-password?token=${token}`;
  const transporter = await getTransporter();

  const info = await transporter.sendMail({
    from: FROM,
    to: user.email,
    subject: `Reset your ${APP_NAME} password`,
    html: wrap(`
      <h2 style="margin-bottom:4px">Reset your password</h2>
      <p>Hi ${user.name || 'there'},</p>
      <p>We received a password reset request. Click below — link expires in <strong>1 hour</strong>.</p>
      ${btn(url, 'Reset Password')}
      <p style="color:#6b7280;font-size:13px">If you didn't request this, you can safely ignore this email.</p>
      <p style="color:#6b7280;font-size:13px">Or paste this link: <a href="${url}">${url}</a></p>
    `),
  });

  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) console.log('[email] Reset preview:', preview);
};

module.exports = { sendVerificationEmail, sendPasswordResetEmail };
