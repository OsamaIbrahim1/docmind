import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { DbService } from '../db/db.service';

const COST = 12;
// Compared when the email does not exist, so the response time does not reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', COST);

@Injectable()
export class AuthService {
  constructor(private readonly db: DbService, private readonly jwt: JwtService) {}

  private token(user: { id: string; email: string }) {
    return this.jwt.signAsync({ sub: user.id, email: user.email });
  }

  async register(email: string, password: string) {
    const hash = await bcrypt.hash(password, COST);
    try {
      const { rows } = await this.db.query<{ id: string; email: string }>(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
        [email, hash],
      );
      return { accessToken: await this.token(rows[0]) };
    } catch (err: any) {
      if (err?.code === '23505') throw new ConflictException('Email is already registered');
      throw err;
    }
  }

  async login(email: string, password: string) {
    const { rows } = await this.db.query<{ id: string; email: string; password_hash: string }>(
      'SELECT id, email, password_hash FROM users WHERE lower(email) = $1',
      [email],
    );
    const user = rows[0];
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Invalid email or password');
    return { accessToken: await this.token(user) };
  }
}
