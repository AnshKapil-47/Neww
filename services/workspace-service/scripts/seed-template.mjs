// Dev helper: uploads a minimal Vite+React starter into MinIO (starter-projects/<TEMPLATE_NAME>/...).
// The real template ships with the platform; this is only for local runs and the e2e script.
import { Client } from 'minio';

const url = new URL(process.env.MINIO_URL ?? 'http://localhost:9000');
const bucket = process.env.MINIO_TEMPLATE_BUCKET ?? 'starter-projects';
const name = process.env.TEMPLATE_NAME ?? 'react-vite-tailwind-daisyui-starter';

const client = new Client({
  endPoint: url.hostname,
  port: Number(url.port || 80),
  useSSL: url.protocol === 'https:',
  accessKey: process.env.MINIO_ACCESS_KEY ?? 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY ?? 'minioadmin',
});

const files = {
  'package.json': JSON.stringify({ name: 'starter', private: true, type: 'module', scripts: { dev: 'vite' } }, null, 2),
  'index.html': '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
  'vite.config.js': "import { defineConfig } from 'vite';\nexport default defineConfig({ server: { host: '0.0.0.0', port: 5173 } });\n",
  'src/main.tsx': "import './index.css';\nconsole.log('hello');\n",
  'src/App.tsx': 'export default function App() { return null; }\n',
  'src/index.css': '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n',
};

if (!(await client.bucketExists(bucket))) await client.makeBucket(bucket);
for (const [path, content] of Object.entries(files)) {
  await client.putObject(bucket, `${name}/${path}`, Buffer.from(content), Buffer.byteLength(content));
}
console.log(`seeded ${Object.keys(files).length} files into ${bucket}/${name}/`);
