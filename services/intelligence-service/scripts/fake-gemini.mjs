// Dev/e2e helper: a tiny stand-in for the Gemini streamGenerateContent endpoint (SSE), so the whole
// intelligence-service pipeline can be exercised without an API key.
//   node scripts/fake-gemini.mjs [port]      then run the service with GEMINI_BASE_URL=http://localhost:<port>
// Turn 1 asks for read_files(['src/App.tsx']); after the functionResponse it answers with tagged text.
import http from 'node:http';

const port = Number(process.argv[2] ?? process.env.PORT ?? 8099);
const sse = (res, obj) => res.write(`data: ${JSON.stringify(obj)}\r\n\r\n`);
const part = (parts, usage) => ({ candidates: [{ content: { role: 'model', parts }, index: 0 }], ...(usage ? { usageMetadata: usage } : {}) });

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (!req.url?.includes(':streamGenerateContent')) {
        res.writeHead(404).end();
        return;
      }
      const afterTool = body.includes('functionResponse');
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      if (!afterTool) {
        sse(res, part([{ text: '<tool args="src/App.tsx">Reading App.tsx</tool>' }]));
        sse(res, part([{ functionCall: { name: 'read_files', args: { paths: ['src/App.tsx'] } }, thoughtSignature: 'c2ln' }], { promptTokenCount: 120, candidatesTokenCount: 10, totalTokenCount: 130 }));
      } else {
        sse(res, part([{ text: '<message>I will update ' }]));
        sse(res, part([{ text: 'src/App.tsx.</message>\n<file path="src/App.tsx">\nexport default function App() { return <h1>Hello from fake Gemini</h1>; }\n</file>\n<message>Done.</message>' }], { promptTokenCount: 300, candidatesTokenCount: 40, totalTokenCount: 340 }));
      }
      res.end();
    });
  })
  .listen(port, () => console.log(`fake gemini on :${port}`));
