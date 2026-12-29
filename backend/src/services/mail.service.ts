import { messageSender, transporter } from "../config/mail";

export async function sendPasswordResetEmail(
  email: string,
  token: string
) {
  const frontendUrl =
    process.env.FRONTEND_URL || "http://localhost:5173";

  const resetUrl = new URL(
    "/reset-password",
    frontendUrl
  );

  resetUrl.searchParams.set("token", token);

  await transporter.sendMail({
    from: messageSender,
    to: email,
    subject: "Reset your SkyReserve password",

    text: `
SkyReserve - Password Reset

We received a request to reset your password.

Reset your password:
${resetUrl.toString()}

This link expires in 15 minutes.

If you did not request this, ignore this email.
    `,

    html: `
      <div style="font-family:Arial;max-width:600px;margin:auto;padding:30px;">
        <h1 style="color:#2563eb;">SkyReserve</h1>
        <p>Your journey starts here.</p>
        <hr>
        <h2>Reset your password</h2>
        <p>We received a password reset request for your account.</p>
        <p>
          <a href="${resetUrl.toString()}"
             style="background:#2563eb;color:white;padding:14px 24px;text-decoration:none;border-radius:8px;">
            Reset Password
          </a>
        </p>
        <p>This link expires in 15 minutes.</p>
        <p>If you did not request this, ignore this email.</p>
        <hr>
        <small>SkyReserve Flight Reservation System</small>
      </div>
    `
  });
}
