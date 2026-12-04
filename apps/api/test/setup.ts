const authEnvironment = {
  AUTH_JWT_SECRET: 'test-secret-with-at-least-32-characters',
  AUTH_JWT_ISSUER: 'ansoegningsplatformen-api',
  AUTH_JWT_AUDIENCE: 'ansoegningsplatformen-web',
  AUTH_ACCESS_TOKEN_TTL_SECONDS: '600',
  AUTH_ONBOARDING_TOKEN_TTL_SECONDS: '900',
  AUTH_REFRESH_TOKEN_TTL_SECONDS: '604800',
  AUTH_ACCESS_COOKIE_NAME: 'sk_access',
  AUTH_REFRESH_COOKIE_NAME: 'sk_refresh',
  AUTH_ACCESS_COOKIE_PATH: '/api',
  AUTH_REFRESH_COOKIE_PATH: '/api/auth',
  AUTH_COOKIE_SECURE: 'false',
};

for (const [name, value] of Object.entries(authEnvironment)) {
  process.env[name] = value;
}

process.env.R2_BUCKET_NAME = 'test-bucket';
process.env.R2_ENDPOINT = 'http://127.0.0.1:19000';
process.env.PUBLIC_URL = 'https://documents.example.com';
