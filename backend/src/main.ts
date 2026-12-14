import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { getEnv } from './config/env';

async function bootstrap() {
  const env = getEnv(); // fails fast with a clear message when something is missing
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.set('trust proxy', 1); // behind nginx, so rate limiting sees the real client IP
  app.use(helmet());
  app.enableCors({ origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()) });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  const config = new DocumentBuilder()
    .setTitle('DocMind API')
    .setDescription('Upload documents, ask questions, get answers with citations.\n\nSign in with /auth/login, then press "Authorize" and paste the accessToken.')
    .setVersion('0.1')
    .addBearerAuth()
    .addServer(process.env.SWAGGER_SERVER_URL || '/')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config));

  await app.listen(env.PORT);
}
bootstrap();
