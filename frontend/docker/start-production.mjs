const keyPattern = /^[a-f0-9]{64}$/;

function validPublicOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      && url.pathname === "/" && !url.search && !url.hash;
  } catch {
    return false;
  }
}

const { FRONTEND_URL, BACKEND_API_URL, SKYRESERVE_INGRESS_KEY, SKYRESERVE_BFF_KEY } = process.env;
const invalid = [];
if (!validPublicOrigin(FRONTEND_URL)) invalid.push("FRONTEND_URL");
if (BACKEND_API_URL !== "http://backend:3000") invalid.push("BACKEND_API_URL");
if (!keyPattern.test(SKYRESERVE_INGRESS_KEY ?? "")) invalid.push("SKYRESERVE_INGRESS_KEY");
if (!keyPattern.test(SKYRESERVE_BFF_KEY ?? "") || SKYRESERVE_BFF_KEY === SKYRESERVE_INGRESS_KEY) {
  invalid.push("SKYRESERVE_BFF_KEY");
}

if (invalid.length) {
  console.error(`Invalid production frontend configuration: ${invalid.join(", ")}`);
  process.exitCode = 1;
} else {
  await import("./server.js");
}
