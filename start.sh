#!/bin/bash

MYSQL_DATA="/home/runner/mysql_data"
MYSQL_SOCK="/home/runner/mysql_tmp/mysql.sock"

mkdir -p "$MYSQL_DATA" /home/runner/mysql_tmp

if [ ! -f "$MYSQL_DATA/ibdata1" ]; then
  echo "Initializing MariaDB data directory..."
fi

if ! pgrep -x mariadbd > /dev/null 2>&1; then
  echo "Starting MariaDB..."
  mariadbd --datadir="$MYSQL_DATA" --socket="$MYSQL_SOCK" --port=3306 --skip-grant-tables --skip-networking 2>&1 &
  
  for i in $(seq 1 30); do
    if mariadb --socket="$MYSQL_SOCK" -e "SELECT 1" > /dev/null 2>&1; then
      echo "MariaDB is ready"
      break
    fi
    sleep 1
  done
fi

NODE_ENV=development exec npx tsx server/index.ts
