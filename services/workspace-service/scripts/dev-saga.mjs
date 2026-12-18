// Dev helper: plays the intelligence-service side of the file-storage saga.
//   node scripts/dev-saga.mjs <projectId> <path> <content>
// Publishes a FileStoreRequestEvent and prints the FileStoreResponseEvent that comes back.
import { randomUUID } from 'node:crypto';
import { Kafka, logLevel } from 'kafkajs';

const [projectId, filePath, content] = process.argv.slice(2);
const sagaId = process.env.SAGA_ID ?? randomUUID();
const kafka = new Kafka({ clientId: 'dev-saga', brokers: (process.env.KAFKA_BROKERS ?? 'localhost:29092').split(','), logLevel: logLevel.NOTHING });

const consumer = kafka.consumer({ groupId: `dev-saga-${randomUUID()}` });
await consumer.connect();
await consumer.subscribe({ topic: 'file-store-responses', fromBeginning: false });
const reply = new Promise((resolve) =>
  consumer.run({
    eachMessage: async ({ message }) => {
      const body = JSON.parse(message.value.toString());
      if (body.sagaId === sagaId) resolve(body);
    },
  }),
);
await new Promise((r) => setTimeout(r, 1500)); // let the consumer join before producing

const producer = kafka.producer();
await producer.connect();
await producer.send({
  topic: 'file-storage-request-event',
  messages: [{ key: `project-${projectId}`, value: JSON.stringify({ projectId: Number(projectId), sagaId, filePath, content, userId: 1 }) }],
});
await producer.disconnect();

const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('no response within 20s')), 20_000));
console.log(JSON.stringify(await Promise.race([reply, timeout])));
await consumer.disconnect();
process.exit(0);
