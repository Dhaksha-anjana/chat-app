export interface User {
  id: number;
  username: string;
}

export interface Message {
  id: number;
  user_id: number;
  username: string;
  content: string;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}