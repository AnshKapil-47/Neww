import bcrypt from 'bcryptjs';
import { BadRequestError, UnauthorizedError, signAccessToken } from '@lovable/common';
import type { UserRecord, UserRepository } from '../repositories/types.js';
import type { AuthResponse, LoginRequest, SignUpRequest } from '../schemas.js';

/** Spring's BCryptPasswordEncoder default strength. */
const BCRYPT_ROUNDS = 10;

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly jwtSecret: string,
  ) {}

  async signUp(request: SignUpRequest): Promise<AuthResponse> {
    if (await this.users.findByUsername(request.username)) {
      throw new BadRequestError(`User already exists with username: ${request.username}`);
    }
    const passwordHash = await bcrypt.hash(request.password, BCRYPT_ROUNDS);
    const user = await this.users.create({ username: request.username, name: request.name, passwordHash });
    return this.authResponse(user);
  }

  async login(request: LoginRequest): Promise<AuthResponse> {
    // DaoAuthenticationProvider hides "user not found" behind BadCredentialsException.
    const bad = () => new UnauthorizedError('Authentication failed: Bad credentials');
    const user = await this.users.findByUsername(request.username);
    // Soft-deleted users cannot log in (Java never checked deleted_at).
    if (!user || user.deletedAt || !user.password) throw bad();
    if (!(await bcrypt.compare(request.password, user.password))) throw bad();
    return this.authResponse(user);
  }

  private async authResponse(user: UserRecord): Promise<AuthResponse> {
    const username = user.username ?? '';
    const token = await signAccessToken({ userId: user.id, username, name: user.name }, this.jwtSecret);
    return { token, user: { id: user.id, username, name: user.name } };
  }
}
