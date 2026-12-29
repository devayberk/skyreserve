# Trusted client address

The local Compose gateway publishes port 5173 on loopback by default. It replaces forwarded address headers with the address from its client connection. Next.js forwards that address to Express only after validating the gateway key. Express accepts it only from a request with the separate BFF key. Direct backend clients are limited by their socket address.

Configure two independent random 32-byte values as 64 lowercase hexadecimal characters in the ignored root `.env`. `SKYRESERVE_INGRESS_KEY` is shared by the gateway and frontend. `SKYRESERVE_BFF_KEY` is shared by the frontend and backend. Keep frontend and backend listeners private wherever the gateway handles public requests.

The included gateway configuration is for local HTTP. In an HTTPS environment, set `FRONTEND_URL` to the public HTTPS origin. The trusted ingress must see the originating client connection or receive its address exclusively from an explicitly trusted upstream. NAT can make multiple clients look like one address. Authenticated booking and cancellation quotas still use the verified account ID.
