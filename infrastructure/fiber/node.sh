#!/bin/sh
set -eu
umask 077

key=/fiber/ckb/key
password=/lab-secret/password

if [ "${1:-}" = provisioned ]; then
    [ -s "$key" ] && [ -s "$password" ]
    exit
fi

if [ "${1:-}" = provision ]; then
    password=/lab-provision/password
    if [ -s "$key" ] && [ -s "$password" ]; then
        exit 0
    fi
    if [ -e "$key" ] || [ -e "$password" ]; then
        echo "Incomplete provisioning. Inspect the node volumes before retrying." >&2
        exit 1
    fi
    tr -d '\r' < /lab-seed | LC_ALL=C grep -Eq '^[0-9a-fA-F]{64}$' ||
        { echo "A raw 32-byte CKB key is required for provisioning." >&2; exit 1; }
    mkdir -p /fiber/ckb
    tmp_password=$(mktemp /lab-provision/.password.XXXXXX)
    tmp_key=$(mktemp /fiber/ckb/.key.XXXXXX)
    trap 'rm -f "$tmp_password" "$tmp_key"' EXIT
    od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$tmp_password"
    [ "$(wc -c < "$tmp_password")" -eq 64 ]
    cp /lab-seed "$tmp_key"
    ln "$tmp_password" "$password"
    ln "$tmp_key" "$key"
    exit 0
fi

[ -s "$key" ] && [ -s "$password" ] ||
    { echo "Run Start-FiberLab.ps1 to provision this node first." >&2; exit 1; }

# FNN reads this variable when encrypting and unlocking the copied CKB key.
FIBER_SECRET_KEY_PASSWORD=$(cat "$password")
export FIBER_SECRET_KEY_PASSWORD
exec /usr/local/bin/fnn -d /fiber -c /lab/testnet.yml
