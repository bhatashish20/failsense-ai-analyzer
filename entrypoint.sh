#!/bin/sh

set -e

# Migrate the DB
npm run migrate:up

# Start the server
exec npm run start
