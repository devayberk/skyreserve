import jwt from "jsonwebtoken";

const secret = process.env.JWT_ACCESS_SECRET;

if (!secret || secret.length < 64) {
  throw new Error("JWT_ACCESS_SECRET is missing or too short");
}

export function generateAccessToken(
  userId: string,
  sessionId: string
) {
  return jwt.sign(
    { sid: sessionId },
    secret!,
    {
      subject: userId,
      algorithm: "HS256",
      expiresIn: "15m",
      issuer: "skyreserve",
      audience: "skyreserve-api"
    }
  );
}

export function verifyAccessToken(token: string) {
  const payload = jwt.verify(token, secret!, {
    algorithms: ["HS256"],
    issuer: "skyreserve",
    audience: "skyreserve-api"
  });

  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string" ||
    typeof payload.exp !== "number"
  ) {
    throw new Error("Invalid token payload");
  }

  return {
    userId: payload.sub,
    sessionId: payload.sid
  };
}
