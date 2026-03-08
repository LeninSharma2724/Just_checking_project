import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

let pool: mysql.Pool;

export function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      socketPath: '/home/runner/mysql_tmp/mysql.sock',
      user: 'root',
      database: 'currency_exchange',
      waitForConnections: true,
      connectionLimit: 10,
    });
  }
  return pool;
}

export async function initDatabase() {
  const tempPool = mysql.createPool({
    socketPath: '/home/runner/mysql_tmp/mysql.sock',
    user: 'root',
    waitForConnections: true,
    connectionLimit: 2,
  });

  await tempPool.execute('CREATE DATABASE IF NOT EXISTS currency_exchange');
  await tempPool.end();

  const db = getPool();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role ENUM('admin', 'user') DEFAULT 'user',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS currencies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(10) UNIQUE NOT NULL,
      name VARCHAR(100) NOT NULL,
      symbol VARCHAR(10) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS exchange_rates (
      id INT AUTO_INCREMENT PRIMARY KEY,
      base_currency_code VARCHAR(10) NOT NULL,
      target_currency_code VARCHAR(10) NOT NULL,
      rate DECIMAL(20, 10) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY unique_pair (base_currency_code, target_currency_code),
      FOREIGN KEY (base_currency_code) REFERENCES currencies(code) ON DELETE CASCADE,
      FOREIGN KEY (target_currency_code) REFERENCES currencies(code) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS conversions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      from_currency VARCHAR(10) NOT NULL,
      to_currency VARCHAR(10) NOT NULL,
      amount DECIMAL(20, 4) NOT NULL,
      result DECIMAL(20, 4) NOT NULL,
      rate_used DECIMAL(20, 10) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS security_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      event_type VARCHAR(50) NOT NULL,
      ip_address VARCHAR(45),
      method VARCHAR(10),
      path VARCHAR(255),
      status_code INT,
      user_id INT,
      username VARCHAR(255),
      detail TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log('Database tables initialized');
}

export async function seedDatabase() {
  const db = getPool();

  const [existingUsers] = await db.execute<mysql.RowDataPacket[]>(
    'SELECT COUNT(*) as count FROM users'
  );

  if (existingUsers[0].count > 0) {
    console.log('Database already seeded');
    return;
  }

  const adminPassword = await bcrypt.hash('admin123', 10);
  const userPassword = await bcrypt.hash('user123', 10);

  await db.execute(
    'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
    ['admin', adminPassword, 'admin']
  );
  await db.execute(
    'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
    ['demo', userPassword, 'user']
  );

  const currencies = [
    ['USD', 'US Dollar', '$'],
    ['EUR', 'Euro', '\u20AC'],
    ['GBP', 'British Pound', '\u00A3'],
    ['JPY', 'Japanese Yen', '\u00A5'],
    ['CAD', 'Canadian Dollar', 'C$'],
    ['AUD', 'Australian Dollar', 'A$'],
    ['CHF', 'Swiss Franc', 'CHF'],
    ['CNY', 'Chinese Yuan', '\u00A5'],
    ['INR', 'Indian Rupee', '\u20B9'],
    ['BRL', 'Brazilian Real', 'R$'],
    ['MXN', 'Mexican Peso', 'MX$'],
    ['KRW', 'South Korean Won', '\u20A9'],
    ['SGD', 'Singapore Dollar', 'S$'],
    ['HKD', 'Hong Kong Dollar', 'HK$'],
    ['SEK', 'Swedish Krona', 'kr'],
  ];

  for (const [code, name, symbol] of currencies) {
    await db.execute(
      'INSERT INTO currencies (code, name, symbol) VALUES (?, ?, ?)',
      [code, name, symbol]
    );
  }

  const rates: [string, string, number][] = [
    ['USD', 'EUR', 0.9234],
    ['USD', 'GBP', 0.7891],
    ['USD', 'JPY', 149.5200],
    ['USD', 'CAD', 1.3562],
    ['USD', 'AUD', 1.5327],
    ['USD', 'CHF', 0.8821],
    ['USD', 'CNY', 7.2450],
    ['USD', 'INR', 83.1200],
    ['USD', 'BRL', 4.9730],
    ['USD', 'MXN', 17.1500],
    ['USD', 'KRW', 1328.50],
    ['USD', 'SGD', 1.3412],
    ['USD', 'HKD', 7.8210],
    ['USD', 'SEK', 10.4520],
    ['EUR', 'GBP', 0.8546],
    ['EUR', 'JPY', 161.9200],
    ['EUR', 'CHF', 0.9553],
    ['GBP', 'JPY', 189.4800],
    ['GBP', 'EUR', 1.1702],
  ];

  for (const [base, target, rate] of rates) {
    await db.execute(
      'INSERT INTO exchange_rates (base_currency_code, target_currency_code, rate) VALUES (?, ?, ?)',
      [base, target, rate]
    );
  }

  console.log('Database seeded with initial data');
}
