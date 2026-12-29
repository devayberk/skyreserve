#!/bin/sh
set -eu

if [ "$(id -u)" -eq 0 ]; then
    printf '%s\n' 'The HTTPS gateway requires an unprivileged UID.' >&2
    exit 1
fi
if [ "${#SKYRESERVE_INGRESS_KEY}" -ne 64 ]; then
    printf '%s\n' 'The gateway key must be 64 lowercase hex characters.' >&2
    exit 1
fi
case "$SKYRESERVE_INGRESS_KEY" in
    *[!a-f0-9]*)
        printf '%s\n' 'The gateway key must be 64 lowercase hex characters.' >&2
        exit 1
        ;;
esac
if [ ! -r /run/tls/fullchain.pem ] || [ ! -r /run/tls/privkey.pem ]; then
    printf '%s\n' 'The unprivileged gateway cannot read its TLS files.' >&2
    exit 1
fi

umask 077
mkdir -p /tmp/skyreserve-nginx
envsubst '${SKYRESERVE_INGRESS_KEY}' < /ops/nginx.conf.template > /tmp/skyreserve-nginx/nginx.conf
exec nginx -g 'daemon off;' -c /tmp/skyreserve-nginx/nginx.conf
