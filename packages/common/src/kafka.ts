import { Kafka, Partitioners, logLevel, type Consumer, type Producer } from 'kafkajs';
import type { z } from 'zod';

/** Same shape the Java KafkaTemplate used: JSON value, optional String key. */
export interface EventPublisher {
  publish(topic: string, key: string | null, value: unknown): Promise<void>;
}

type Logger = {
  info(o: unknown, m?: string): void;
  warn(o: unknown, m?: string): void;
  error(o: unknown, m?: string): void;
};

export function createKafka(clientId: string, brokers: string): Kafka {
  return new Kafka({
    clientId,
    brokers: brokers.split(',').map((b) => b.trim()).filter(Boolean),
    logLevel: logLevel.WARN,
    retry: { retries: 8, initialRetryTime: 300 },
  });
}

/** Spring auto-created topics on first use; do it explicitly so consumers can subscribe at startup. */
export async function ensureTopics(kafka: Kafka, topics: string[]): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();
  try {
    const existing = new Set(await admin.listTopics());
    const missing = topics.filter((t) => !existing.has(t));
    // (createTopics on an existing topic works but kafkajs logs it at ERROR level)
    if (missing.length > 0) {
      await admin.createTopics({ waitForLeaders: true, topics: missing.map((topic) => ({ topic })) });
    }
  } finally {
    await admin.disconnect();
  }
}

export async function kafkaHealthy(kafka: Kafka): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();
  try {
    await admin.describeCluster();
  } finally {
    await admin.disconnect();
  }
}

export class KafkaPublisher implements EventPublisher {
  private readonly producer: Producer;
  constructor(kafka: Kafka) {
    this.producer = kafka.producer({ allowAutoTopicCreation: true, createPartitioner: Partitioners.DefaultPartitioner });
  }
  connect(): Promise<void> {
    return this.producer.connect();
  }
  disconnect(): Promise<void> {
    return this.producer.disconnect();
  }
  async publish(topic: string, key: string | null, value: unknown): Promise<void> {
    await this.producer.send({
      topic,
      messages: [{ key, value: JSON.stringify(value) }],
    });
  }
}

export interface JsonConsumerOptions<S extends z.ZodType> {
  groupId: string;
  topic: string;
  schema: S;
  handler: (event: z.output<S>) => Promise<void>;
  log: Logger;
}

/**
 * Starts a consumer that JSON-parses + validates every message. Offsets are committed by kafkajs only
 * after `handler` resolves; if it throws, the message is retried (not skipped). Malformed messages
 * (unparseable / schema mismatch) can never succeed, so they are logged and skipped.
 * `fromBeginning` mirrors Java's `auto-offset-reset: earliest`.
 */
export async function startJsonConsumer<S extends z.ZodType>(
  kafka: Kafka,
  opts: JsonConsumerOptions<S>,
): Promise<Consumer> {
  const consumer = kafka.consumer({ groupId: opts.groupId });
  await consumer.connect();
  await consumer.subscribe({ topic: opts.topic, fromBeginning: true });
  await consumer.run({
    autoCommit: true,
    eachMessage: async ({ message, topic, partition }) => {
      const raw = message.value?.toString('utf8');
      let parsed: z.ZodSafeParseResult<z.output<S>>;
      try {
        parsed = opts.schema.safeParse(JSON.parse(raw ?? 'null')) as z.ZodSafeParseResult<z.output<S>>;
      } catch (err) {
        opts.log.error({ err, topic, partition, offset: message.offset }, 'unparseable kafka message, skipping');
        return;
      }
      if (!parsed.success) {
        opts.log.error({ issues: parsed.error.issues, topic, offset: message.offset }, 'invalid kafka message, skipping');
        return;
      }
      await opts.handler(parsed.data);
    },
  });
  return consumer;
}
