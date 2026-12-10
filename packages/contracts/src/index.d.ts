export interface HealthResponse {
  status: 'ok';
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'CUSTOMER' | 'ADMIN';
}

export interface RegistrationResponse {
  user: PublicUser;
}

export interface LoginResponse {
  token: string;
  user: PublicUser;
}
