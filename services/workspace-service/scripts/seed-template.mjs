// Dev helper: uploads a minimal Vite+React starter into the S3-compatible store (starter-projects/<TEMPLATE_NAME>/...).
// The real template ships with the platform; this is only for local runs and the e2e script.
import { CreateBucketCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const bucket = process.env.S3_TEMPLATE_BUCKET ?? 'starter-projects';
const name = process.env.TEMPLATE_NAME ?? 'react-vite-tailwind-daisyui-starter';

const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? 'true') === 'true',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? 'rustfsadmin',
    secretAccessKey: process.env.S3_SECRET_KEY ?? 'rustfsadmin',
  },
});

const files = {
  'package.json': JSON.stringify({ name: 'starter', private: true, type: 'module', scripts: { dev: 'vite' } }, null, 2),
  'index.html': '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
  'vite.config.js': "import { defineConfig } from 'vite';\nexport default defineConfig({ server: { host: '0.0.0.0', port: 5173 } });\n",
  'src/main.tsx': "import './index.css';\nconsole.log('hello');\n",
  'src/App.tsx': 'export default function App() { return null; }\n',
  'src/index.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n',
};

try {
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
} catch {
  await client.send(new CreateBucketCommand({ Bucket: bucket }));
}
for (const [path, content] of Object.entries(files)) {
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: `${name}/${path}`, Body: Buffer.from(content) }));
}
console.log(`seeded ${Object.keys(files).length} files into ${bucket}/${name}/`);
