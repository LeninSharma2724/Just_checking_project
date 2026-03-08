export interface User {
  id: number;
  username: string;
  password?: string;
  role: 'admin' | 'user';
  created_at: string;
}

export interface Currency {
  id: number;
  code: string;
  name: string;
  symbol: string;
  created_at: string;
}

export interface ExchangeRate {
  id: number;
  base_currency_code: string;
  target_currency_code: string;
  rate: number;
  updated_at: string;
  base_currency_name?: string;
  base_currency_symbol?: string;
  target_currency_name?: string;
  target_currency_symbol?: string;
}

export interface Conversion {
  id: number;
  user_id: number;
  from_currency: string;
  to_currency: string;
  amount: number;
  result: number;
  rate_used: number;
  created_at: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
}

export interface ConvertRequest {
  from: string;
  to: string;
  amount: number;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
}
