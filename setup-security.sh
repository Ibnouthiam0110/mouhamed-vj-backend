#!/bin/bash

# Generates strong secrets and writes them into .env

set -e

echo "Security configuration for Mouhamed VJ"
echo "======================================"
echo ""

if [ -f ".env" ]; then
    echo ".env file already exists"
    read -p "Do you want to generate NEW secrets? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Exiting without changes"
        exit 0
    fi
fi

echo "Generating strong random secrets..."
echo ""

DB_PASSWORD=$(openssl rand -base64 32)
ADMIN_PASSWORD=$(openssl rand -base64 24)

echo "Generated secrets (save them in a password manager):"
echo "DB_PASSWORD=$DB_PASSWORD"
echo "ADMIN_PASSWORD=$ADMIN_PASSWORD"
echo ""

if [ ! -f ".env" ]; then
    echo "Creating .env file..."
    cp .env.example .env
fi

sed -i "s|^DB_PASSWORD=.*|DB_PASSWORD=$DB_PASSWORD|" .env
sed -i "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=$ADMIN_PASSWORD|" .env

echo ".env file updated."
echo ""
echo "Next steps:"
echo "   1. Never commit .env to git (it is in .gitignore)"
echo "   2. Set PUBLIC_SITE_URL and CORS_ORIGIN for your domain"
echo "   3. Run: npm run seed (creates the admin account)"
echo ""
